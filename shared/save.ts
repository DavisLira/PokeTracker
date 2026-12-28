// Lê o arquivo de save (.sav ou .srm) do FireRed. Roda no navegador: o arquivo não sai
// do aparelho, só o progresso encontrado vai para o servidor.
//
// O formato segue include/save.h, include/global.h e include/pokemon.h de
// github.com/pret/pokefirered. O jogo guarda dois saves alternados de 14 setores,
// fora de ordem, cada um com o próprio checksum.
import { BADGES, LINE } from './firered.ts'
import type { ImportedMon, Player } from './types.ts'

const SECTOR_SIZE = 0x1000
const SECTOR_DATA = 0xf80
const SECTORS_PER_SLOT = 14
const SIGNATURE = 0x08012025
// Bytes que contam no checksum de cada setor, pelo id: SaveBlock2, SaveBlock1 e as caixas.
const CHUNK_SIZES = [0xf24, 0xf80, 0xf80, 0xf80, 0xee8, ...Array<number>(8).fill(0xf80), 0x7d0]

const PLAY_HOURS = 0x0e
const PLAY_MINUTES = 0x10
const GAME_ID = 0xac
const PARTY_COUNT = 0x34
const PARTY = 0x38
const FLAGS = 0xee0
const FLAG_BADGE_1 = 0x820
const FLAG_GAME_CLEAR = 0x82c
const BOXES = 4
const BOX_SLOTS = 14 * 30
const BOX_MON_SIZE = 80
const PARTY_MON_SIZE = 100
const PARTY_LEVEL = 0x54

// Onde ficam os blocos 0 (espécie e experiência) e 3 (se é ovo) em cada ordem possível.
const GROWTH_AT = [0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 2, 3, 1, 1, 2, 3, 2, 3, 1, 1, 2, 3, 2, 3]
const MISC_AT = [3, 2, 3, 2, 1, 1, 3, 2, 3, 2, 1, 1, 3, 2, 3, 2, 1, 1, 0, 0, 0, 0, 0, 0]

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

export interface SaveMon {
  dex: number
  level: number
  /** Vazio quando o pokémon está com o nome da espécie. */
  nickname: string
  inParty: boolean
}

export interface GameSave {
  minutes: number
  /** Índices das insígnias em BADGES. */
  badges: number[]
  /** Já venceu a Elite e o Campeão. */
  champion: boolean
  mons: SaveMon[]
}

export function parseSave(file: Uint8Array): GameSave {
  const slots = [0, 1].map((n) => readSlot(file, n)).filter((s) => s !== null)
  const slot = slots.sort((a, b) => b.counter - a.counter)[0]
  if (!slot) {
    throw new Error('Este arquivo não é um save do FireRed, ou está corrompido. Envie o .sav ou .srm do jogo, e não um save state do emulador.')
  }
  const profile = slot.chunks[0]!
  // Ruby e Sapphire gravam 0 aqui, e Emerald, a chave que embaralha os itens.
  if (profile.getUint32(GAME_ID, true) !== 1) throw new Error('Este save é de outro jogo de Pokémon. O desafio é no FireRed.')

  const world = joinChunks(slot.chunks.slice(1, 5))
  const boxes = joinChunks(slot.chunks.slice(5))
  const flag = (id: number) => ((world.getUint8(FLAGS + (id >> 3)) >> (id & 7)) & 1) === 1

  const mons: SaveMon[] = []
  const partyCount = Math.min(world.getUint8(PARTY_COUNT), 6)
  for (let i = 0; i < partyCount; i++) {
    const at = PARTY + i * PARTY_MON_SIZE
    const mon = readMon(world, at)
    if (mon) mons.push({ ...mon, level: world.getUint8(at + PARTY_LEVEL), inParty: true })
  }
  for (let i = 0; i < BOX_SLOTS; i++) {
    const mon = readMon(boxes, BOXES + i * BOX_MON_SIZE)
    if (mon) mons.push({ ...mon, inParty: false })
  }

  return {
    minutes: profile.getUint16(PLAY_HOURS, true) * 60 + profile.getUint8(PLAY_MINUTES),
    badges: BADGES.map((_, i) => i).filter((i) => flag(FLAG_BADGE_1 + i)),
    champion: flag(FLAG_GAME_CLEAR),
    mons,
  }
}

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
function readMon(view: DataView, at: number): Omit<SaveMon, 'inParty'> | null {
  const personality = view.getUint32(at, true)
  const key = (personality ^ view.getUint32(at + 4, true)) >>> 0
  const data = new DataView(new ArrayBuffer(48))
  let sum = 0
  for (let i = 0; i < 48; i += 4) {
    const word = (view.getUint32(at + 32 + i, true) ^ key) >>> 0
    data.setUint32(i, word, true)
    sum += (word & 0xffff) + (word >>> 16)
  }
  if ((sum & 0xffff) !== view.getUint16(at + 28, true)) return null

  const order = personality % 24
  const growth = GROWTH_AT[order]! * 12
  const isEgg = (data.getUint32(MISC_AT[order]! * 12 + 4, true) >>> 30) & 1
  const dex = data.getUint16(growth, true)
  if (dex < 1 || dex > NAMES.length || isEgg) return null

  let nickname = ''
  for (let i = 0; i < 10; i++) {
    const code = view.getUint8(at + 8 + i)
    if (code === 0xff) break
    nickname += CHARS.get(code) ?? ''
  }
  nickname = nickname.trim()
  return { dex, level: levelAt(CURVES[dex - 1]!, data.getUint32(growth + 4, true)), nickname: nickname === NAMES[dex - 1] ? '' : nickname }
}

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

/** Os pokémon do save que são do sorteio deste jogador, um por linha: o do time, ou o de maior nível. */
export function matchPicks(player: Player, save: GameSave): ImportedMon[] {
  return player.picks.flatMap((pick) => {
    const { dex } = LINE.get(pick.line)!
    const [mon] = save.mons
      .filter((m) => dex.includes(m.dex))
      .sort((a, b) => Number(b.inParty) - Number(a.inParty) || b.level - a.level)
    return mon ? [{ line: pick.line, level: mon.level, nickname: mon.nickname, inTeam: mon.inParty }] : []
  })
}
