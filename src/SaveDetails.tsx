import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { ABILITIES, ITEMS, MOVES, NATURES, PLACES, TM_MOVES } from '../shared/gamedata.ts'
import { natureEffect, speciesName } from '../shared/save.ts'
import type { Player, Pocket, RoomView, SaveMon, SaveSnapshot } from '../shared/types.ts'
import { Sprite, Window, formatDate, formatMinutes } from './ui.tsx'

const STATS = ['HP', 'Ataque', 'Defesa', 'Velocidade', 'Ataque especial', 'Defesa especial']
const POCKETS: [Pocket, string][] = [
  ['items', 'Itens'],
  ['balls', 'Poké Balls'],
  ['tms', 'TMs e HMs'],
  ['berries', 'Berries'],
  ['key', 'Itens importantes'],
  ['pc', 'Guardados no PC'],
]
const FIRST_TM = ITEMS.indexOf('TM01')

const number = (n: number) => n.toLocaleString('pt-BR')
const moveNames = (mon: SaveMon) => mon.moves.map((m) => MOVES[m]).join(', ')

function itemName(id: number): string {
  const move = TM_MOVES[id - FIRST_TM]
  return id >= FIRST_TM && move ? `${ITEMS[id]} ${MOVES[move]}` : ITEMS[id]!
}

function origin(mon: SaveMon): string {
  const place = PLACES[mon.place]
  if (mon.metLevel === 0) return place ? `Nasceu de um ovo em ${place}` : 'Nasceu de um ovo'
  return place ? `${place}, no nível ${mon.metLevel}` : `Troca ou evento, no nível ${mon.metLevel}`
}

/** Golpes, natureza e atributos de um pokémon, como estavam no último save. */
export function MonDetails({ mon }: { mon: SaveMon }) {
  const [up, down] = natureEffect(mon.nature)
  const facts: [string, ReactNode][] = [
    ['Espécie', `${speciesName(mon.dex)}${mon.shiny ? ', shiny' : ''}`],
    ['Golpes', moveNames(mon) || 'Nenhum'],
    ['Natureza', up === down ? `${NATURES[mon.nature]} (neutra)` : `${NATURES[mon.nature]} (mais ${STATS[up]!.toLowerCase()}, menos ${STATS[down]!.toLowerCase()})`],
    ['Habilidade', ABILITIES[mon.ability]],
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
      <table>
        <thead>
          <tr>
            <th scope="col">Atributo</th>
            <th scope="col">Valor</th>
            <th scope="col">IV</th>
            <th scope="col">EV</th>
          </tr>
        </thead>
        <tbody>
          {STATS.map((label, i) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{mon.stats[i]}</td>
              <td>{mon.ivs[i]}</td>
              <td>{mon.evs[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const isPick = (save: SaveSnapshot, mon: SaveMon) => Object.values(save.picks).some((p) => JSON.stringify(p) === JSON.stringify(mon))

/** No perfil do jogador: quem está no time sem ser do sorteio, e a mochila. */
export function SaveWindow({ save }: { save: SaveSnapshot }) {
  const others = save.party.filter((m) => !isPick(save, m))
  return (
    <Window title="No último save" aside={<span className="count">{formatDate(save.at)}</span>}>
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
      <h3>Mochila</h3>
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
      <Window title="Pelos saves">
        <p>Quando alguém enviar o save em “Minha run”, aparecem aqui golpes, itens, dinheiro, Pokédex, batalhas e o time que venceu a Elite.</p>
      </Window>
    )
  }
  const row = (label: string, cell: (save: SaveSnapshot) => ReactNode) => (
    <tr key={label}>
      <th scope="row">{label}</th>
      {players.map((p) => (
        <td key={p.id}>{p.save ? cell(p.save) : <span className="muted">–</span>}</td>
      ))}
    </tr>
  )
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
    <Window title="Pelos saves">
      <p className="muted">Como cada um estava no último save que enviou.</p>
      <div className="scroll">
        <table className="compare compare-save" style={columns}>
          {head}
          <tbody>
            <tr>
              <th scope="row">Save enviado</th>
              {players.map((p) => (
                <td key={p.id}>{p.save ? formatDate(p.save.at) : <span className="muted">Nenhum</span>}</td>
              ))}
            </tr>
            {row('Treinador', (s) => s.trainer)}
            {row('Time e golpes', (s) => (
              <ul className="team-cell">
                {s.party.map((m, i) => (
                  <li key={i}>
                    <Sprite dex={m.dex} name="" size={40} />
                    <div>
                      <strong>{m.nickname || speciesName(m.dex)}</strong> <span className="muted">Nv. {m.level}</span>
                      <br />
                      <small>{moveNames(m)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ))}
            {row('Nível médio do time', (s) => (s.party.length ? Math.round(s.party.reduce((sum, m) => sum + m.level, 0) / s.party.length) : '–'))}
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
            {row('Pokédex', (s) => `${s.dexCaught} capturados, ${s.dexSeen} vistos`)}
            {row('Nas caixas', (s) => `${s.boxed} pokémon`)}
            {row('Dinheiro', (s) => `₽ ${number(s.money)}`)}
            {row('Fichas do cassino', (s) => number(s.coins))}
            {row('Treinadores derrotados', (s) => number(s.trainers))}
            {row('Batalhas com treinadores', (s) => number(s.stats.trainerBattles))}
            {row('Batalhas selvagens', (s) => number(s.stats.wildBattles))}
            {row('Capturas', (s) => number(s.stats.captures))}
            {row('Evoluções', (s) => number(s.stats.evolutions))}
            {row('Visitas ao Centro Pokémon', (s) => number(s.stats.pokecenter))}
            {row('Passos', (s) => number(s.stats.steps))}
            {row('Vezes que salvou', (s) => number(s.stats.saves))}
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
