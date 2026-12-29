import { useState } from 'react'
import { levelCap } from '../shared/firered.ts'
import type { LogEntry, Player, RoomView } from '../shared/types.ts'
import { PlayerSheet } from './PlayerSheet.tsx'
import type { Act } from './RoomPage.tsx'
import { SaveCompare, NotAllowedCell, pickDex } from './SaveDetails.tsx'
import type { SendSave } from './SaveImport.tsx'
import { RulesSummary } from './SettingsForm.tsx'
import { BadgeRow, Sprite, Window, formatDate, formatMinutes, lineOf, monName } from './ui.tsx'

export function Race({ room, act, sendSave }: { room: RoomView; act: Act; sendSave: SendSave }) {
  // null = comparação; senão, o jogador aberto.
  const [open, setOpen] = useState<string | null>(null)
  const shown = room.players.find((p) => p.id === open)
  const others = room.players.filter((p) => p.id !== room.me)
  const tabs = [{ id: null, label: 'Comparar' }, { id: room.me, label: 'Minha run' }, ...others.map((p) => ({ id: p.id, label: room.names[p.id]! }))]

  return (
    <>
      {room.winnerId && (
        <Window className="winner">
          <img src="/ball.svg" alt="" width={48} height={48} />
          <p>
            <strong>{room.names[room.winnerId]}</strong> zerou o jogo primeiro e ganhou o desafio!
          </p>
        </Window>
      )}
      <nav className="tabs" aria-label="Partes do desafio">
        {tabs.map((t) => (
          <button key={t.label} type="button" aria-current={(shown?.id ?? null) === t.id ? 'page' : undefined} onClick={() => setOpen(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      {shown ? (
        <PlayerSheet key={shown.id} room={room} player={shown} act={shown.id === room.me ? act : null} sendSave={sendSave} />
      ) : (
        <Compare room={room} onOpen={setOpen} />
      )}
    </>
  )
}

/** Quem terminou vem primeiro, depois quem tem mais insígnias; os eliminados ficam no fim. */
export function ranking(players: Player[]): Player[] {
  const caught = (p: Player) => p.picks.filter((k) => k.status === 'ok').length
  return [...players].sort(
    (a, b) =>
      (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity) ||
      Number(Boolean(a.outAt)) - Number(Boolean(b.outAt)) ||
      b.badges.length - a.badges.length ||
      caught(b) - caught(a) ||
      0,
  )
}

function Compare({ room, onOpen }: { room: RoomView; onOpen: (id: string) => void }) {
  const players = ranking(room.players)
  const row = (label: string, cell: (p: Player) => React.ReactNode) => (
    <tr>
      <th scope="row">{label}</th>
      {players.map((p) => (
        <td key={p.id}>{cell(p)}</td>
      ))}
    </tr>
  )

  return (
    <>
      <Window title="Lado a lado">
        <div className="scroll">
          <table className="compare">
            <thead>
              <tr>
                <td />
                {players.map((p) => (
                  <th key={p.id} scope="col" className={p.outAt ? 'is-out' : ''}>
                    <button type="button" className="link" onClick={() => onOpen(p.id)}>
                      {room.names[p.id]}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row('Situação', (p) => statusText(p, room))}
              {row('Insígnias', (p) => (
                <span className="badges-cell">
                  <strong>{p.badges.length}</strong>
                  <BadgeRow badges={p.badges} />
                </span>
              ))}
              {row('Time atual', (p) => (
                <ul className="team-cell">
                  {p.picks
                    .filter((k) => k.inTeam)
                    .map((k) => {
                      const dex = pickDex(p, k)
                      const over = room.settings.levelCap && k.level > levelCap(p.badges)
                      return (
                        <li key={k.line}>
                          <Sprite dex={dex} name="" size={40} />
                          <span>{k.nickname || monName(lineOf(k.line), dex)}</span>
                          {k.level > 0 && <span className={over ? 'over' : 'muted'}>Nv. {k.level}</span>}
                        </li>
                      )
                    })}
                </ul>
              ))}
              {row('Capturados', (p) => `${p.picks.filter((k) => k.status === 'ok').length} de ${p.picks.length}`)}
              {row('Não podia capturar', (p) => (
                <NotAllowedCell player={p} />
              ))}
              {row('Mortes', (p) => p.picks.reduce((sum, k) => sum + k.deaths, 0))}
              {row('Tempo de jogo', (p) => (p.minutes ? formatMinutes(p.minutes) : '–'))}
            </tbody>
          </table>
        </div>
      </Window>
      <SaveCompare room={room} players={players} />
      <div className="columns">
        <Window title="O que aconteceu">
          <ol className="log">
            {room.log.filter((e) => e.kind !== 'draw').slice(0, 40).map((e, i) => (
              <li key={`${e.at}-${i}`}>
                <span>{logText(e, room)}</span>
                <time className="muted" dateTime={new Date(e.at).toISOString()}>
                  {formatDate(e.at)}
                </time>
              </li>
            ))}
          </ol>
          {room.log.every((e) => e.kind === 'draw') && <p>Nada ainda. As capturas, insígnias e mortes de todos aparecem aqui.</p>}
        </Window>
        <Window title="Regras">
          <RulesSummary settings={room.settings} />
        </Window>
      </div>
    </>
  )
}

function statusText(p: Player, room: RoomView): string {
  if (p.finishedAt) return room.winnerId === p.id ? 'Ganhou' : 'Terminou'
  if (p.outReason === 'team' || p.outReason === 'faint') return 'Eliminado'
  if (p.outReason === 'quit') return 'Desistiu'
  return 'Jogando'
}

function logText(e: LogEntry, room: RoomView): string {
  const who = room.names[e.by] ?? 'Alguém'
  const mon = e.line ? lineOf(e.line).name : ''
  switch (e.kind) {
    case 'caught':
      return `${who} capturou ${mon}`
    case 'faint':
      return `${mon} de ${who} morreu`
    case 'undo':
      return `${who} desfez a morte de ${mon}`
    case 'badge':
      return `${who} está com ${e.value} ${e.value === 1 ? 'insígnia' : 'insígnias'}`
    case 'finish':
      return `${who} zerou o jogo`
    case 'out':
      return room.settings.faint === 'eliminate' ? `${who} foi eliminado do desafio` : `${who} perdeu todos os pokémon e está fora`
    case 'quit':
      return `${who} desistiu do desafio`
    case 'left':
      return `${who} saiu da sala`
    case 'kicked':
      return `${who} foi expulso da sala`
    case 'host':
      return `${who} agora é o dono da sala`
    case 'outside':
      return `${who} está com ${e.value} ${e.value === 1 ? 'espécie que não podia' : 'espécies que não podia'} capturar`
    case 'draw':
      return `${who} ficou com ${mon}`
  }
}
