import { useCallback, useEffect, useState } from 'react'
import type { Action, RoomPreview, RoomView } from '../shared/types.ts'
import { ApiError, api } from './api.ts'
import { Draft } from './Draft.tsx'
import { Lobby } from './Lobby.tsx'
import { Race } from './Race.tsx'
import { Link, navigate } from './router.tsx'
import { ErrorNote, Window } from './ui.tsx'

export type Act = (action: Action) => Promise<boolean>

export function RoomPage({ code, onSignedOut }: { code: string; onSignedOut: () => void }) {
  const [room, setRoom] = useState<RoomView | RoomPreview | null>(null)
  const [error, setError] = useState('')
  const [missing, setMissing] = useState(false)

  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) onSignedOut()
      if (e instanceof ApiError && e.status === 404) setMissing(true)
      setError((e as Error).message)
    },
    [onSignedOut],
  )
  const refresh = useCallback(() => api.room(code).then(setRoom, fail), [code, fail])

  useEffect(() => void refresh(), [refresh])

  // Ao vivo: o servidor avisa que mudou e a página busca de novo. Com a aba
  // escondida a conexão fecha, para o servidor poder dormir quando ninguém usa.
  const member = room !== null && !('preview' in room)
  useEffect(() => {
    if (!member) return
    let source: EventSource | null = null
    const connect = () => {
      source?.close()
      source = null
      if (document.hidden) return
      source = new EventSource(`/api/rooms/${code}/events`)
      source.addEventListener('change', refresh)
      // Cobre o que mudou enquanto a conexão estava caída.
      source.addEventListener('open', refresh)
    }
    connect()
    document.addEventListener('visibilitychange', connect)
    return () => {
      document.removeEventListener('visibilitychange', connect)
      source?.close()
    }
  }, [code, member, refresh])

  const change = async (request: Promise<RoomView | null>) => {
    setError('')
    try {
      const next = await request
      if (next) setRoom(next)
      else navigate('/')
      return true
    } catch (e) {
      fail(e)
      void refresh()
      return false
    }
  }

  const act: Act = (action) => change(api.act(code, action))

  if (missing) {
    return (
      <Window title="Sala não encontrada" className="narrow">
        <p>Não existe sala com o código {code}. Confira com quem mandou o convite.</p>
        <Link href="/">Voltar para suas salas</Link>
      </Window>
    )
  }
  if (!room) return error ? <ErrorNote>{error}</ErrorNote> : <p className="loading">Carregando…</p>

  if ('preview' in room) {
    return (
      <Window title={room.name} className="narrow">
        <p>Na sala: {room.players.join(', ')}</p>
        {room.status === 'lobby' ? (
          <button type="button" className="primary" onClick={() => api.join(code).then(setRoom, fail)}>
            Entrar na sala
          </button>
        ) : (
          <p>O sorteio desta sala já começou, então não dá mais para entrar.</p>
        )}
        <ErrorNote>{error}</ErrorNote>
      </Window>
    )
  }

  return (
    <>
      {error && (
        <div className="toast" role="alert">
          {error}
          <button type="button" className="ghost" onClick={() => setError('')}>
            Fechar
          </button>
        </div>
      )}
      <h1 className="room-title">{room.settings.name}</h1>
      {room.status === 'lobby' && <Lobby room={room} act={act} />}
      {room.status === 'draft' && <Draft room={room} act={act} />}
      {(room.status === 'running' || room.status === 'finished') && <Race room={room} act={act} sendSave={(file) => change(api.sendSave(code, file))} />}
    </>
  )
}
