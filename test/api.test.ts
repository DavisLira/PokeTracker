import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../shared/rules.ts'
import type { RoomView } from '../shared/types.ts'
import { createApp } from '../server/app.ts'
import { dataDir, openDb } from '../server/db.ts'
import { emptyFile, writeSave } from './save-file.ts'

const app = createApp(openDb(':memory:'))

function client() {
  let cookie = ''
  return async (path: string, body?: unknown) => {
    const res = await app.request(path, {
      method: body ? 'POST' : 'GET',
      // Origin em https e servidor em http, como atrás do proxy da Railway.
      headers: { cookie, 'content-type': body instanceof Uint8Array ? 'application/octet-stream' : 'application/json', origin: 'https://poketracker.up.railway.app' },
      body: body instanceof Uint8Array ? new Blob([new Uint8Array(body)]) : body ? JSON.stringify(body) : undefined,
    })
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie
    return { status: res.status, data: (await res.json()) as any }
  }
}

test('conta, sala por código, sorteio e segredo do resultado', async () => {
  const ana = client()
  const bia = client()
  assert.equal((await ana('/api/rooms')).status, 401)
  assert.equal((await ana('/api/signup', { username: 'Ana', password: 'curta' })).status, 400)
  assert.equal((await ana('/api/signup', { username: 'Ana', password: 'senha-da-ana' })).status, 200)
  assert.equal((await bia('/api/signup', { username: 'ana', password: 'senha-da-bia' })).status, 409)
  assert.equal((await bia('/api/signup', { username: 'Bia', password: 'senha-da-bia' })).status, 200)

  const room: RoomView = (await ana('/api/rooms', { ...DEFAULT_SETTINGS, name: 'Kanto' })).data
  const url = `/api/rooms/${room.code}`
  const preview = (await bia(url)).data
  assert.equal(preview.preview, true)
  assert.equal('urn' in preview, false)
  assert.equal((await bia(`${url}/action`, { type: 'urnAdd', line: 'zubat' })).status, 403)
  assert.equal((await bia(`${url}/join`, {})).data.players.length, 2)

  await ana(`${url}/action`, { type: 'urnFill' })
  const started = await ana(`${url}/action`, { type: 'start' })
  assert.equal(started.data.status, 'draft')
  assert.equal('sealed' in started.data, false)
  assert.equal(JSON.stringify((await bia(url)).data).includes('sealed'), false)
  assert.equal((await bia('/api/rooms')).data[0].name, 'Kanto')
  assert.equal((await ana(`${url}/action`, { type: 'inventada' })).status, 409)

  await ana('/api/logout', {})
  assert.equal((await ana('/api/me')).data, null)
  assert.equal((await ana('/api/login', { username: 'ANA', password: 'errada-mesmo' })).status, 401)
  assert.equal((await ana('/api/login', { username: 'ANA', password: 'senha-da-ana' })).status, 200)
})

test('envio de save: lê no servidor e recusa arquivo errado', async () => {
  const [duda, edu] = [client(), client()]
  await duda('/api/signup', { username: 'Duda', password: 'senha-da-duda' })
  await edu('/api/signup', { username: 'Edu', password: 'senha-do-edu' })
  const url = `/api/rooms/${(await duda('/api/rooms', { ...DEFAULT_SETTINGS, name: 'Save', perPlayer: 2 })).data.code}`
  const save = writeSave(emptyFile(), 0, 1, { hours: 3, minutes: 5, badges: [0], party: [], money: 777 })
  assert.equal((await edu(`${url}/save`, save)).status, 403)
  await edu(`${url}/join`, {})
  assert.equal((await duda(`${url}/save`, save)).status, 409)
  await duda(`${url}/action`, { type: 'urnFill' })
  await duda(`${url}/action`, { type: 'start' })
  for (let turn = 0; turn < 4; turn++) await duda(`${url}/action`, { type: 'draw', turn })
  await duda(`${url}/action`, { type: 'begin' })

  const { data } = await duda(`${url}/save`, save)
  const me = (data as RoomView).players.find((p) => p.id === data.me)!
  assert.deepEqual([me.minutes, me.badges, me.save?.money], [185, [0], 777])
  assert.match((await duda(`${url}/save`, new Uint8Array(500))).data.error, /não é um save/)
  assert.match((await duda(`${url}/save`, new Uint8Array(1_000_001))).data.error, /grande demais/)
})

test('excluir a sala apaga para todos, e quem sai continua com nome no histórico', async () => {
  const [gil, hugo] = [client(), client()]
  await gil('/api/signup', { username: 'Gil', password: 'senha-do-gil' })
  const hugoId = (await hugo('/api/signup', { username: 'Hugo', password: 'senha-do-hugo' })).data.id
  const url = `/api/rooms/${(await gil('/api/rooms', { ...DEFAULT_SETTINGS, name: 'Fim', perPlayer: 2 })).data.code}`
  await hugo(`${url}/join`, {})
  await gil(`${url}/action`, { type: 'urnFill' })
  await gil(`${url}/action`, { type: 'start' })
  const { data } = await gil(`${url}/action`, { type: 'kick', playerId: hugoId })
  assert.deepEqual([data.players.length, data.names[hugoId]], [1, 'Hugo'])
  assert.equal((await hugo(url)).data.preview, true)
  assert.equal((await gil(`${url}/action`, { type: 'delete' })).data, null)
  assert.equal((await gil(url)).status, 404)
  assert.deepEqual((await gil('/api/rooms')).data, [])
})

test('a sala some quando o último sai', async () => {
  const caio = client()
  await caio('/api/signup', { username: 'Caio', password: 'senha-do-caio' })
  const { code } = (await caio('/api/rooms', { ...DEFAULT_SETTINGS, name: 'Vazia' })).data
  assert.equal((await caio(`/api/rooms/${code}/action`, { type: 'leave' })).data, null)
  assert.equal((await caio(`/api/rooms/${code}`)).status, 404)
})

test('login trava depois de muitas senhas erradas', async () => {
  const x = client()
  for (let i = 0; i < 10; i++) await x('/api/login', { username: 'ninguem', password: 'tentativa' })
  assert.equal((await x('/api/login', { username: 'ninguem', password: 'tentativa' })).status, 429)
})

test('na Railway, recusa rodar sem volume', () => {
  assert.throws(() => dataDir({ RAILWAY_ENVIRONMENT_ID: 'x' }), /volume/)
  assert.equal(dataDir({ RAILWAY_ENVIRONMENT_ID: 'x', RAILWAY_VOLUME_MOUNT_PATH: '/data' }), '/data')
})
