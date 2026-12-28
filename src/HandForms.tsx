import { useState, type FormEvent } from 'react'
import { ABILITIES, ITEMS, MOVES, NATURES, PLACES, SPECIES } from '../shared/gamedata.ts'
import { TEAM_SIZE } from '../shared/rules.ts'
import { SPECIES_NAMES, speciesName } from '../shared/save.ts'
import type { HallMon, HandMon, Pick, Player, SaveMon } from '../shared/types.ts'
import type { Act } from './RoomPage.tsx'
import { STATS, itemName } from './SaveDetails.tsx'
import { ErrorNote, Window, lineOf } from './ui.tsx'

// Formulários para escrever à mão o que o arquivo do save traria.

const ITEM_NAMES = ITEMS.map((name, id) => name && itemName(id))

/** Sugestões dos campos com nome do jogo; fica uma vez na página. */
export function NameLists() {
  const lists = { golpes: MOVES, itens: ITEM_NAMES, lugares: PLACES, especies: SPECIES_NAMES }
  return (
    <>
      {Object.entries(lists).map(([id, names]) => (
        <datalist key={id} id={id}>
          {[...new Set(names)].filter(Boolean).sort().map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      ))}
    </>
  )
}

/** O número de um nome digitado; null se estiver em branco. Lança se o nome não existir. */
function idOf(names: string[], typed: string, what: string): number | null {
  const name = typed.trim().toLowerCase()
  if (!name) return null
  const id = names.findIndex((n) => n.toLowerCase() === name)
  if (id === -1) throw new Error(`Não achei ${what} “${typed.trim()}”. Use o nome em inglês, como no jogo, e escolha uma das sugestões.`)
  return id
}

const numberOrNull = (value: string): number | null => (value.trim() === '' ? null : Number(value))
const text = (form: FormData, name: string) => String(form.get(name) ?? '')

/** Apelido e nível de um pokémon e, para quem não envia o arquivo, tudo que a tela dele mostra no jogo. */
export function MonForm({ pick, details, byHand, act, onDone }: { pick: Pick; details?: SaveMon; byHand: boolean; act: Act; onDone: () => void }) {
  const [error, setError] = useState('')
  const line = lineOf(pick.line)
  const abilities = [...new Set(line.dex.flatMap((dex) => SPECIES[dex - 1]!.slice(6)))].filter((a) => a > 0)

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')
    const form = new FormData(e.currentTarget)
    let mon: HandMon | undefined
    try {
      if (byHand) mon = readMon(form)
    } catch (err) {
      setError((err as Error).message)
      return
    }
    void act({ type: 'edit', line: pick.line, nickname: text(form, 'nickname'), level: Number(form.get('level')), details: mon }).then((ok) => ok && onDone())
  }

  return (
    <form className="stack hand" onSubmit={submit}>
      <div className="fields">
        <label>
          Apelido
          <input name="nickname" defaultValue={pick.nickname} maxLength={12} />
        </label>
        <label>
          Nível
          <input name="level" type="number" min={0} max={100} defaultValue={pick.level || ''} />
        </label>
        {byHand && (
          <>
            <label>
              Evolução atual
              <select name="dex" defaultValue={details?.dex ?? line.dex[0]}>
                {line.dex.map((dex) => (
                  <option key={dex} value={dex}>
                    {speciesName(dex)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Natureza
              <select name="nature" defaultValue={details?.nature ?? ''}>
                <option value="">Não informada</option>
                {NATURES.map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Habilidade
              <select name="ability" defaultValue={details?.ability ?? ''}>
                <option value="">Não informada</option>
                {abilities.map((id) => (
                  <option key={id} value={id}>
                    {ABILITIES[id]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Item
              <input name="item" list="itens" defaultValue={details?.item ? ITEM_NAMES[details.item] : ''} />
            </label>
          </>
        )}
      </div>
      {byHand && (
        <>
          <fieldset>
            <legend>Golpes</legend>
            <div className="fields">
              {[0, 1, 2, 3].map((i) => (
                <input key={i} name="move" list="golpes" aria-label={`Golpe ${i + 1}`} placeholder={`Golpe ${i + 1}`} defaultValue={MOVES[details?.moves[i] ?? 0]} />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Atributos</legend>
            <div className="fields">
              {STATS.map((label, i) => (
                <label key={label}>
                  {label}
                  <input name="stat" type="number" min={1} max={999} defaultValue={details?.stats?.[i] ?? ''} />
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Onde foi capturado</legend>
            <div className="fields">
              <label>
                Lugar
                <input name="place" list="lugares" defaultValue={PLACES[details?.place ?? 0]} />
              </label>
              <label>
                Nível na captura
                <input name="metLevel" type="number" min={0} max={100} defaultValue={details?.metLevel ?? ''} />
              </label>
              <label className="option">
                <input name="shiny" type="checkbox" defaultChecked={details?.shiny} />
                <span>É shiny</span>
              </label>
            </div>
          </fieldset>
        </>
      )}
      <ErrorNote>{error}</ErrorNote>
      <div className="row">
        <button className="primary">Salvar</button>
        <button type="button" onClick={onDone}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

function readMon(form: FormData): HandMon {
  const stats = form.getAll('stat').map((s) => numberOrNull(String(s)))
  const filled = stats.filter((s) => s !== null)
  if (filled.length > 0 && filled.length < stats.length) throw new Error('Preencha os 6 atributos ou deixe todos em branco.')
  return {
    dex: Number(form.get('dex')),
    moves: form.getAll('move').flatMap((m) => idOf(MOVES, String(m), 'o golpe') ?? []),
    nature: numberOrNull(text(form, 'nature')),
    ability: numberOrNull(text(form, 'ability')),
    item: idOf(ITEM_NAMES, text(form, 'item'), 'o item') ?? 0,
    stats: filled.length > 0 ? filled : null,
    place: idOf(PLACES, text(form, 'place'), 'o lugar'),
    metLevel: numberOrNull(text(form, 'metLevel')),
    shiny: form.has('shiny'),
  }
}

/** O progresso que o jogo mostra no cartão do treinador, na Pokédex e na mochila. */
export function HandWindow({ player, act }: { player: Player; act: Act }) {
  const save = player.save
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [cleared, setCleared] = useState(save?.clearedAt != null)
  const [hall, setHall] = useState<{ name: string; level: string; nickname: string }[]>(() => toRows(save?.hallOfFame ?? []))

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')
    setDone(false)
    const form = new FormData(e.currentTarget)
    const number = (name: string) => numberOrNull(text(form, name))
    let hallOfFame: HallMon[] = []
    try {
      if (cleared) {
        hallOfFame = hall
          .filter((m) => m.name.trim())
          .map((m) => ({ dex: idOf(SPECIES_NAMES, m.name, 'o pokémon')! + 1, level: Number(m.level), nickname: m.nickname }))
      }
    } catch (err) {
      setError((err as Error).message)
      return
    }
    const profile = {
      trainer: text(form, 'trainer'),
      money: number('money'),
      coins: number('coins'),
      dexCaught: number('dexCaught'),
      dexSeen: number('dexSeen'),
      clearedAt: cleared ? Number(form.get('clearedH')) * 60 + Number(form.get('clearedM')) : null,
      hallOfFame,
    }
    void act({ type: 'profile', profile }).then(setDone)
  }

  const copyTeam = () =>
    setHall(
      toRows(
        player.picks.filter((p) => p.inTeam).map((p) => ({ dex: save?.picks[p.line]?.dex ?? lineOf(p.line).dex[0]!, level: p.level, nickname: p.nickname })),
      ),
    )
  const setRow = (i: number, change: Partial<(typeof hall)[number]>) => setHall(hall.map((row, j) => (i === j ? { ...row, ...change } : row)))

  return (
    <Window title="Preencher à mão">
      <p className="muted">
        Para quem não tem o arquivo do save, como no Switch. Preencha só o que quiser. Golpes e atributos ficam em “Editar”, em cada pokémon. Se um dia você
        enviar um save, ele substitui o que está aqui.
      </p>
      <form className="stack hand" onSubmit={submit}>
        <div className="fields">
          <label>
            Nome do treinador
            <input name="trainer" maxLength={7} defaultValue={save?.trainer} />
          </label>
          <label>
            Dinheiro
            <input name="money" type="number" min={0} max={999999} defaultValue={save?.money ?? ''} />
          </label>
          <label>
            Fichas do cassino
            <input name="coins" type="number" min={0} max={9999} defaultValue={save?.coins ?? ''} />
          </label>
          <label>
            Pokédex: capturados
            <input name="dexCaught" type="number" min={0} max={386} defaultValue={save?.dexCaught ?? ''} />
          </label>
          <label>
            Pokédex: vistos
            <input name="dexSeen" type="number" min={0} max={386} defaultValue={save?.dexSeen ?? ''} />
          </label>
        </div>
        <label className="option">
          <input type="checkbox" checked={cleared} onChange={(e) => setCleared(e.target.checked)} />
          <span>
            <strong>Já venci a Elite</strong>
            <small>Só entra na comparação. Para encerrar sua run, use “Zerei o jogo”.</small>
          </span>
        </label>
        {cleared && (
          <fieldset>
            <legend>Vitória na Elite</legend>
            <div className="fields">
              <label>
                Com quantas horas
                <input name="clearedH" type="number" min={0} max={999} required defaultValue={save?.clearedAt == null ? '' : Math.floor(save.clearedAt / 60)} />
              </label>
              <label>
                E minutos
                <input name="clearedM" type="number" min={0} max={59} defaultValue={save?.clearedAt == null ? '' : save.clearedAt % 60} />
              </label>
            </div>
            <ul className="hall">
              {hall.map((mon, i) => (
                <li key={i}>
                  <input list="especies" aria-label={`Pokémon ${i + 1}`} placeholder={`Pokémon ${i + 1}`} value={mon.name} onChange={(e) => setRow(i, { name: e.target.value })} />
                  <input type="number" min={1} max={100} aria-label={`Nível do pokémon ${i + 1}`} placeholder="Nv." required={mon.name.trim() !== ''} value={mon.level} onChange={(e) => setRow(i, { level: e.target.value })} />
                  <input maxLength={12} aria-label={`Apelido do pokémon ${i + 1}`} placeholder="Apelido" value={mon.nickname} onChange={(e) => setRow(i, { nickname: e.target.value })} />
                </li>
              ))}
            </ul>
            <button type="button" onClick={copyTeam}>
              Copiar do meu time atual
            </button>
          </fieldset>
        )}
        <ErrorNote>{error}</ErrorNote>
        <div className="row">
          <button className="primary">Salvar progresso</button>
          {done && <span role="status">Salvo.</span>}
        </div>
      </form>
      <BagForm act={act} />
    </Window>
  )
}

function toRows(mons: HallMon[]) {
  return Array.from({ length: TEAM_SIZE }, (_, i) => {
    const mon = mons[i]
    return { name: mon ? speciesName(mon.dex) : '', level: mon?.level ? String(mon.level) : '', nickname: mon?.nickname ?? '' }
  })
}

function BagForm({ act }: { act: Act }) {
  const [error, setError] = useState('')
  return (
    <form
      className="stack hand"
      onSubmit={(e) => {
        e.preventDefault()
        setError('')
        const target = e.currentTarget
        const form = new FormData(target)
        let item: number
        try {
          item = idOf(ITEM_NAMES, text(form, 'item'), 'o item')!
        } catch (err) {
          setError((err as Error).message)
          return
        }
        void act({ type: 'bag', item, amount: Number(form.get('amount')) }).then((ok) => {
          if (!ok) return
          target.reset()
          target.querySelector('input')?.focus()
        })
      }}
    >
      <h3>Mochila</h3>
      <div className="row">
        <label>
          Item
          <input name="item" list="itens" required />
        </label>
        <label>
          Quantidade
          <input name="amount" type="number" min={0} max={999} defaultValue={1} required className="short" />
        </label>
        <button>Pôr na mochila</button>
      </div>
      <p className="muted">Para corrigir, escreva o item de novo com a quantidade certa. Com 0, ele sai.</p>
      <ErrorNote>{error}</ErrorNote>
    </form>
  )
}
