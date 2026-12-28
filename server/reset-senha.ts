// Define uma senha nova para quem esqueceu: npm run reset-senha -- <usuario>
import { randomBytes } from 'node:crypto'
import { hashPassword } from './auth.ts'
import { dataDir, openDb } from './db.ts'

const username = process.argv[2]
const db = openDb(dataDir())
const user = username ? db.userByName(username) : undefined
if (!user) {
  console.error(username ? `Não existe o usuário "${username}".` : 'Uso: npm run reset-senha -- <usuario>')
  process.exitCode = 1
} else {
  const password = randomBytes(6).toString('base64url')
  db.setPassword(user.id, await hashPassword(password))
  console.log(`Senha nova de ${user.username}: ${password}`)
}
db.close()
