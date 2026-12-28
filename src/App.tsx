import { useEffect, useState } from 'react'
import { api, type Me } from './api.ts'
import { Auth } from './Auth.tsx'
import { Home, NewRoom } from './Home.tsx'
import { RoomPage } from './RoomPage.tsx'
import { Link, navigate, usePath } from './router.tsx'
import { ErrorNote } from './ui.tsx'

export function App() {
  const path = usePath()
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    api.me().then(setMe, (e: Error) => setError(e.message))
  }, [])

  const logout = async () => {
    await api.logout().catch(() => {})
    setMe(null)
    navigate('/')
  }

  const roomCode = /^\/sala\/([a-z0-9]{6})\/?$/i.exec(path)?.[1]?.toUpperCase()

  let page
  if (error) page = <ErrorNote>{error}</ErrorNote>
  else if (me === undefined) page = <p className="loading">Carregando…</p>
  else if (me === null) page = <Auth onDone={setMe} invited={Boolean(roomCode)} />
  else if (roomCode) page = <RoomPage key={roomCode} code={roomCode} onSignedOut={() => setMe(null)} />
  else if (path === '/nova') page = <NewRoom />
  else page = <Home />

  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand">
          <img src="/ball.svg" alt="" width={28} height={28} />
          PokeTracker
        </Link>
        {me && (
          <div className="row">
            <span className="topbar-user">{me.username}</span>
            <button type="button" className="ghost" onClick={logout}>
              Sair
            </button>
          </div>
        )}
      </header>
      <main>{page}</main>
      <footer>Projeto de fãs, sem ligação com a Nintendo. Sprites do PokeAPI.</footer>
    </>
  )
}
