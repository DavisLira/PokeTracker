import { ABILITIES, ITEMS, MOVES, NATURES, PLACES, SPECIES, pocketOf } from '../shared/gamedata.ts'
import { LINE } from '../shared/firered.ts'
import { TEAM_SIZE } from '../shared/rules.ts'
import type { HandMon, HandProfile, Pick, Player, SaveSnapshot } from '../shared/types.ts'
import { UserError } from './errors.ts'

// O que o jogador escreve à mão no lugar do arquivo do save.

const isInt = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max

/** Um número da lista de nomes do jogo; os nomes vazios são números sem uso. */
const isNamed = (value: unknown, names: string[]): value is number => isInt(value, 0, names.length - 1) && names[value] !== ''

function check(ok: boolean, message: string): asserts ok {
  if (!ok) throw new UserError(message)
}

function handSave(me: Player, now: number): SaveSnapshot {
  check(me.save?.source !== 'file', 'Seus dados vêm do save que você enviou. Para atualizar, envie o save de novo.')
  me.save ??= {
    source: 'hand',
    at: now,
    trainer: '',
    champion: false,
    clearedAt: null,
    hallOfFame: [],
    money: null,
    coins: null,
    dexSeen: null,
    dexCaught: null,
    trainers: null,
    stats: null,
    bag: { items: [], balls: [], tms: [], berries: [], key: [], pc: [] },
    party: [],
    boxed: null,
    picks: {},
    outside: null,
  }
  me.save.at = now
  return me.save
}

export function setMon(me: Player, pick: Pick, mon: HandMon, now: number): void {
  const { dex, moves, nature, ability, item, stats, place, metLevel, shiny } = mon
  check(LINE.get(pick.line)!.dex.includes(dex), 'Esta evolução não é deste pokémon.')
  check(Array.isArray(moves) && moves.length <= 4 && moves.every((m) => isNamed(m, MOVES)), 'Golpe inválido.')
  check(nature === null || isNamed(nature, NATURES), 'Natureza inválida.')
  check(ability === null || (isNamed(ability, ABILITIES) && SPECIES[dex - 1]!.slice(6).includes(ability)), 'Este pokémon não tem essa habilidade.')
  check(item === 0 || isNamed(item, ITEMS), 'Item inválido.')
  check(stats === null || (Array.isArray(stats) && stats.length === 6 && stats.every((s) => isInt(s, 1, 999))), 'Preencha os 6 atributos ou deixe todos em branco.')
  check(place === null || isNamed(place, PLACES), 'Lugar inválido.')
  check(metLevel === null || isInt(metLevel, 0, 100), 'O nível vai de 0 a 100.')
  // Apelido, nível e time ficam na run, e a tela junta com o que está aqui.
  handSave(me, now).picks[pick.line] = {
    dex, moves, nature, ability, item, stats, place, metLevel, shiny: shiny === true,
    level: pick.level, nickname: pick.nickname, inParty: pick.inTeam, ivs: null, evs: null,
  }
}

export function setProfile(me: Player, profile: HandProfile, now: number): void {
  const { trainer, money, coins, dexSeen, dexCaught, clearedAt, hallOfFame } = profile ?? {}
  check(typeof trainer === 'string' && trainer.length <= 7, 'O nome do treinador vai até 7 letras.')
  check(money === null || isInt(money, 0, 999_999), 'O dinheiro vai até 999.999.')
  check(coins === null || isInt(coins, 0, 9999), 'As fichas vão até 9.999.')
  check([dexSeen, dexCaught].every((n) => n === null || isInt(n, 0, 386)), 'A Pokédex vai até 386.')
  check(clearedAt === null || isInt(clearedAt, 0, 999 * 60 + 59), 'Tempo da vitória inválido.')
  check(Array.isArray(hallOfFame) && hallOfFame.length <= TEAM_SIZE, 'O time vai até 6 pokémon.')
  const team = hallOfFame.map((mon) => {
    check(isInt(mon?.dex, 1, SPECIES.length) && isInt(mon.level, 1, 100), 'Confira os pokémon e os níveis do time da vitória.')
    check(typeof mon.nickname === 'string' && mon.nickname.length <= 12, 'O apelido vai até 12 letras.')
    return { dex: mon.dex, level: mon.level, nickname: mon.nickname.trim() }
  })
  Object.assign(handSave(me, now), { trainer: trainer.trim(), money, coins, dexSeen, dexCaught, clearedAt, champion: clearedAt !== null, hallOfFame: team })
}

/** Muda a quantidade de um item na mochila; zero tira. */
export function setItem(me: Player, item: number, amount: number, now: number): void {
  check(item !== 0 && isNamed(item, ITEMS), 'Item inválido.')
  check(isInt(amount, 0, 999), 'A quantidade vai até 999.')
  const { bag } = handSave(me, now)
  const pocket = pocketOf(item)
  const rest = bag[pocket].filter(([id]) => id !== item)
  bag[pocket] = amount === 0 ? rest : [...rest, [item, amount] as [number, number]].sort((a, b) => a[0] - b[0])
}
