import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { UserError } from './errors.ts'

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>

export const SESSION_DAYS = 90

export function checkCredentials(username: unknown, password: unknown): { username: string; password: string } {
  if (typeof username !== 'string' || !/^[\p{L}\p{N}_.-]{3,20}$/u.test(username)) {
    throw new UserError('O nome de usuário tem de 3 a 20 letras ou números, sem espaços.')
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
    throw new UserError('A senha precisa de pelo menos 8 caracteres.')
  }
  return { username, password }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const hash = await scryptAsync(password, salt, 32)
  return `${salt.toString('hex')}:${hash.toString('hex')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(':')
  const expected = Buffer.from(hash!, 'hex')
  return timingSafeEqual(await scryptAsync(password, Buffer.from(salt!, 'hex'), expected.length), expected)
}

export const newToken = () => randomBytes(32).toString('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** Limite simples de tentativas, em memória: basta para um servidor só. */
export function limiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>()
  return {
    check(key: string) {
      const recent = (hits.get(key) ?? []).filter((t) => t > Date.now() - windowMs)
      if (recent.length >= max) throw new UserError('Muitas tentativas. Espere alguns minutos.', 429)
      return recent
    },
    hit(key: string) {
      if (hits.size > 10_000) hits.clear()
      hits.set(key, [...(hits.get(key) ?? []).filter((t) => t > Date.now() - windowMs), Date.now()])
    },
    reset: (key: string) => void hits.delete(key),
  }
}
