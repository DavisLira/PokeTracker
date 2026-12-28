import { useEffect, useState, type FormEvent } from 'react'
import type { RoomStatus, RoomSummary } from '../shared/types.ts'
import { api } from './api.ts'
import { Link, navigate } from './router.tsx'
import { SettingsForm } from './SettingsForm.tsx'
import { ErrorNote, Window } from './ui.tsx'

const STATUS: Record<RoomStatus, string> = {
  lobby: 'Montando a Urna',
  draft: 'Sorteio ao vivo',
  running: 'Em andamento',
  finished: 'Encerrado',
}

export function Home() {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.rooms().then(setRooms, (e: Error) => setError(e.message))
  }, [])

  const enter = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    navigate(`/sala/${String(new FormData(e.currentTarget).get('code')).trim().toUpperCase()}`)
  }

  return (
    <div className="columns">
      <Window title="Suas salas">
        <ErrorNote>{error}</ErrorNote>
        {rooms?.length === 0 && <p>Você ainda não está em nenhuma sala. Crie uma ou entre com o código de um amigo.</p>}
        <ul className="room-list">
          {rooms?.map((r) => (
            <li key={r.code}>
              <Link href={`/sala/${r.code}`}>
                <strong>{r.name}</strong>
                <span className={`status status-${r.status}`}>{r.winner ? `${r.winner} ganhou` : STATUS[r.status]}</span>
                <span className="muted">{r.players.join(', ')}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Window>
      <div className="stack">
        <Window title="Entrar em uma sala">
          <form onSubmit={enter} className="row">
            <input name="code" aria-label="Código da sala" placeholder="Código" required pattern="\s*[A-Za-z0-9]{6}\s*" title="O código tem 6 letras ou números" className="code-input" autoCapitalize="characters" autoComplete="off" />
            <button>Entrar</button>
          </form>
        </Window>
        <Window title="Novo desafio">
          <p>Escolha as regras e mande o convite para os amigos.</p>
          <Link href="/nova" className="button primary">
            Criar sala
          </Link>
        </Window>
      </div>
    </div>
  )
}

export function NewRoom() {
  return (
    <div className="narrow">
      <Window title="Criar sala de FireRed">
        <SettingsForm
          submitLabel="Criar sala"
          onSubmit={async (settings) => {
            const room = await api.createRoom(settings)
            navigate(`/sala/${room.code}`)
          }}
        />
      </Window>
    </div>
  )
}
