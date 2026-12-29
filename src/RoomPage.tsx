import { useCallback, useEffect, useRef, useState } from 'react'
import type { Action, RoomPreview, RoomView } from '../shared/types.ts'
import { ApiError, api } from './api.ts'
import { Draft } from './Draft.tsx'
import { Lobby } from './Lobby.tsx'
import { Race } from './Race.tsx'
import { RoomMenu } from './RoomMenu.tsx'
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
      if (e instanceof ApiError && e.status === 404) {
        setMissing(true)
        setRoom(null)
      }
      setError((e as Error).message)
    },
    [onSignedOut],
  )
  /** Fica com a versão mais nova: uma resposta atrasada não desfaz o que já apareceu. */
  const receive = useCallback(
    (next: RoomView | RoomPreview) =>
      setRoom((now) => (now && 'rev' in now && 'rev' in next && now.code === next.code && next.rev < now.rev ? now : next)),
    [],
  )
  const refresh = useCallback(() => api.room(code).then(receive, fail), [code, receive, fail])

  useEffect(() => void refresh(), [refresh])

  // Ao vivo: o servidor avisa que mudou e a página busca de novo. Com a aba
  // escondida a conexão fecha, para o servidor poder dormir quando ninguém usa.
  const member = room !== null && !('preview' in room)
  const wasMember = useRef(false)
  if (member) wasMember.current = true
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

  // Uma mudança por vez, na ordem dos cliques.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const change = (send: () => Promise<RoomView | null>) => {
    const result = queue.current.then(() => apply(send))
    queue.current = result
    return result
  }
  const apply = async (send: () => Promise<RoomView | null>) => {
    setError('')
    try {
      const next = await send()
      if (next) receive(next)
      else navigate('/salas')
      return true
    } catch (e) {
      fail(e)
      void refresh()
      return false
    }
  }

  const act: Act = (action) => change(() => api.act(code, action))

  if (missing) {
    return (
      <Window title="Sala não encontrada" className="narrow">
        <p>Não existe sala com o código {code}. O dono pode ter excluído, ou o convite está errado.</p>
        <Link href="/salas">Voltar para suas salas</Link>
      </Window>
    )
  }
  if (!room) return error ? <ErrorNote>{error}</ErrorNote> : <p className="loading">Carregando…</p>

  if ('preview' in room) {
    return (
      <Window title={room.name} className="narrow">
        {wasMember.current && <p className="warn">Você não está mais nesta sala.</p>}
        <p>Na sala: {room.players.join(', ')}</p>
        {room.status === 'lobby' ? (
          <button type="button" className="primary" onClick={() => api.join(code).then(receive, fail)}>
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
      <div className="room-head">
        <h1 className="room-title">{room.settings.name}</h1>
        <RoomMenu room={room} act={act} />
      </div>
      {room.status === 'lobby' && <Lobby room={room} act={act} />}
      {room.status === 'draft' && <Draft room={room} act={act} />}
      {(room.status === 'running' || room.status === 'finished') && <Race room={room} act={act} sendSave={(file) => change(() => api.sendSave(code, file))} />}
    </>
  )
}
