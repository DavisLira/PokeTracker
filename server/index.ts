import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { dataDir, openDb } from './db.ts'

const db = openDb(dataDir())
const app = createApp(db, { secureCookies: process.env.NODE_ENV === 'production' })
const server = serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000) }, (info) => {
  console.log(`PokeTracker em http://localhost:${info.port}`)
})

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    server.close()
    if ('closeAllConnections' in server) server.closeAllConnections()
    db.close()
    process.exit(0)
  })
}
