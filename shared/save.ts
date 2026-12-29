// Lê o arquivo de save do FireRed. O navegador usa para mostrar a prévia, e o servidor lê
// o arquivo de novo na hora de registrar. O arquivo em si não fica guardado.
//
// O formato segue include/save.h, include/global.h e include/pokemon.h de
// github.com/pret/pokefirered. O jogo guarda dois saves alternados de 14 setores,
// fora de ordem, cada um com o próprio checksum.
import { BADGES, LINE } from './firered.ts'
import { ITEMS, MOVES, SPECIES } from './gamedata.ts'
import type { HallMon, OutsideMon, Player, Pocket, SaveMon, SaveSnapshot } from './types.ts'

const SECTOR_SIZE = 0x1000
const SECTOR_DATA = 0xf80
const SECTORS_PER_SLOT = 14
const SIGNATURE = 0x08012025
// Bytes que contam no checksum de cada setor, pelo id: SaveBlock2, SaveBlock1 e as caixas.
const CHUNK_SIZES = [0xf24, 0xf80, 0xf80, 0xf80, 0xee8, ...Array<number>(8).fill(0xf80), 0x7d0]

const PLAY_HOURS = 0x0e
const PLAY_MINUTES = 0x10
const GAME_ID = 0xac
const DEX_CAUGHT = 0x28
const DEX_SEEN = 0x5c
const ENCRYPTION_KEY = 0xf20
const MONEY = 0x290
const COINS = 0x294
const GAME_STATS = 0x1200
const STAT_FIRST_CLEAR = 1
const STAT_CLEARS = 10
const HALL_TEAMS = 50
const HALL_MON_SIZE = 20
const PARTY_COUNT = 0x34
const PARTY = 0x38
const FLAGS = 0xee0
const FLAG_TRAINERS = 0x500
const TRAINER_COUNT = 743
const FLAG_BADGE_1 = 0x820
const FLAG_GAME_CLEAR = 0x82c
const BOXES = 4
const BOX_SLOTS = 14 * 30
const BOX_MON_SIZE = 80
const PARTY_MON_SIZE = 100
const PARTY_LEVEL = 0x54

// A mochila e o PC. A quantidade é embaralhada com a chave do save, menos no PC.
const POCKETS: Record<Pocket, { at: number; slots: number; plain?: boolean }> = {
  items: { at: 0x310, slots: 42 },
  key: { at: 0x3b8, slots: 30 },
  balls: { at: 0x430, slots: 13 },
  tms: { at: 0x464, slots: 58 },
  berries: { at: 0x54c, slots: 43 },
  pc: { at: 0x298, slots: 30, plain: true },
}

// Em que posição ficam os blocos de cada pokémon (espécie, golpes, EVs e resto) em cada ordem possível.
const BLOCK_ORDERS = '0123 0132 0213 0312 0231 0321 1023 1032 2013 3012 2031 3021 1203 1302 2103 3102 2301 3201 1230 1320 2130 3120 2310 3210'.split(' ')

// Curva de experiência por número na Pokédex: m = média, l = meio lenta, f = rápida, s = lenta.
const CURVES =
  'lllllllllmmmmmmlllmmmmmmmmmmllllllffmmffmmlllmmmmmmmmmmmmssllllllllllllsslllmmmmmmmmmmmmmsslllmmmmmmmssmmmmmmmssfmmmmmmssmmmmmsssssmmmmmmmmmmsssssssssl'

const NAMES =
  "BULBASAUR,IVYSAUR,VENUSAUR,CHARMANDER,CHARMELEON,CHARIZARD,SQUIRTLE,WARTORTLE,BLASTOISE,CATERPIE,METAPOD,BUTTERFREE,WEEDLE,KAKUNA,BEEDRILL,PIDGEY,PIDGEOTTO,PIDGEOT,RATTATA,RATICATE,SPEAROW,FEAROW,EKANS,ARBOK,PIKACHU,RAICHU,SANDSHREW,SANDSLASH,NIDORAN♀,NIDORINA,NIDOQUEEN,NIDORAN♂,NIDORINO,NIDOKING,CLEFAIRY,CLEFABLE,VULPIX,NINETALES,JIGGLYPUFF,WIGGLYTUFF,ZUBAT,GOLBAT,ODDISH,GLOOM,VILEPLUME,PARAS,PARASECT,VENONAT,VENOMOTH,DIGLETT,DUGTRIO,MEOWTH,PERSIAN,PSYDUCK,GOLDUCK,MANKEY,PRIMEAPE,GROWLITHE,ARCANINE,POLIWAG,POLIWHIRL,POLIWRATH,ABRA,KADABRA,ALAKAZAM,MACHOP,MACHOKE,MACHAMP,BELLSPROUT,WEEPINBELL,VICTREEBEL,TENTACOOL,TENTACRUEL,GEODUDE,GRAVELER,GOLEM,PONYTA,RAPIDASH,SLOWPOKE,SLOWBRO,MAGNEMITE,MAGNETON,FARFETCH'D,DODUO,DODRIO,SEEL,DEWGONG,GRIMER,MUK,SHELLDER,CLOYSTER,GASTLY,HAUNTER,GENGAR,ONIX,DROWZEE,HYPNO,KRABBY,KINGLER,VOLTORB,ELECTRODE,EXEGGCUTE,EXEGGUTOR,CUBONE,MAROWAK,HITMONLEE,HITMONCHAN,LICKITUNG,KOFFING,WEEZING,RHYHORN,RHYDON,CHANSEY,TANGELA,KANGASKHAN,HORSEA,SEADRA,GOLDEEN,SEAKING,STARYU,STARMIE,MR. MIME,SCYTHER,JYNX,ELECTABUZZ,MAGMAR,PINSIR,TAUROS,MAGIKARP,GYARADOS,LAPRAS,DITTO,EEVEE,VAPOREON,JOLTEON,FLAREON,PORYGON,OMANYTE,OMASTAR,KABUTO,KABUTOPS,AERODACTYL,SNORLAX,ARTICUNO,ZAPDOS,MOLTRES,DRATINI,DRAGONAIR,DRAGONITE,MEWTWO,MEW".split(',')

// Letras do jogo, em trechos seguidos a partir de cada código.
const CHARS = new Map<number, string>()
for (const [start, text] of [
  [0x00, ' ÀÁÂÇÈÉÊËÌ'],
  [0x0b, 'ÎÏÒÓÔŒÙÚÛÑßàá'],
  [0x19, 'çèéêëì'],
  [0x20, 'îïòóôœùúûñºª'],
  [0x2d, '&+'],
  [0x5a, 'Í'],
  [0x68, 'â'],
  [0x6f, 'í'],
  [0xa1, "0123456789!?.-·…“”‘'♂♀"],
  [0xb8, ',×/ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'],
  [0xf0, ':ÄÖÜäöü'],
] as const) {
  ;[...text].forEach((char, i) => CHARS.set(start + i, char))
}

export interface GameSave extends Omit<SaveSnapshot, 'at' | 'picks' | 'outside' | 'source'> {
  minutes: number
  /** Índices das insígnias em BADGES. */
  badges: number[]
  /** Todos, com o time primeiro. */
  mons: SaveMon[]
}

export class SaveError extends Error {}

export function parseSave(file: Uint8Array): GameSave {
  const save = trimWrapper(file)
  const slots = [0, 1].map((n) => readSlot(save, n)).filter((s) => s !== null)
  const slot = slots.sort((a, b) => b.counter - a.counter)[0]
  if (!slot) {
    throw new SaveError('Este arquivo não é um save do FireRed, ou está corrompido. Envie o .sav, .srm ou .sps do jogo, e não um save state do emulador.')
  }
  const profile = slot.chunks[0]!
  // Ruby e Sapphire gravam 0 aqui, e Emerald, a chave que embaralha os itens.
  if (profile.getUint32(GAME_ID, true) !== 1) throw new SaveError('Este save é de outro jogo de Pokémon. O desafio é no FireRed.')

  const world = joinChunks(slot.chunks.slice(1, 5))
  const boxes = joinChunks(slot.chunks.slice(5))
  const key = profile.getUint32(ENCRYPTION_KEY, true)
  const flag = (id: number) => ((world.getUint8(FLAGS + (id >> 3)) >> (id & 7)) & 1) === 1
  const stat = (id: number) => (world.getUint32(GAME_STATS + id * 4, true) ^ key) >>> 0

  const mons: SaveMon[] = []
  const partyCount = Math.min(world.getUint8(PARTY_COUNT), 6)
  for (let i = 0; i < partyCount; i++) {
    const mon = readMon(world, PARTY + i * PARTY_MON_SIZE, true)
    if (mon) mons.push(mon)
  }
  for (let i = 0; i < BOX_SLOTS; i++) {
    const mon = readMon(boxes, BOXES + i * BOX_MON_SIZE, false)
    if (mon) mons.push(mon)
  }

  const firstClear = stat(STAT_FIRST_CLEAR)
  return {
    minutes: Math.min(profile.getUint16(PLAY_HOURS, true), 999) * 60 + profile.getUint8(PLAY_MINUTES),
    badges: BADGES.map((_, i) => i).filter((i) => flag(FLAG_BADGE_1 + i)),
    mons,
    trainer: readText(profile, 0, 7),
    clearedAt: stat(STAT_CLEARS) > 0 ? (firstClear >>> 16) * 60 + ((firstClear >>> 8) & 0xff) : null,
    champion: flag(FLAG_GAME_CLEAR),
    hallOfFame: readHallOfFame(save),
    money: (world.getUint32(MONEY, true) ^ key) >>> 0,
    coins: world.getUint16(COINS, true) ^ (key & 0xffff),
    dexSeen: countBits(profile, DEX_SEEN),
    dexCaught: countBits(profile, DEX_CAUGHT),
    trainers: Array.from({ length: TRAINER_COUNT }, (_, i) => flag(FLAG_TRAINERS + i)).filter(Boolean).length,
    stats: {
      steps: stat(5),
      wildBattles: stat(8),
      trainerBattles: stat(9),
      captures: stat(11),
      evolutions: stat(14),
      pokecenter: stat(15),
      saves: stat(0),
    },
    party: mons.filter((m) => m.inParty),
    boxed: mons.filter((m) => !m.inParty).length,
    bag: Object.fromEntries(
      Object.entries(POCKETS).map(([pocket, { at, slots, plain }]) => {
        const items: [number, number][] = []
        for (let i = 0; i < slots; i++) {
          const item = world.getUint16(at + i * 4, true)
          const amount = world.getUint16(at + i * 4 + 2, true) ^ (plain ? 0 : key & 0xffff)
          if (item > 0 && item < ITEMS.length && amount > 0) items.push([item, amount])
        }
        return [pocket, items]
      }),
    ) as Record<Pocket, [number, number][]>,
  }
}

/**
 * Alguns programas (como o SharkPort, dos .sps) põem um cabeçalho antes do save. Ele é
 * achado pela assinatura, que fica sempre 8 bytes antes do fim de um setor.
 */
function trimWrapper(file: Uint8Array): Uint8Array {
  const view = new DataView(file.buffer, file.byteOffset, file.length)
  for (let i = 0; i + 4 <= file.length; i++) {
    if (file[i] === (SIGNATURE & 0xff) && view.getUint32(i, true) === SIGNATURE) return file.subarray((i + 8) % SECTOR_SIZE)
  }
  return file
}

/** O time da última vitória na Elite, que fica nos setores 28 e 29. */
function readHallOfFame(file: Uint8Array): HallMon[] {
  const start = 2 * SECTORS_PER_SLOT * SECTOR_SIZE
  if (file.length < start + 2 * SECTOR_SIZE) return []
  const sectors = [0, 1].map((i) => new DataView(file.buffer, file.byteOffset + start + i * SECTOR_SIZE, SECTOR_SIZE))
  if (sectors.some((s) => s.getUint32(0xff8, true) !== SIGNATURE)) return []
  const data = joinChunks(sectors)
  let last: HallMon[] = []
  for (let team = 0; team < HALL_TEAMS; team++) {
    const mons: HallMon[] = []
    for (let i = 0; i < 6; i++) {
      const at = (team * 6 + i) * HALL_MON_SIZE
      const packed = data.getUint16(at + 8, true)
      const dex = packed & 0x1ff
      if (dex >= 1 && dex <= NAMES.length) mons.push({ dex, level: packed >> 9, nickname: ownName(readText(data, at + 10, 10), dex) })
    }
    if (mons.length === 0) break
    last = mons
  }
  return last
}

function countBits(view: DataView, at: number): number {
  let count = 0
  for (let i = 0; i < 386; i++) count += (view.getUint8(at + (i >> 3)) >> (i & 7)) & 1
  return count
}

function readText(view: DataView, at: number, length: number): string {
  let text = ''
  for (let i = 0; i < length; i++) {
    const code = view.getUint8(at + i)
    if (code === 0xff) break
    text += CHARS.get(code) ?? ''
  }
  return text.trim()
}

/** O apelido, ou vazio quando o pokémon está com o nome da espécie. */
const ownName = (name: string, dex: number) => (name === NAMES[dex - 1] ? '' : name)

/** Um dos dois saves do arquivo, com os setores em ordem; null se faltar ou falhar algum. */
function readSlot(file: Uint8Array, slot: number): { counter: number; chunks: DataView[] } | null {
  const start = slot * SECTORS_PER_SLOT * SECTOR_SIZE
  if (file.length < start + SECTORS_PER_SLOT * SECTOR_SIZE) return null
  const chunks: DataView[] = []
  let counter = 0
  for (let i = 0; i < SECTORS_PER_SLOT; i++) {
    const sector = new DataView(file.buffer, file.byteOffset + start + i * SECTOR_SIZE, SECTOR_SIZE)
    const id = sector.getUint16(0xff4, true)
    if (sector.getUint32(0xff8, true) !== SIGNATURE || id >= SECTORS_PER_SLOT) return null
    if (sectorChecksum(sector, CHUNK_SIZES[id]!) !== sector.getUint16(0xff6, true)) return null
    chunks[id] = new DataView(sector.buffer, sector.byteOffset, SECTOR_DATA)
    counter = sector.getUint32(0xffc, true)
  }
  return Object.keys(chunks).length === SECTORS_PER_SLOT ? { counter, chunks } : null
}

function sectorChecksum(sector: DataView, size: number): number {
  let sum = 0
  for (let i = 0; i < size; i += 4) sum = (sum + sector.getUint32(i, true)) >>> 0
  return ((sum >>> 16) + sum) & 0xffff
}

function joinChunks(chunks: DataView[]): DataView {
  const all = new Uint8Array(chunks.length * SECTOR_DATA)
  chunks.forEach((c, i) => all.set(new Uint8Array(c.buffer, c.byteOffset, SECTOR_DATA), i * SECTOR_DATA))
  return new DataView(all.buffer)
}

/** Lê um pokémon; null para vaga vazia, ovo, dado corrompido ou espécie de fora de Kanto. */
function readMon(view: DataView, at: number, inParty: boolean): SaveMon | null {
  const personality = view.getUint32(at, true)
  const otId = view.getUint32(at + 4, true)
  const key = (personality ^ otId) >>> 0
  const data = new DataView(new ArrayBuffer(48))
  let sum = 0
  for (let i = 0; i < 48; i += 4) {
    const word = (view.getUint32(at + 32 + i, true) ^ key) >>> 0
    data.setUint32(i, word, true)
    sum += (word & 0xffff) + (word >>> 16)
  }
  if ((sum & 0xffff) !== view.getUint16(at + 28, true)) return null

  const [growth, attacks, effort, misc] = [...BLOCK_ORDERS[personality % 24]!].map((n) => Number(n) * 12) as [number, number, number, number]
  const genes = data.getUint32(misc + 4, true)
  const isEgg = (genes >>> 30) & 1
  const dex = data.getUint16(growth, true)
  if (dex < 1 || dex > NAMES.length || isEgg) return null

  const level = inParty ? view.getUint8(at + PARTY_LEVEL) : levelAt(CURVES[dex - 1]!, data.getUint32(growth + 4, true))
  const nature = personality % 25
  const ivs = [0, 1, 2, 3, 4, 5].map((i) => (genes >>> (i * 5)) & 31)
  const evs = [0, 1, 2, 3, 4, 5].map((i) => data.getUint8(effort + i))
  const species = SPECIES[dex - 1]!
  const origin = data.getUint16(misc + 2, true)
  const item = data.getUint16(growth + 2, true)
  return {
    dex,
    level,
    nickname: ownName(readText(view, at + 8, 10), dex),
    inParty,
    moves: [0, 1, 2, 3].map((i) => data.getUint16(attacks + i * 2, true)).filter((m) => m > 0 && m < MOVES.length),
    nature,
    ability: (genes >>> 31 && species[7]) || species[6]!,
    item: item < ITEMS.length ? item : 0,
    stats: ivs.map((iv, i) => statAt(i, species[i]!, iv, evs[i]!, level, nature)),
    ivs,
    evs,
    place: data.getUint8(misc + 1),
    metLevel: origin & 0x7f,
    shiny: ((otId >>> 16) ^ (otId & 0xffff) ^ (personality >>> 16) ^ (personality & 0xffff)) < 8,
  }
}

function statAt(index: number, base: number, iv: number, ev: number, level: number, nature: number): number {
  const raw = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100)
  if (index === 0) return raw + level + 10
  const [up, down] = natureEffect(nature)
  if (up === down) return raw + 5
  if (index === up) return Math.floor(((raw + 5) * 110) / 100)
  if (index === down) return Math.floor(((raw + 5) * 90) / 100)
  return raw + 5
}

/** Quais atributos a natureza aumenta e diminui; iguais quando ela é neutra. */
export const natureEffect = (nature: number): [number, number] => [Math.floor(nature / 5) + 1, (nature % 5) + 1]

function levelAt(curve: string, experience: number): number {
  let level = 1
  while (level < 100 && experience >= experienceFor(curve, level + 1)) level++
  return level
}

function experienceFor(curve: string, n: number): number {
  const cube = n ** 3
  if (curve === 'f') return Math.floor((4 * cube) / 5)
  if (curve === 's') return Math.floor((5 * cube) / 4)
  if (curve === 'l') return Math.floor((6 * cube) / 5) - 15 * n * n + 100 * n - 140
  return cube
}

/** Os pokémon do save que são do sorteio deste jogador, por linha: o do time, ou o de maior nível. */
export function matchPicks(player: Player, save: GameSave): Record<string, SaveMon> {
  const found: Record<string, SaveMon> = {}
  for (const { line, deaths } of player.picks) {
    const { dex } = LINE.get(line)!
    const [mon] = save.mons
      .filter((m) => dex.includes(m.dex))
      .sort((a, b) => {
        const party = Number(b.inParty) - Number(a.inParty)
        const level = b.level - a.level
        // O principal é o de maior nível. Mas, depois de uma morte, o que morreu pode
        // continuar numa caixa, então vale primeiro o que está no time.
        return deaths > 0 ? party || level : level || party
      })
    if (mon) found[line] = mon
  }
  return found
}

/** O que está no save, no time ou nas caixas, sem ser de nenhuma linha do jogador. */
export function outsideOf(player: Player, save: GameSave): OutsideMon[] {
  const own = new Set(player.picks.flatMap((p) => LINE.get(p.line)!.dex))
  return save.mons.filter((m) => !own.has(m.dex)).map(({ dex, level, inParty }) => ({ dex, level, inParty }))
}

/**
 * Os que não podiam ser capturados. Valem os marcados para HM e o que um NPC pede em
 * troca de um pokémon do sorteio, enquanto a troca não foi feita.
 */
export function notAllowed(player: Player, outside: OutsideMon[]): OutsideMon[] {
  const swaps = player.picks.filter((p) => p.status === 'todo').map((p) => LINE.get(p.line)!.swap)
  const allowed = new Set([...player.hms.map((h) => h.line), ...swaps].flatMap((id) => (id ? LINE.get(id)!.dex : [])))
  return outside.filter((m) => !allowed.has(m.dex))
}

/** O nome da espécie com maiúscula só no começo, como no resto do site. */
export const SPECIES_NAMES = NAMES.map((name) => name.replace(/[A-Z']+/g, (word) => word[0] + word.slice(1).toLowerCase()))
export const speciesName = (dex: number): string => SPECIES_NAMES[dex - 1]!
