// Monta um arquivo de save do FireRed para os testes, como o jogo faz em src/save.c.

export interface FakeMon {
  dex: number
  nickname: string
  experience: number
  level?: number
  personality?: number
  egg?: boolean
  moves?: number[]
  item?: number
  evs?: number[]
  /** O segundo bit de habilidade. */
  secondAbility?: boolean
  place?: number
  metLevel?: number
}

export interface FakeSave {
  hours: number
  minutes: number
  badges: number[]
  champion?: boolean
  party: FakeMon[]
  box?: FakeMon[]
  gameId?: number
  key?: number
  money?: number
  coins?: number
  /** [posição, valor] em gameStats. */
  stats?: [number, number][]
  /** Endereço da vaga na mochila, item e quantidade. */
  items?: [at: number, item: number, amount: number][]
  pcItem?: [item: number, amount: number]
  trainers?: number[]
  caught?: number[]
  hallOfFame?: { dex: number; level: number; nickname: string }[][]
}

// Ordem dos blocos (0 espécie, 1 golpes, 2 EVs, 3 resto) para cada personality % 24, de src/pokemon.c:
// a linha diz em que posição fica cada bloco.
const ORDERS = '0123 0132 0213 0312 0231 0321 1023 1032 2013 3012 2031 3021 1203 1302 2103 3102 2301 3201 1230 1320 2130 3120 2310 3210'.split(' ')
const SIZES = [0xf24, 0xf80, 0xf80, 0xf80, 0xee8, 0xf80, 0xf80, 0xf80, 0xf80, 0xf80, 0xf80, 0xf80, 0xf80, 0x7d0]

function encode(text: string): number[] {
  const codes = [...text].map((c) => {
    if (c >= 'A' && c <= 'Z') return 0xbb + c.charCodeAt(0) - 65
    if (c >= 'a' && c <= 'z') return 0xd5 + c.charCodeAt(0) - 97
    if (c >= '0' && c <= '9') return 0xa1 + Number(c)
    return { ' ': 0x00, '♂': 0xb5, '♀': 0xb6, '.': 0xad }[c]!
  })
  return [...codes, ...Array<number>(10).fill(0xff)].slice(0, 10)
}

function boxMon(mon: FakeMon): Uint8Array {
  const out = new DataView(new ArrayBuffer(80))
  const personality = mon.personality ?? 0x9abcdef1
  const otId = 0x1234abcd
  out.setUint32(0, personality, true)
  out.setUint32(4, otId, true)
  encode(mon.nickname).forEach((code, i) => out.setUint8(8 + i, code))

  const order = ORDERS[personality % 24]!
  const data = new DataView(new ArrayBuffer(48))
  data.setUint16(Number(order[0]) * 12, mon.dex, true)
  data.setUint32(Number(order[0]) * 12 + 4, mon.experience, true)
  data.setUint16(Number(order[0]) * 12 + 2, mon.item ?? 0, true)
  ;(mon.moves ?? [33]).forEach((move, i) => data.setUint16(Number(order[1]) * 12 + i * 2, move, true))
  ;(mon.evs ?? []).forEach((ev, i) => data.setUint8(Number(order[2]) * 12 + i, ev))
  data.setUint8(Number(order[3]) * 12 + 1, mon.place ?? 88)
  data.setUint16(Number(order[3]) * 12 + 2, (mon.metLevel ?? 5) | (4 << 7), true)
  // IVs todos em 31.
  data.setUint32(Number(order[3]) * 12 + 4, (0x3fffffff | (mon.egg ? 0x40000000 : 0) | (mon.secondAbility ? 0x80000000 : 0)) >>> 0, true)
  let sum = 0
  for (let i = 0; i < 48; i += 2) sum += data.getUint16(i, true)
  out.setUint16(28, sum & 0xffff, true)
  for (let i = 0; i < 48; i += 4) out.setUint32(32 + i, (data.getUint32(i, true) ^ personality ^ otId) >>> 0, true)
  return new Uint8Array(out.buffer)
}

/** Grava o save em um dos dois espaços do arquivo, com os setores girados. */
export function writeSave(file: Uint8Array, slot: 0 | 1, counter: number, save: FakeSave): Uint8Array {
  const profile = new Uint8Array(0xf80)
  const world = new Uint8Array(4 * 0xf80)
  const boxes = new Uint8Array(9 * 0xf80)
  const view = new DataView(profile.buffer)
  view.setUint16(0x0e, save.hours, true)
  view.setUint8(0x10, save.minutes)
  view.setUint32(0xac, save.gameId ?? 1, true)

  const key = save.key ?? 0x5a3c91e7
  view.setUint32(0xf20, key, true)
  for (const dex of save.caught ?? []) profile[0x28 + ((dex - 1) >> 3)]! |= 1 << ((dex - 1) & 7)

  const worldView = new DataView(world.buffer)
  worldView.setUint32(0x290, ((save.money ?? 0) ^ key) >>> 0, true)
  worldView.setUint16(0x294, (save.coins ?? 0) ^ (key & 0xffff), true)
  const stats = new Map(save.stats)
  for (let i = 0; i < 64; i++) worldView.setUint32(0x1200 + i * 4, ((stats.get(i) ?? 0) ^ key) >>> 0, true)
  for (const [at, item, amount] of save.items ?? []) {
    worldView.setUint16(at, item, true)
    worldView.setUint16(at + 2, amount ^ (key & 0xffff), true)
  }
  if (save.pcItem) save.pcItem.forEach((n, i) => worldView.setUint16(0x298 + i * 2, n, true))
  world[0x34] = save.party.length
  save.party.forEach((mon, i) => {
    world.set(boxMon(mon), 0x38 + i * 100)
    world[0x38 + i * 100 + 0x54] = mon.level ?? 5
  })
  const setFlag = (id: number) => (world[0xee0 + (id >> 3)]! |= 1 << (id & 7))
  save.badges.forEach((b) => setFlag(0x820 + b))
  if (save.champion) setFlag(0x82c)
  save.trainers?.forEach((t) => setFlag(0x500 + t))
  // Do fim para o começo, para passar também pela divisa entre setores.
  save.box?.forEach((mon, i) => boxes.set(boxMon(mon), 4 + (419 - i * 7) * 80))

  const all = [profile, ...split(world), ...split(boxes)]
  all.forEach((data, id) => {
    const at = (slot * 14 + ((id + counter) % 14)) * 0x1000
    file.set(data, at)
    const sector = new DataView(file.buffer, file.byteOffset + at, 0x1000)
    let sum = 0
    for (let i = 0; i < SIZES[id]!; i += 4) sum = (sum + sector.getUint32(i, true)) >>> 0
    sector.setUint16(0xff4, id, true)
    sector.setUint16(0xff6, ((sum >>> 16) + sum) & 0xffff, true)
    sector.setUint32(0xff8, 0x08012025, true)
    sector.setUint32(0xffc, counter, true)
  })
  if (save.hallOfFame) writeHall(file, save.hallOfFame)
  return file
}

function writeHall(file: Uint8Array, teams: NonNullable<FakeSave['hallOfFame']>): void {
  const data = new Uint8Array(2 * 0xf80)
  const view = new DataView(data.buffer)
  teams.forEach((team, t) =>
    team.forEach((mon, i) => {
      const at = (t * 6 + i) * 20
      view.setUint16(at + 8, mon.dex | (mon.level << 9), true)
      data.set(encode(mon.nickname), at + 10)
    }),
  )
  split(data).forEach((half, i) => {
    file.set(half, (28 + i) * 0x1000)
    new DataView(file.buffer, file.byteOffset).setUint32((28 + i) * 0x1000 + 0xff8, 0x08012025, true)
  })
}

function split(bytes: Uint8Array): Uint8Array[] {
  return Array.from({ length: bytes.length / 0xf80 }, (_, i) => bytes.subarray(i * 0xf80, (i + 1) * 0xf80))
}

export const emptyFile = () => new Uint8Array(0x20000).fill(0xff)
