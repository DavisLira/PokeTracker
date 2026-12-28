import { useState } from 'react'
import { BADGES, HMS, URN_LINES, levelCap, lineHms, nextGym } from '../shared/firered.ts'
import { TEAM_SIZE } from '../shared/rules.ts'
import type { Pick, Player, RoomView, SaveMon } from '../shared/types.ts'
import type { Act } from './RoomPage.tsx'
import { MonDetails, SaveWindow } from './SaveDetails.tsx'
import { SaveImport, type SendSave } from './SaveImport.tsx'
import { Badge, Confirm, HmTags, Sprite, Stars, Window, formatMinutes, lineOf, faceDex } from './ui.tsx'

const STATUS_TEXT = { todo: 'A procurar', ok: 'Capturado', lost: 'Procurar outro', dead: 'Fora do desafio' } as const

/** A run de um jogador. Sem `act`, é só leitura. */
export function PlayerSheet({ room, player, act: roomAct, sendSave }: { room: RoomView; player: Player; act: Act | null; sendSave: SendSave }) {
  const playing = !player.finishedAt && !player.outAt
  const act = playing ? roomAct : null
  const [ask, setAsk] = useState<'finish' | 'quit' | null>(null)
  const [fainting, setFainting] = useState<Pick | null>(null)
  const team = player.picks.filter((p) => p.inTeam)
  const cap = room.settings.levelCap ? levelCap(player.badges) : null

  return (
    <>
      <div className="columns">
        <Window title="Progresso">
          <div className="badge-buttons" role="group" aria-label="Insígnias">
            {BADGES.map((badge, i) => {
              const has = player.badges.includes(i)
              const next = has ? player.badges.filter((b) => b !== i) : [...player.badges, i]
              return (
                <button key={badge} type="button" aria-pressed={has} disabled={!act} onClick={() => act?.({ type: 'progress', badges: next, minutes: player.minutes })}>
                  <Badge badge={i} has={has} size={44} />
                  {badge}
                </button>
              )
            })}
          </div>
          {cap !== null && playing && (
            <p>
              Level cap agora: <strong>{cap}</strong>
              <span className="muted"> ({nextGym(player.badges) < 8 ? `ginásio ${nextGym(player.badges) + 1}` : 'Elite e Campeão'})</span>
            </p>
          )}
          {act ? (
            <TimeForm key={player.minutes} minutes={player.minutes} onSave={(minutes) => act({ type: 'progress', badges: player.badges, minutes })} />
          ) : (
            <p>Tempo de jogo: {player.minutes ? formatMinutes(player.minutes) : 'não informado'}</p>
          )}
          {act && (
            <div className="row">
              <button type="button" className="primary" disabled={player.badges.length < 8} onClick={() => setAsk('finish')}>
                Zerei o jogo
              </button>
              <button type="button" className="link" onClick={() => setAsk('quit')}>
                Desistir
              </button>
            </div>
          )}
        </Window>
        <HmWindow player={player} act={act} />
      </div>
      {roomAct && !player.outAt && <SaveImport player={player} send={sendSave} />}

      <Window title="Pokémon" aside={<span className="count">Time {team.length} de {TEAM_SIZE}</span>}>
        <ul className="picks">
          {[...player.picks]
            .sort((a, b) => Number(b.inTeam) - Number(a.inTeam))
            .map((pick) => (
              <PickRow
                key={pick.line}
                pick={pick}
                details={player.save?.picks[pick.line]}
                cap={cap}
                teamFull={team.length >= TEAM_SIZE}
                act={act}
                undo={roomAct && !player.finishedAt && player.outReason !== 'quit' ? () => roomAct({ type: 'undoFaint', line: pick.line }) : null}
                onFaint={() => setFainting(pick)}
              />
            ))}
        </ul>
      </Window>
      {player.save && <SaveWindow save={player.save} />}

      {ask === 'finish' && (
        <Confirm title="Você venceu a Elite e o Campeão?" text="O horário fica registrado e sua run é encerrada. Não dá para desfazer." action="Sim, zerei" onConfirm={() => act?.({ type: 'finish' })} onClose={() => setAsk(null)} />
      )}
      {ask === 'quit' && (
        <Confirm title="Desistir do desafio?" text="Você continua vendo a sala, mas não volta mais para a disputa." action="Desistir" onConfirm={() => act?.({ type: 'quit' })} onClose={() => setAsk(null)} />
      )}
      {fainting && (
        <Confirm
          title={`${fainting.nickname || lineOf(fainting.line).name} morreu?`}
          text={faintText(fainting, room)}
          action="Marcar morte"
          onConfirm={() => act?.({ type: 'faint', line: fainting.line })}
          onClose={() => setFainting(null)}
        />
      )}
    </>
  )
}

function faintText(pick: Pick, room: RoomView): string {
  const line = lineOf(pick.line)
  const end = 'Todos da sala veem. Se foi engano, dá para desfazer.'
  if (room.settings.faint === 'eliminate') return `Nesta sala, a primeira morte elimina você do desafio. ${end}`
  if (room.settings.faint === 'out') return `Ele sai do desafio. ${end}`
  if (room.settings.faint === 'none' || line.starter) return `Só entra na contagem de mortes. ${end}`
  if (line.once) return `Só existe um no jogo, então ele sai do desafio. ${end}`
  return `Você vai precisar capturar outro. ${end}`
}

function PickRow({ pick, details, cap, teamFull, act, undo, onFaint }: { pick: Pick; details?: SaveMon; cap: number | null; teamFull: boolean; act: Act | null; undo: (() => void) | null; onFaint: () => void }) {
  const line = lineOf(pick.line)
  const [editing, setEditing] = useState(false)
  const over = cap !== null && pick.level > cap
  return (
    <li className={`pick pick-${pick.status}`}>
      <Sprite dex={faceDex(line)} name="" />
      <div className="pick-info">
        <p className="pick-name">
          <strong>{pick.nickname || line.name}</strong>
          {pick.nickname && <span className="muted">{line.name}</span>}
          {pick.level > 0 && <span className={over ? 'over' : ''}>Nv. {pick.level}{over && ` (cap ${cap})`}</span>}
          {pick.inTeam && <span className="tag">No time</span>}
        </p>
        <p className="muted">
          {!line.starter && <Stars tier={line.tier} />} {line.starter && pick.status === 'ok' ? 'Inicial' : STATUS_TEXT[pick.status]}
          {pick.deaths > 0 && `, ${pick.deaths} ${pick.deaths === 1 ? 'morte' : 'mortes'}`}
        </p>
        {(pick.status === 'todo' || pick.status === 'lost') && <p>{line.where}</p>}
        {pick.status === 'ok' && <p><HmTags line={line} /></p>}
        {details && (
          <details>
            <summary>Golpes e atributos</summary>
            <MonDetails mon={details} />
          </details>
        )}
        {editing && act && (
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              void act({ type: 'edit', line: pick.line, nickname: String(form.get('nickname')), level: Number(form.get('level')) }).then((ok) => ok && setEditing(false))
            }}
          >
            <label>
              Apelido
              <input name="nickname" defaultValue={pick.nickname} maxLength={12} />
            </label>
            <label>
              Nível
              <input name="level" type="number" min={0} max={100} defaultValue={pick.level || ''} className="short" />
            </label>
            <button>Salvar</button>
          </form>
        )}
      </div>
      <div className="pick-actions">
        {act && (pick.status === 'todo' || pick.status === 'lost') && (
          <button type="button" onClick={() => act({ type: 'caught', line: pick.line })}>
            Capturei
          </button>
        )}
        {act && pick.status === 'ok' && (
          <>
            {!line.starter && (
              <button type="button" disabled={!pick.inTeam && teamFull} onClick={() => act({ type: 'team', line: pick.line, inTeam: !pick.inTeam })}>
                {pick.inTeam ? 'Tirar do time' : 'Pôr no time'}
              </button>
            )}
            <button type="button" className="link" onClick={() => setEditing(!editing)}>
              {editing ? 'Fechar' : 'Editar'}
            </button>
            <button type="button" className="link" onClick={onFaint}>
              Morreu
            </button>
          </>
        )}
        {undo && pick.deaths > 0 && (
          <button type="button" className="link" onClick={undo}>
            Desfazer morte
          </button>
        )}
      </div>
    </li>
  )
}

function TimeForm({ minutes, onSave }: { minutes: number; onSave: (minutes: number) => void }) {
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        onSave(Number(form.get('h')) * 60 + Number(form.get('m')))
      }}
    >
      <label>
        Horas jogadas
        <input name="h" type="number" min={0} max={999} defaultValue={Math.floor(minutes / 60) || ''} className="short" />
      </label>
      <label>
        Minutos
        <input name="m" type="number" min={0} max={59} defaultValue={minutes % 60 || ''} className="short" />
      </label>
      <button>Salvar tempo</button>
    </form>
  )
}

function HmWindow({ player, act }: { player: Player; act: Act | null }) {
  const [hm, setHm] = useState(1)
  const options = URN_LINES.filter((l) => lineHms(l).includes(hm)).sort((a, b) => a.name.localeCompare(b.name))
  const [line, setLine] = useState('')
  const chosen = options.some((o) => o.id === line) ? line : options[0]!.id
  return (
    <Window title="Pokémon de HM">
      <p className="muted">Não entram na conta e podem repetir entre jogadores.</p>
      {player.hms.length === 0 && <p>{act ? 'Escolha quem vai carregar cada HM.' : 'Nenhum escolhido ainda.'}</p>}
      <ul className="hms">
        {player.hms.map((h) => (
          <li key={h.id}>
            <Sprite dex={faceDex(lineOf(h.line))} name="" size={40} />
            <strong>{HMS.find((x) => x.id === h.hm)!.name}</strong>
            <span>{lineOf(h.line).name}</span>
            {act && (
              <button type="button" className="link" onClick={() => act({ type: 'hmRemove', id: h.id })}>
                Tirar
              </button>
            )}
          </li>
        ))}
      </ul>
      {act && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            void act({ type: 'hmAdd', hm, line: chosen })
          }}
        >
          <label>
            HM
            <select value={hm} onChange={(e) => setHm(Number(e.target.value))}>
              {HMS.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Pokémon
            <select value={chosen} onChange={(e) => setLine(e.target.value)}>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <button>Adicionar</button>
        </form>
      )}
    </Window>
  )
}
