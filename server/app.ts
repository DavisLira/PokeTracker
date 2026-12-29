import { serveStatic } from '@hono/node-server/serve-static'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { csrf } from 'hono/csrf'
import { secureHeaders } from 'hono/secure-headers'
import { streamSSE } from 'hono/streaming'
import { SaveError, parseSave, type GameSave } from '../shared/save.ts'
import type { Action, RoomPreview, RoomState, RoomSummary, RoomView } from '../shared/types.ts'
import { SESSION_DAYS, checkCredentials, hashPassword, hashToken, limiter, newToken, verifyPassword } from './auth.ts'
import type { Db, User } from './db.ts'
import { UserError } from './errors.ts'
import { applyAction, applySave, createRoom, join, parseSettings } from './room.ts'

const COOKIE = 'poketracker_session'
const PING_MS = 25_000
// O save tem 128 KB; alguns programas guardam um pouco mais.
const MAX_SAVE_BYTES = 1_000_000

export function createApp(db: Db, { secureCookies = false } = {}) {
  const app = new Hono<{ Variables: { user: User } }>()
  const listeners = new Map<string, Set<() => void>>()
  const loginFails = limiter(10, 10 * 60_000)
  const signups = limiter(20, 60 * 60_000)

  app.onError((err, c) => {
    if (err instanceof UserError) return c.json({ error: err.message }, err.status)
    if ('getResponse' in err) return c.json({ error: 'Pedido recusado.' }, 403)
    console.error(err)
    return c.json({ error: 'Algo deu errado no servidor. Tente de novo.' }, 500)
  })

  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https://raw.githubusercontent.com'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", 'data:'],
        frameAncestors: ["'none'"],
      },
    }),
  )
  app.use('/api/*', csrf())
  app.use('/api/*', async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-store')
  })

  app.get('/api/health', (c) => c.json({ ok: true }))

  // Contas ------------------------------------------------------------------

  const clientIp = (c: Context) => c.req.header('x-real-ip') ?? 'local'

  function startSession(c: Context, user: User) {
    const token = newToken()
    const maxAge = SESSION_DAYS * 86_400
    db.addSession(hashToken(token), user.id, Date.now() + maxAge * 1000)
    setCookie(c, COOKIE, token, { httpOnly: true, secure: secureCookies, sameSite: 'Lax', path: '/', maxAge })
    return c.json({ id: user.id, username: user.username })
  }

  app.post('/api/signup', async (c) => {
    signups.check(clientIp(c))
    const { username, password } = checkCredentials(...credentials(await body(c)))
    const user = db.addUser(username, await hashPassword(password))
    if (!user) throw new UserError('Este nome de usuário já existe.', 409)
    signups.hit(clientIp(c))
    return startSession(c, user)
  })

  app.post('/api/login', async (c) => {
    const [username, password] = credentials(await body(c))
    const keys = [`ip:${clientIp(c)}`, `user:${String(username).toLowerCase()}`]
    keys.forEach((k) => loginFails.check(k))
    const user = typeof username === 'string' ? db.userByName(username) : undefined
    if (!user || typeof password !== 'string' || !(await verifyPassword(password, user.password))) {
      keys.forEach((k) => loginFails.hit(k))
      throw new UserError('Usuário ou senha incorretos.', 401)
    }
    keys.forEach((k) => loginFails.reset(k))
    return startSession(c, user)
  })

  app.post('/api/logout', (c) => {
    const token = getCookie(c, COOKIE)
    if (token) db.dropSession(hashToken(token))
    deleteCookie(c, COOKIE, { path: '/' })
    return c.json({ ok: true })
  })

  const signedIn = (c: Context): User | undefined => {
    const token = getCookie(c, COOKIE)
    return token ? db.session(hashToken(token)) : undefined
  }

  app.get('/api/me', (c) => c.json(signedIn(c) ?? null))

  // Salas -------------------------------------------------------------------

  const requireUser = async (c: Context, next: () => Promise<void>) => {
    const user = signedIn(c)
    if (!user) throw new UserError('Entre na sua conta para continuar.', 401)
    c.set('user', user)
    await next()
  }
  app.use('/api/rooms', requireUser)
  app.use('/api/rooms/*', requireUser)

  const namesOf = (ids: Iterable<string>) => Object.fromEntries([...new Set(ids)].map((id) => [id, db.userName(id)]))
  const playersOf = (room: RoomState) => room.players.map((p) => db.userName(p.id))

  function view(code: string, room: RoomState, me: string): RoomView {
    const { sealed: _secret, ...rest } = room
    // Quem saiu ainda aparece no histórico, na Urna e como vencedor.
    const ids = [...room.players.map((p) => p.id), ...room.log.map((e) => e.by), ...room.urn.flatMap((e) => e.by ?? []), ...(room.winnerId ? [room.winnerId] : [])]
    return { ...rest, code, me, names: namesOf(ids) }
  }

  function load(c: Context): { code: string; room: RoomState } {
    const code = c.req.param('code')!.toUpperCase()
    const room = db.room(code)
    if (!room) throw new UserError('Não existe sala com este código.', 404)
    return { code, room }
  }

  function save(code: string, room: RoomState) {
    room.rev++
    db.saveRoom(code, room)
    listeners.get(code)?.forEach((notify) => notify())
  }

  app.get('/api/rooms', (c) => {
    const rooms = db.userRooms(c.get('user').id).map(({ code, room }): RoomSummary => ({
      code,
      name: room.settings.name,
      status: room.status,
      players: playersOf(room),
      winner: room.winnerId && db.userName(room.winnerId),
    }))
    return c.json(rooms)
  })

  app.post('/api/rooms', async (c) => {
    const user = c.get('user')
    if (db.userRooms(user.id).length >= 50) throw new UserError('Você já está em 50 salas.')
    const settings = parseSettings(await body(c))
    const code = db.newCode()
    const room = createRoom(settings, user.id)
    save(code, room)
    return c.json(view(code, room, user.id))
  })

  app.get('/api/rooms/:code', (c) => {
    const { code, room } = load(c)
    const me = c.get('user').id
    if (room.players.some((p) => p.id === me)) return c.json(view(code, room, me))
    const preview: RoomPreview = {
      code,
      preview: true,
      name: room.settings.name,
      status: room.status,
      players: playersOf(room),
    }
    return c.json(preview)
  })

  app.post('/api/rooms/:code/join', (c) => {
    const { code, room } = load(c)
    const me = c.get('user').id
    join(room, me)
    save(code, room)
    return c.json(view(code, room, me))
  })

  app.post('/api/rooms/:code/action', async (c) => {
    // Lê o corpo antes da sala: entre carregar e salvar não pode haver espera.
    const action = (await body(c)) as unknown as Action
    const { code, room } = load(c)
    const me = c.get('user').id
    applyAction(room, me, action)
    save(code, room)
    return c.json(room.players.some((p) => p.id === me) ? view(code, room, me) : null)
  })

  const saveLimit = bodyLimit({
    maxSize: MAX_SAVE_BYTES,
    onError: () => {
      throw new UserError('Este arquivo é grande demais para ser um save do FireRed.')
    },
  })
  app.post('/api/rooms/:code/save', saveLimit, async (c) => {
    const game = readSave(new Uint8Array(await c.req.arrayBuffer()))
    const { code, room } = load(c)
    const me = c.get('user').id
    applySave(room, me, game)
    save(code, room)
    return c.json(view(code, room, me))
  })

  // Avisa os navegadores que a sala mudou; cada um busca o estado de novo.
  app.get('/api/rooms/:code/events', (c) => {
    const { code, room } = load(c)
    if (!room.players.some((p) => p.id === c.get('user').id)) throw new UserError('Você não está nesta sala.', 403)
    c.header('X-Accel-Buffering', 'no')
    return streamSSE(c, async (stream) => {
      const notify = () => void stream.writeSSE({ event: 'change', data: '' })
      const set = listeners.get(code) ?? new Set()
      listeners.set(code, set.add(notify))
      stream.onAbort(() => {
        set.delete(notify)
        if (set.size === 0 && listeners.get(code) === set) listeners.delete(code)
      })
      while (!stream.aborted) {
        await stream.writeSSE({ event: 'ping', data: '' })
        await stream.sleep(PING_MS)
      }
    })
  })

  app.all('/api/*', (c) => c.json({ error: 'Endereço não encontrado.' }, 404))

  // Site --------------------------------------------------------------------

  app.use('/assets/*', async (c, next) => {
    await next()
    if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable')
  })
  app.use('*', serveStatic({ root: './dist' }))
  app.get('*', serveStatic({ path: './dist/index.html' }))

  return app
}

function readSave(file: Uint8Array): GameSave {
  try {
    return parseSave(file)
  } catch (err) {
    throw err instanceof SaveError ? new UserError(err.message) : err
  }
}

async function body(c: Context): Promise<Record<string, unknown>> {
  if (Number(c.req.header('content-length') ?? 0) > 20_000) throw new UserError('Pedido grande demais.')
  const data: unknown = await c.req.json().catch(() => null)
  if (typeof data !== 'object' || data === null) throw new UserError('Pedido inválido.')
  return data as Record<string, unknown>
}

function credentials(data: Record<string, unknown>): [unknown, unknown] {
  return [data.username, data.password]
}
