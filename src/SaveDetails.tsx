import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { ABILITIES, ITEMS, MOVES, NATURES, PLACES, TM_MOVES } from '../shared/gamedata.ts'
import { natureEffect, speciesName } from '../shared/save.ts'
import type { HallMon, Pick, Player, Pocket, RoomView, SaveMon, SaveSnapshot } from '../shared/types.ts'
import { Sprite, Window, faceDex, formatDate, formatMinutes, lineOf } from './ui.tsx'

export const STATS = ['HP', 'Ataque', 'Defesa', 'Velocidade', 'Ataque especial', 'Defesa especial']
const POCKETS: [Pocket, string][] = [
  ['items', 'Itens'],
  ['balls', 'Poké Balls'],
  ['tms', 'TMs e HMs'],
  ['berries', 'Berries'],
  ['key', 'Itens importantes'],
  ['pc', 'Guardados no PC'],
]
const FIRST_TM = ITEMS.indexOf('TM01')

const UNKNOWN = 'Não informado'

const number = (n: number | null | undefined) => n?.toLocaleString('pt-BR') ?? '–'
const moveNames = (mon: { moves: number[] }) => mon.moves.map((m) => MOVES[m]).join(', ')

export function itemName(id: number): string {
  const move = TM_MOVES[id - FIRST_TM]
  return id >= FIRST_TM && move ? `${ITEMS[id]} ${MOVES[move]}` : ITEMS[id]!
}

function origin(mon: SaveMon): string {
  const place = PLACES[mon.place ?? 0]
  if (mon.metLevel === null) return place || UNKNOWN
  if (mon.metLevel === 0) return place ? `Nasceu de um ovo em ${place}` : 'Nasceu de um ovo'
  return place ? `${place}, no nível ${mon.metLevel}` : mon.place === null ? `No nível ${mon.metLevel}` : `Troca ou evento, no nível ${mon.metLevel}`
}

function natureText(nature: number | null): string {
  if (nature === null) return UNKNOWN
  const [up, down] = natureEffect(nature)
  return up === down ? `${NATURES[nature]} (neutra)` : `${NATURES[nature]} (mais ${STATS[up]!.toLowerCase()}, menos ${STATS[down]!.toLowerCase()})`
}

/** O que se sabe de um pokémon do sorteio. À mão, apelido, nível e time são os da run. */
export function pickDetails(player: Player, pick: Pick): SaveMon | undefined {
  const mon = player.save?.picks[pick.line]
  if (!mon || player.save?.source === 'file') return mon
  return { ...mon, nickname: pick.nickname, level: pick.level, inParty: pick.inTeam }
}

/** O time: o do arquivo do save ou, para quem marca à mão, o da run. */
function partyOf(player: Player): (HallMon & { moves: number[] })[] {
  if (player.save?.source === 'file') return player.save.party
  return player.picks
    .filter((p) => p.inTeam)
    .map((p) => pickDetails(player, p) ?? { dex: faceDex(lineOf(p.line)), level: p.level, nickname: p.nickname, moves: [] })
}

/** Golpes, natureza e atributos de um pokémon. */
export function MonDetails({ mon }: { mon: SaveMon }) {
  const facts: [string, ReactNode][] = [
    ['Espécie', `${speciesName(mon.dex)}${mon.shiny ? ', shiny' : ''}`],
    ['Golpes', moveNames(mon) || UNKNOWN],
    ['Natureza', natureText(mon.nature)],
    ['Habilidade', mon.ability === null ? UNKNOWN : ABILITIES[mon.ability]],
    ['Item', mon.item ? itemName(mon.item) : 'Nenhum'],
    ['Origem', origin(mon)],
  ]
  return (
    <div className="mon-details">
      <dl>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {mon.stats && (
        <table>
          <thead>
            <tr>
              <th scope="col">Atributo</th>
              <th scope="col">Valor</th>
              {mon.ivs && <th scope="col">IV</th>}
              {mon.evs && <th scope="col">EV</th>}
            </tr>
          </thead>
          <tbody>
            {STATS.map((label, i) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{mon.stats![i]}</td>
                {mon.ivs && <td>{mon.ivs[i]}</td>}
                {mon.evs && <td>{mon.evs[i]}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

const isPick = (save: SaveSnapshot, mon: SaveMon) => Object.values(save.picks).some((p) => JSON.stringify(p) === JSON.stringify(mon))

/** No perfil do jogador: quem está no time sem ser do sorteio, e a mochila. */
export function SaveWindow({ save }: { save: SaveSnapshot }) {
  const others = save.party.filter((m) => !isPick(save, m))
  return (
    <Window title={save.source === 'file' ? 'No último save' : 'Mochila'} aside={<span className="count">{formatDate(save.at)}</span>}>
      {others.length > 0 && (
        <>
          <h3>No time, fora do sorteio</h3>
          <div className="save-mons">
            {others.map((mon, i) => (
              <details key={i}>
                <summary>
                  <Sprite dex={mon.dex} name="" size={40} />
                  <strong>{mon.nickname || speciesName(mon.dex)}</strong> <span className="muted">Nv. {mon.level}</span>
                </summary>
                <MonDetails mon={mon} />
              </details>
            ))}
          </div>
        </>
      )}
      {save.source === 'file' && <h3>Mochila</h3>}
      {POCKETS.map(([pocket, label]) => (
        <details key={pocket}>
          <summary>
            {label} <span className="muted">({save.bag[pocket].length})</span>
          </summary>
          {save.bag[pocket].length === 0 ? (
            <p className="muted">Vazio.</p>
          ) : (
            <ul className="bag">
              {save.bag[pocket].map(([item, amount], i) => (
                <li key={i}>
                  {itemName(item)} {pocket !== 'key' && <span className="muted">×{number(amount)}</span>}
                </li>
              ))}
            </ul>
          )}
        </details>
      ))}
    </Window>
  )
}

/** Tudo que os saves mostram, uma coluna por jogador. */
export function SaveCompare({ room, players }: { room: RoomView; players: Player[] }) {
  if (players.every((p) => !p.save)) {
    return (
      <Window title="Detalhes">
        <p>Quando alguém enviar o save ou preencher os dados à mão em “Minha run”, aparecem aqui golpes, itens, dinheiro, Pokédex e o time que venceu a Elite.</p>
      </Window>
    )
  }
  const playerRow = (label: string, cell: (player: Player) => ReactNode) => (
    <tr key={label}>
      <th scope="row">{label}</th>
      {players.map((p) => (
        <td key={p.id}>{cell(p)}</td>
      ))}
    </tr>
  )
  const row = (label: string, cell: (save: SaveSnapshot) => ReactNode) => playerRow(label, (p) => (p.save ? cell(p.save) : <span className="muted">–</span>))
  const columns = { '--players': players.length } as CSSProperties
  const head = (
    <thead>
      <tr>
        <td />
        {players.map((p) => (
          <th key={p.id} scope="col">
            {room.names[p.id]}
          </th>
        ))}
      </tr>
    </thead>
  )

  return (
    <Window title="Detalhes">
      <p className="muted">Do último save que cada um enviou, ou do que preencheu à mão. Batalhas, passos e treinadores derrotados só vêm do arquivo.</p>
      <div className="scroll">
        <table className="compare compare-save" style={columns}>
          {head}
          <tbody>
            <tr>
              <th scope="row">Atualizado</th>
              {players.map((p) => (
                <td key={p.id}>{p.save ? `${formatDate(p.save.at)}, ${p.save.source === 'file' ? 'pelo save' : 'à mão'}` : <span className="muted">Ainda não</span>}</td>
              ))}
            </tr>
            {row('Treinador', (s) => s.trainer || '–')}
            {playerRow('Time e golpes', (p) => (
              <ul className="team-cell">
                {partyOf(p).map((m, i) => (
                  <li key={i}>
                    <Sprite dex={m.dex} name="" size={40} />
                    <div>
                      <strong>{m.nickname || speciesName(m.dex)}</strong> {m.level > 0 && <span className="muted">Nv. {m.level}</span>}
                      <br />
                      <small>{moveNames(m)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ))}
            {playerRow('Nível médio do time', (p) => {
              const levels = partyOf(p).map((m) => m.level).filter((level) => level > 0)
              return levels.length ? Math.round(levels.reduce((a, b) => a + b) / levels.length) : '–'
            })}
            {row('Venceu a Elite', (s) => (s.clearedAt === null ? 'Ainda não' : `Com ${formatMinutes(s.clearedAt)}`))}
            {row('Time da vitória', (s) =>
              s.hallOfFame.length === 0 ? (
                '–'
              ) : (
                <ul className="team-cell">
                  {s.hallOfFame.map((m, i) => (
                    <li key={i}>
                      <Sprite dex={m.dex} name="" size={40} />
                      <span>{m.nickname || speciesName(m.dex)}</span>
                      <span className="muted">Nv. {m.level}</span>
                    </li>
                  ))}
                </ul>
              ),
            )}
            {row('Pokédex', (s) => `${number(s.dexCaught)} capturados, ${number(s.dexSeen)} vistos`)}
            {row('Nas caixas', (s) => (s.boxed === null ? '–' : `${s.boxed} pokémon`))}
            {row('Dinheiro', (s) => (s.money === null ? '–' : `₽ ${number(s.money)}`))}
            {row('Fichas do cassino', (s) => number(s.coins))}
            {row('Treinadores derrotados', (s) => number(s.trainers))}
            {row('Batalhas com treinadores', (s) => number(s.stats?.trainerBattles))}
            {row('Batalhas selvagens', (s) => number(s.stats?.wildBattles))}
            {row('Capturas', (s) => number(s.stats?.captures))}
            {row('Evoluções', (s) => number(s.stats?.evolutions))}
            {row('Visitas ao Centro Pokémon', (s) => number(s.stats?.pokecenter))}
            {row('Passos', (s) => number(s.stats?.steps))}
            {row('Vezes que salvou', (s) => number(s.stats?.saves))}
          </tbody>
        </table>
      </div>
      <h3>Mochilas</h3>
      {POCKETS.map(([pocket, label]) => {
        const items = [...new Set(players.flatMap((p) => p.save?.bag[pocket].map(([id]) => id) ?? []))].sort((a, b) => a - b)
        if (items.length === 0) return <Fragment key={pocket} />
        return (
          <details key={pocket}>
            <summary>
              {label} <span className="muted">({items.length})</span>
            </summary>
            <div className="scroll">
              <table className="compare compare-save compare-bag" style={columns}>
                {head}
                <tbody>
                  {items.map((id) =>
                    row(itemName(id), (s) => {
                      const total = s.bag[pocket].reduce((sum, [item, amount]) => (item === id ? sum + amount : sum), 0)
                      if (total === 0) return '–'
                      return pocket === 'key' ? 'Tem' : number(total)
                    }),
                  )}
                </tbody>
              </table>
            </div>
          </details>
        )
      })}
    </Window>
  )
}
