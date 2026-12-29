import { useEffect, useRef, useState } from 'react'
import type { Action, RoomView } from '../shared/types.ts'
import type { Act } from './RoomPage.tsx'
import { Confirm } from './ui.tsx'

interface Ask {
  title: string
  text: string
  label: string
  action: Action
}

/** Sair, em qualquer fase. Para o dono, também expulsar, passar a sala e excluir. */
export function RoomMenu({ room, act }: { room: RoomView; act: Act }) {
  const [open, setOpen] = useState(false)
  const [ask, setAsk] = useState<Ask | null>(null)
  const isHost = room.hostId === room.me

  const choose = (next: Ask) => {
    setOpen(false)
    setAsk(next)
  }

  return (
    <>
      {isHost ? (
        <button type="button" onClick={() => setOpen(true)}>
          Gerenciar sala
        </button>
      ) : (
        <button type="button" className="link" onClick={() => setAsk(leave(room))}>
          Sair da sala
        </button>
      )}
      {open && <Manage room={room} choose={choose} onClose={() => setOpen(false)} />}
      {ask && <Confirm title={ask.title} text={ask.text} action={ask.label} onConfirm={() => act(ask.action)} onClose={() => setAsk(null)} />}
    </>
  )
}

function Manage({ room, choose, onClose }: { room: RoomView; choose: (ask: Ask) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  const others = room.players.filter((p) => p.id !== room.me)

  return (
    <dialog ref={ref} className="window dialog manage" onClose={onClose} aria-labelledby="manage-title">
      <h2 id="manage-title">Gerenciar sala</h2>
      {others.length === 0 ? (
        <p>Só você está na sala.</p>
      ) : (
        <ul className="players">
          {others.map((p) => {
            const name = room.names[p.id]!
            return (
              <li key={p.id}>
                <strong>{name}</strong>
                <div className="row">
                  <button type="button" className="link" onClick={() => choose(makeHost(p.id, name))}>
                    Tornar dono
                  </button>
                  <button type="button" className="link danger" onClick={() => choose(kick(room, p.id, name))}>
                    Expulsar
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <hr />
      <div className="row">
        {others.length > 0 && (
          <button type="button" className="link" onClick={() => choose(leave(room))}>
            Sair da sala
          </button>
        )}
        <button type="button" className="link danger" onClick={() => choose(remove(room))}>
          Excluir sala
        </button>
      </div>
      <div className="row end">
        <button type="button" onClick={() => ref.current?.close()}>
          Fechar
        </button>
      </div>
    </dialog>
  )
}

const started = (room: RoomView) => room.status !== 'lobby'

function leave(room: RoomView): Ask {
  const heir = room.players.find((p) => p.id !== room.me)
  const alone = !heir
  const me = room.players.find((p) => p.id === room.me)!
  const playing = room.status === 'running' && !me.finishedAt && !me.outAt
  return {
    title: 'Sair da sala?',
    text: [
      started(room)
        ? 'Seus pokémon e seu progresso são apagados, e não dá para voltar, porque o sorteio já começou.'
        : 'O que você colocou na Urna sai junto. Enquanto o sorteio não começar, dá para voltar pelo convite.',
      playing && 'Para parar de jogar e continuar vendo a sala, use “Desistir” em “Minha run”.',
      alone && 'Só você está na sala, então ela é excluída.',
      heir && room.hostId === room.me && `${room.names[heir.id]} vira o dono da sala.`,
    ]
      .filter(Boolean)
      .join(' '),
    label: 'Sair',
    action: { type: 'leave' },
  }
}

const kick = (room: RoomView, playerId: string, name: string): Ask => ({
  title: `Expulsar ${name}?`,
  text: started(room)
    ? 'Os pokémon e o progresso dessa pessoa são apagados, e ela não consegue voltar.'
    : 'O que essa pessoa colocou na Urna sai junto. Enquanto o sorteio não começar, ela ainda consegue voltar com o convite.',
  label: 'Expulsar',
  action: { type: 'kick', playerId },
})

const makeHost = (playerId: string, name: string): Ask => ({
  title: `Passar a sala para ${name}?`,
  text: 'Essa pessoa passa a mandar na sala, e você continua como jogador.',
  label: 'Passar',
  action: { type: 'host', playerId },
})

const remove = (room: RoomView): Ask => ({
  title: `Excluir “${room.settings.name}”?`,
  text: 'A sala some para todos, com o sorteio, o progresso e o histórico. Não dá para desfazer.',
  label: 'Excluir para sempre',
  action: { type: 'delete' },
})
