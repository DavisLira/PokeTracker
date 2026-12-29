import { useEffect, useState } from 'react'
import type { Action, RoomView } from '../shared/types.ts'
import type { Act } from './RoomPage.tsx'
import { Sprite, Stars, Window, lineOf, faceDex } from './ui.tsx'

const SHAKE_MS = 1100

export function Draft({ room, act }: { room: RoomView; act: Act }) {
  const n = room.players.length
  const player = room.players[room.turn % n]!
  const round = Math.floor(room.turn / n)
  const done = room.turn === n * room.settings.perPlayer
  const mine = player.id === room.me
  const isHost = room.hostId === room.me
  const [sending, setSending] = useState(false)

  // Mostra a Poké Ball balançando sempre que alguém sorteia, em todas as telas.
  const last = room.log.find((e) => e.kind === 'draw')
  const drawId = last ? `${last.at} ${last.line}` : ''
  const [shown, setShown] = useState(drawId)
  const hidden = shown !== drawId
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = setTimeout(() => setShown(drawId), calm ? 0 : SHAKE_MS)
    return () => clearTimeout(timer)
  }, [drawId])

  const send = async (action: Action) => {
    setSending(true)
    await act(action)
    setSending(false)
  }

  const drawn = last ? lineOf(last.line!) : null
  const who = room.names[player.id]

  return (
    <>
      <Window className="stage">
        <div className="stage-art" aria-live="polite">
          {hidden ? (
            <img src="/ball.svg" alt="Sorteando" className="ball shake" width={96} height={96} />
          ) : drawn && last ? (
            <div className="reveal" key={drawId}>
              <div className="reveal-line">
                {drawn.dex.map((dex) => (
                  <Sprite key={dex} dex={dex} name="" size={128} />
                ))}
              </div>
              <p>
                <strong>{room.names[last.by]}</strong> ficou com <strong>{drawn.name}</strong>
              </p>
              {drawn.starter ? <span className="muted">inicial</span> : <Stars tier={drawn.tier} />}
            </div>
          ) : (
            <img src="/ball.svg" alt="" className="ball" width={96} height={96} />
          )}
        </div>
        <div className="textbox">
          {hidden ? (
            <p>Sorteando…</p>
          ) : done ? (
            <p>Sorteio completo! {!isHost && `Esperando ${room.names[room.hostId]} continuar.`}</p>
          ) : (
            <p>
              {mine ? 'Sua vez!' : `Vez de ${who}.`} {round === 0 ? 'Sorteio do inicial.' : `Pokémon ${round + 1} de ${room.settings.perPlayer}.`}
            </p>
          )}
          {done
            ? isHost && (
                <button type="button" className="primary" disabled={sending || hidden} onClick={() => send({ type: 'begin' })}>
                  Continuar
                </button>
              )
            : (mine || isHost) && (
                <button type="button" className={mine ? 'primary' : ''} disabled={sending || hidden} onClick={() => send({ type: 'draw', turn: room.turn })}>
                  {mine ? 'Sortear' : `Sortear por ${who}`}
                </button>
              )}
        </div>
      </Window>

      <div className="hands">
        {room.players.map((p) => (
          <Window key={p.id} title={room.names[p.id]} aside={<span className="count">{p.picks.length}</span>} className={!done && p === player ? 'active' : ''}>
            <ul className="hand">
              {p.picks.map((pick) => {
                const line = lineOf(pick.line)
                const isLast = hidden && last?.line === pick.line && last.by === p.id
                return (
                  <li key={pick.line} className={isLast ? 'pending' : ''}>
                    <Sprite dex={faceDex(line)} name="" size={40} />
                    <span>{line.name}</span>
                    {line.starter ? <span className="muted">inicial</span> : <Stars tier={line.tier} />}
                  </li>
                )
              })}
            </ul>
          </Window>
        ))}
      </div>
    </>
  )
}
