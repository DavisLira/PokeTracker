import { randomInt, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join as joinPath } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { RoomState } from '../shared/types.ts'

export interface User {
  id: string
  username: string
}

// Sem letras e números que se confundem (0/O, 1/I/L).
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function openDb(dir: string) {
  if (dir !== ':memory:') mkdirSync(dir, { recursive: true })
  const db = new DatabaseSync(dir === ':memory:' ? dir : joinPath(dir, 'poketracker.db'))
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password TEXT NOT NULL,
      created_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS members (
      code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (code, user_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS members_by_user ON members(user_id);
  `)

  const q = {
    addUser: db.prepare('INSERT INTO users VALUES (?, ?, ?, ?)'),
    userByName: db.prepare('SELECT id, username, password FROM users WHERE username = ?'),
    userName: db.prepare('SELECT username FROM users WHERE id = ?'),
    setPassword: db.prepare('UPDATE users SET password = ? WHERE id = ?'),
    addSession: db.prepare('INSERT INTO sessions VALUES (?, ?, ?)'),
    session: db.prepare(
      'SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
    ),
    dropSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    dropUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
    dropExpired: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),
    room: db.prepare('SELECT state FROM rooms WHERE code = ?'),
    saveRoom: db.prepare(
      'INSERT INTO rooms VALUES (?, ?, ?) ON CONFLICT (code) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at',
    ),
    dropRoom: db.prepare('DELETE FROM rooms WHERE code = ?'),
    dropMembers: db.prepare('DELETE FROM members WHERE code = ?'),
    addMember: db.prepare('INSERT INTO members VALUES (?, ?)'),
    userRooms: db.prepare(
      'SELECT r.code, r.state FROM rooms r JOIN members m ON m.code = r.code WHERE m.user_id = ? ORDER BY r.updated_at DESC',
    ),
  }

  return {
    close: () => db.close(),

    addUser(username: string, passwordHash: string): User | null {
      if (q.userByName.get(username)) return null
      const id = randomUUID()
      q.addUser.run(id, username, passwordHash, Date.now())
      return { id, username }
    },
    userByName: (username: string) =>
      q.userByName.get(username) as { id: string; username: string; password: string } | undefined,
    userName: (id: string) => (q.userName.get(id) as { username: string } | undefined)?.username ?? 'Jogador',
    /** Troca a senha e desconecta o usuário de todos os aparelhos. */
    setPassword(id: string, passwordHash: string) {
      q.setPassword.run(passwordHash, id)
      q.dropUserSessions.run(id)
    },

    addSession(tokenHash: string, userId: string, expiresAt: number) {
      q.dropExpired.run(Date.now())
      q.addSession.run(tokenHash, userId, expiresAt)
    },
    session: (tokenHash: string) => q.session.get(tokenHash, Date.now()) as unknown as User | undefined,
    dropSession: (tokenHash: string) => void q.dropSession.run(tokenHash),

    newCode(): string {
      for (;;) {
        const code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
        if (!q.room.get(code)) return code
      }
    },
    room(code: string): RoomState | null {
      const row = q.room.get(code) as { state: string } | undefined
      return row ? readRoom(row.state) : null
    },
    /** Salva a sala e quem está nela; uma sala sem ninguém é apagada. */
    saveRoom(code: string, room: RoomState) {
      db.exec('BEGIN')
      try {
        if (room.players.length === 0) {
          q.dropRoom.run(code)
        } else {
          q.saveRoom.run(code, JSON.stringify(room), Date.now())
          q.dropMembers.run(code)
          for (const p of room.players) q.addMember.run(code, p.id)
        }
        db.exec('COMMIT')
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    },
    userRooms: (userId: string) =>
      (q.userRooms.all(userId) as { code: string; state: string }[]).map((r) => ({
        code: r.code,
        room: readRoom(r.state),
      })),
  }
}

/** Completa salas de versões anteriores, em que `badges` era só a quantidade e não havia `save`. */
function readRoom(state: string): RoomState {
  const room = JSON.parse(state) as RoomState
  room.rev ??= 0
  for (const p of room.players) {
    if (typeof p.badges === 'number') p.badges = Array.from({ length: p.badges }, (_, i) => i)
    p.save ??= null
    if (p.save) {
      p.save.source ??= 'file'
      p.save.outside ??= null
    }
  }
  return room
}

export type Db = ReturnType<typeof openDb>

/** Na Railway, o banco precisa ficar no volume; sem ele, cada deploy apagaria tudo. */
export function dataDir(env = process.env): string {
  if (env.RAILWAY_VOLUME_MOUNT_PATH) return env.RAILWAY_VOLUME_MOUNT_PATH
  if (env.RAILWAY_ENVIRONMENT_ID) {
    throw new Error('Este serviço não tem volume. Anexe um volume em /data na Railway para não perder o banco a cada deploy.')
  }
  return env.DATA_DIR ?? 'data'
}
