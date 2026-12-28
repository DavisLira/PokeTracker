import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ABILITIES, ITEMS, MOVES, NATURES, PLACES } from '../shared/gamedata.ts'
import { parseSave } from '../shared/save.ts'
import type { SaveMon } from '../shared/types.ts'
import { emptyFile, writeSave, type FakeSave } from './save-file.ts'

const base: FakeSave = { hours: 12, minutes: 34, badges: [0, 1, 5], party: [{ dex: 5, nickname: 'Brasa', experience: 4000, level: 17 }] }

const basics = ({ dex, level, nickname, inParty }: SaveMon) => ({ dex, level, nickname, inParty })

test('save: tempo, insígnias fora de ordem, time e caixas', () => {
  const save = parseSave(
    writeSave(emptyFile(), 0, 3, {
      ...base,
      box: [
        { dex: 19, nickname: 'RATTATA', experience: 1000 },
        { dex: 32, nickname: 'NIDORAN♂', experience: 0 },
        { dex: 41, nickname: 'Zu 2', experience: 26 },
        { dex: 16, nickname: 'PIDGEY', experience: 100, egg: true },
      ],
    }),
  )
  assert.equal(save.minutes, 12 * 60 + 34)
  assert.deepEqual(save.badges, [0, 1, 5])
  assert.equal(save.champion, false)
  assert.deepEqual(basics(save.mons[0]!), { dex: 5, level: 17, nickname: 'Brasa', inParty: true })
  assert.deepEqual(
    save.mons.slice(1).map(basics).sort((a, b) => a.dex - b.dex),
    [
      { dex: 19, level: 10, nickname: '', inParty: false },
      { dex: 32, level: 1, nickname: '', inParty: false },
      { dex: 41, level: 2, nickname: 'Zu 2', inParty: false },
    ],
  )
})

test('save: lê as 24 ordens dos dados do pokémon', () => {
  for (let personality = 4_294_967_260; personality < 4_294_967_284; personality++) {
    const [mon] = parseSave(writeSave(emptyFile(), 0, 1, { ...base, party: [{ dex: 143, nickname: 'Bola', experience: 9, level: 30, personality }] })).mons
    assert.equal(mon?.dex, 143, `ordem ${personality % 24}`)
  }
})

test('save: níveis pela experiência em cada curva', () => {
  const levels = [
    [16, 117_360, 50], // meio lenta
    [16, 117_359, 49],
    [35, 100_000, 50], // rápida
    [129, 156_250, 50], // lenta
    [129, 156_249, 49],
    [143, 1_250_000, 100],
    [25, 5_000_000, 100],
  ] as const
  for (const [dex, experience, level] of levels) {
    const { mons } = parseSave(writeSave(emptyFile(), 0, 1, { ...base, party: [], box: [{ dex, nickname: 'X', experience }] }))
    assert.equal(mons[0]!.level, level, `nº ${dex} com ${experience}`)
  }
})

test('save: usa o mais novo e volta para o anterior se ele estiver corrompido', () => {
  const file = writeSave(emptyFile(), 0, 8, base)
  writeSave(file, 1, 9, { ...base, hours: 20, champion: true })
  assert.equal(parseSave(file).minutes, 20 * 60 + 34)
  assert.equal(parseSave(file).champion, true)
  file[0x1000 * 16 + 5]! ^= 0xff
  assert.equal(parseSave(file).minutes, 12 * 60 + 34)
})

test('save: recusa o que não é save do FireRed', () => {
  assert.throws(() => parseSave(new Uint8Array(10)), /não é um save/)
  assert.throws(() => parseSave(emptyFile()), /não é um save/)
  assert.throws(() => parseSave(writeSave(emptyFile(), 0, 1, { ...base, gameId: 0 })), /outro jogo/)
})

test('save: golpes, natureza, habilidade, item, origem e atributos', () => {
  // Personality 3 é Adamant (mais ataque, menos ataque especial). O Gyarados tem base 95, 125, 79, 81, 60, 100.
  const gyarados = { dex: 130, nickname: 'GYARADOS', experience: 1_250_000, level: 100, personality: 3, moves: [57, 44], item: 200, evs: [6, 252, 0, 252, 0, 0], place: 91, metLevel: 15 }
  const [mon] = parseSave(writeSave(emptyFile(), 0, 1, { ...base, party: [gyarados] })).mons
  assert.deepEqual(mon!.moves.map((m) => MOVES[m]), ['Surf', 'Bite'])
  assert.equal(NATURES[mon!.nature!], 'Adamant')
  assert.equal(ABILITIES[mon!.ability!], 'Intimidate')
  assert.equal(ITEMS[mon!.item], 'Leftovers')
  assert.deepEqual([PLACES[mon!.place!], mon!.metLevel], ['Cerulean City', 15])
  // Os valores são os conhecidos para um Gyarados Adamant com estes EVs e IVs 31.
  assert.deepEqual(mon!.stats, [332, 383, 194, 261, 140, 236])
})

test('save: dinheiro, mochila, Pokédex, estatísticas e time da Elite', () => {
  const pikachu = { dex: 25, level: 50, nickname: 'Raio' }
  const save = parseSave(
    writeSave(emptyFile(), 0, 1, {
      ...base,
      money: 123_456,
      coins: 9999,
      caught: [1, 25, 151],
      trainers: [0, 10, 742],
      stats: [[1, (23 << 16) | (10 << 8) | 5], [5, 70_000], [9, 88], [10, 2]],
      items: [[0x310, 13, 7], [0x430, 4, 20], [0x464, 289, 1]],
      pcItem: [13, 1],
      hallOfFame: [[{ dex: 6, level: 60, nickname: 'CHARIZARD' }], [pikachu, { dex: 6, level: 62, nickname: 'CHARIZARD' }]],
    }),
  )
  assert.deepEqual([save.money, save.coins, save.dexCaught, save.trainers], [123_456, 9999, 3, 3])
  assert.deepEqual([save.stats!.steps, save.stats!.trainerBattles, save.clearedAt], [70_000, 88, 23 * 60 + 10])
  assert.deepEqual(save.bag, { items: [[13, 7]], key: [], balls: [[4, 20]], tms: [[289, 1]], berries: [], pc: [[13, 1]] })
  assert.deepEqual(save.hallOfFame, [pikachu, { dex: 6, level: 62, nickname: '' }])
})

test('save: aceita o cabeçalho do SharkPort (.sps)', () => {
  const file = writeSave(emptyFile(), 1, 4, base)
  const wrapped = new Uint8Array(0x62 + file.length + 4)
  wrapped.set(file, 0x62)
  assert.deepEqual(parseSave(wrapped), parseSave(file))
})
