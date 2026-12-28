import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSave } from '../shared/save.ts'
import { emptyFile, writeSave, type FakeSave } from './save-file.ts'

const base: FakeSave = { hours: 12, minutes: 34, badges: [0, 1, 5], party: [{ dex: 5, nickname: 'Brasa', experience: 4000, level: 17 }] }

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
  assert.deepEqual(save.mons[0], { dex: 5, level: 17, nickname: 'Brasa', inParty: true })
  assert.deepEqual(
    save.mons.slice(1).sort((a, b) => a.dex - b.dex),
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
