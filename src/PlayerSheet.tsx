import { useState } from 'react'
import { BADGES, HMS, URN_LINES, levelCap, lineHms, nextGym } from '../shared/firered.ts'
import { TEAM_SIZE } from '../shared/rules.ts'
import type { Pick, Player, RoomView, SaveMon } from '../shared/types.ts'
import type { Act } from './RoomPage.tsx'
import { HandWindow, MonForm, NameLists } from './HandForms.tsx'
import { MonDetails, NotAllowedWindow, SaveWindow, pickDetails, pickDex } from './SaveDetails.tsx'
import { SaveImport, type SendSave } from './SaveImport.tsx'
import { Badge, Confirm, HmTags, Sprite, Stars, Window, formatMinutes, lineOf, monName, faceDex } from './ui.tsx'

const STATUS_TEXT = { todo: 'A procurar', ok: 'Capturado', lost: 'Procurar outro', dead: 'Fora do desafio' } as const

/** A run de um jogador. Sem `act`, é só leitura. */
export function PlayerSheet({ room, player, act: roomAct, sendSave }: { room: RoomView; player: Player; act: Act | null; sendSave: SendSave }) {
  const playing = !player.finishedAt && !player.outAt
  const act = playing ? roomAct : null
  // Os detalhes continuam abertos depois de terminar, para registrar a vitória.
  const edit = player.outAt ? null : roomAct
  const byHand = player.save?.source !== 'file'
  const [ask, setAsk] = useState<'finish' | 'quit' | null>(null)
  const [fainting, setFainting] = useState<Pick | null>(null)
  const team = player.picks.filter((p) => p.inTeam)
  const cap = room.settings.levelCap ? levelCap(player.badges) : null

  return (
    <>
      <div className="columns">
        <Window title="Progresso">
          <BadgeButtons badges={player.badges} act={act} />
          {cap !== null && playing && (
            <p>
              Level cap agora: <strong>{cap}</strong>
              <span className="muted"> ({nextGym(player.badges) < 8 ? `ginásio ${nextGym(player.badges) + 1}` : 'Elite e Campeão'})</span>
            </p>
          )}
          {act ? (
            <TimeForm key={player.minutes} minutes={player.minutes} onSave={(minutes) => act({ type: 'time', minutes })} />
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
      {edit && <NameLists />}
      {edit && <SaveImport player={player} send={sendSave} />}

      <NotAllowedWindow player={player} mine={Boolean(roomAct)} />

      <Window title="Pokémon" aside={<span className="count">Time {team.length} de {TEAM_SIZE}</span>}>
        <ul className="picks">
          {[...player.picks]
            .sort((a, b) => Number(b.inTeam) - Number(a.inTeam))
            .map((pick) => (
              <PickRow
                key={pick.line}
                pick={pick}
                dex={pickDex(player, pick)}
                details={pickDetails(player, pick)}
                byHand={byHand}
                edit={edit}
                cap={cap}
                teamFull={team.length >= TEAM_SIZE}
                act={act}
                undo={roomAct && !player.finishedAt && player.outReason !== 'quit' ? () => roomAct({ type: 'undoFaint', line: pick.line }) : null}
                onFaint={() => setFainting(pick)}
              />
            ))}
        </ul>
      </Window>
      {edit && byHand && <HandWindow player={player} act={edit} />}
      {player.save && (player.save.source === 'file' || Object.values(player.save.bag).some((items) => items.length > 0)) && <SaveWindow save={player.save} />}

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

function PickRow({ pick, dex, details, byHand, edit, cap, teamFull, act, undo, onFaint }: { pick: Pick; dex: number; details?: SaveMon; byHand: boolean; edit: Act | null; cap: number | null; teamFull: boolean; act: Act | null; undo: (() => void) | null; onFaint: () => void }) {
  const line = lineOf(pick.line)
  const name = monName(line, dex)
  const [editing, setEditing] = useState(false)
  const over = cap !== null && pick.level > cap
  return (
    <li className={`pick pick-${pick.status}`}>
      <Sprite dex={dex} name="" />
      <div className="pick-info">
        <p className="pick-name">
          <strong>{pick.nickname || name}</strong>
          {pick.nickname && <span className="muted">{name}</span>}
          {name !== line.name && <span className="muted">(linha: {line.name})</span>}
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
        {editing && edit && <MonForm pick={pick} details={details} byHand={byHand} act={edit} onDone={() => setEditing(false)} />}
      </div>
      <div className="pick-actions">
        {act && (pick.status === 'todo' || pick.status === 'lost') && (
          <button type="button" onClick={() => act({ type: 'caught', line: pick.line })}>
            Capturei
          </button>
        )}
        {edit && pick.status === 'ok' && (
          <button type="button" className="link" onClick={() => setEditing(!editing)}>
            {editing ? 'Fechar' : 'Editar'}
          </button>
        )}
        {act && pick.status === 'ok' && (
          <>
            {!line.starter && (
              <button type="button" disabled={!pick.inTeam && teamFull} onClick={() => act({ type: 'team', line: pick.line, inTeam: !pick.inTeam })}>
                {pick.inTeam ? 'Tirar do time' : 'Pôr no time'}
              </button>
            )}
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

/** O clique aparece na hora; o servidor confirma depois. */
function BadgeButtons({ badges, act }: { badges: number[]; act: Act | null }) {
  const [sending, setSending] = useState<Record<number, { has: boolean }>>({})

  const toggle = async (badge: number, has: boolean) => {
    const click = { has }
    setSending((all) => ({ ...all, [badge]: click }))
    await act?.({ type: 'badge', badge, has })
    // Só o último clique em cada insígnia encerra a espera dela.
    setSending(({ [badge]: latest, ...rest }) => (latest && latest !== click ? { ...rest, [badge]: latest } : rest))
  }

  return (
    <div className="badge-buttons" role="group" aria-label="Insígnias">
      {BADGES.map((name, i) => {
        const has = sending[i]?.has ?? badges.includes(i)
        return (
          <button key={name} type="button" aria-pressed={has} disabled={!act} onClick={() => toggle(i, !has)}>
            <Badge badge={i} has={has} size={44} />
            {name}
          </button>
        )
      })}
    </div>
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
