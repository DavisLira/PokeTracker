import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../shared/rules.ts'
import { notAllowed, parseSave } from '../shared/save.ts'
import type { Action, FaintRule, HandMon, Pick, RoomState, Settings } from '../shared/types.ts'
import { applyAction, applySave, createRoom, currentTurn, join } from '../server/room.ts'
import { emptyFile, writeSave } from './save-file.ts'

const players = ['a', 'b', 'c', 'd']

function lobby(s: Partial<Settings> = {}): RoomState {
  const room = createRoom({ ...DEFAULT_SETTINGS, name: 'Teste', ...s }, 'a')
  for (const p of players) join(room, p)
  return room
}

function running(s: Partial<Settings> = {}): RoomState {
  const room = lobby(s)
  applyAction(room, 'a', { type: 'urnFill' })
  applyAction(room, 'a', { type: 'start' })
  while (room.sealed) applyAction(room, currentTurn(room).player.id, { type: 'draw', turn: room.turn })
  applyAction(room, 'a', { type: 'begin' })
  return room
}

const refuses = (room: RoomState, who: string, action: Action, pattern: RegExp) =>
  assert.throws(() => applyAction(room, who, action), pattern)
const allBadges = (room: RoomState, who: string) => {
  for (let badge = 0; badge < 8; badge++) applyAction(room, who, { type: 'badge', badge, has: true })
}
const player = (room: RoomState, id: string) => room.players.find((p) => p.id === id)!

test('sorteio: uma vez de cada, o inicial primeiro, e o dono pode sortear por quem faltou', () => {
  const room = lobby()
  refuses(room, 'b', { type: 'start' }, /dono/)
  refuses(room, 'a', { type: 'start' }, /suficientes/)
  applyAction(room, 'a', { type: 'urnFill' })
  applyAction(room, 'a', { type: 'start' })
  refuses(room, 'a', { type: 'urnAdd', line: 'zubat' }, /já começou/)
  assert.throws(() => join(room, 'e'), /já começou/)

  const guest = room.players.find((p) => p.id !== 'a' && p !== currentTurn(room).player)!
  refuses(room, guest.id, { type: 'draw', turn: 0 }, /sua vez/)
  applyAction(room, 'a', { type: 'draw', turn: 0 })
  refuses(room, 'a', { type: 'draw', turn: 0 }, /já foi sorteada/)
  assert.equal(room.players[0]!.picks[0]!.inTeam, true)

  refuses(room, 'a', { type: 'begin' }, /falta sortear/)
  while (room.sealed) applyAction(room, 'a', { type: 'draw', turn: room.turn })
  assert.ok(room.players.every((p) => p.picks.length === 15))

  // Depois do último sorteio, a sala espera o dono continuar.
  assert.deepEqual([room.status, room.startedAt], ['draft', null])
  refuses(room, 'a', { type: 'draw', turn: room.turn }, /não está aberto/)
  refuses(room, 'b', { type: 'begin' }, /dono/)
  applyAction(room, 'a', { type: 'begin' })
  assert.equal(room.status, 'running')
})

test('Urna: só quem colocou ou o dono tira, e proibir trocas limpa a Urna', () => {
  const room = lobby()
  applyAction(room, 'b', { type: 'urnAdd', line: 'zubat' })
  applyAction(room, 'b', { type: 'urnAdd', line: 'gastly' })
  refuses(room, 'c', { type: 'urnRemove', line: 'zubat' }, /quem colocou/)
  refuses(room, 'c', { type: 'urnAdd', line: 'mewtwo' }, /não vale/)
  refuses(room, 'c', { type: 'urnAdd', line: 'squirtle' }, /não vale/)
  applyAction(room, 'a', { type: 'settings', settings: { ...room.settings, allowTrade: false } })
  assert.deepEqual(room.urn.map((e) => e.line), ['zubat'])
  applyAction(room, 'a', { type: 'leave' })
  assert.equal(room.hostId, 'b')
})

test('sair e expulsar: em qualquer vez do sorteio, os outros terminam com tudo que era deles', () => {
  for (let turn = 0; turn <= 16; turn++) {
    for (const id of players) {
      const room = lobby({ perPlayer: 4 })
      applyAction(room, 'a', { type: 'urnFill' })
      applyAction(room, 'a', { type: 'start' })
      const sealed = structuredClone(room.sealed!)
      while (room.turn < turn) applyAction(room, 'a', { type: 'draw', turn: room.turn })
      const next = room.sealed && currentTurn(room).player.id
      applyAction(room, 'a', id === 'a' ? { type: 'leave' } : { type: 'kick', playerId: id })
      if (next && next !== id && room.sealed) assert.equal(currentTurn(room).player.id, next)
      const host = room.hostId
      while (room.sealed) applyAction(room, host, { type: 'draw', turn: room.turn })
      applyAction(room, host, { type: 'begin' })
      assert.equal(room.players.length, 3)
      for (const p of room.players) assert.deepEqual(p.picks.map((k) => k.line), sealed[p.id])
    }
  }
})

test('sala: dono expulsa, passa e exclui; a vitória de quem sai continua valendo', () => {
  const room = running()
  refuses(room, 'b', { type: 'kick', playerId: 'c' }, /dono/)
  refuses(room, 'b', { type: 'delete' }, /dono/)
  refuses(room, 'b', { type: 'host', playerId: 'b' }, /dono/)
  refuses(room, 'a', { type: 'kick', playerId: 'a' }, /Sair da sala/)
  refuses(room, 'a', { type: 'kick', playerId: 'x' }, /não está mais/)

  allBadges(room, 'b')
  applyAction(room, 'b', { type: 'finish' })
  applyAction(room, 'b', { type: 'leave' })
  assert.deepEqual([room.winnerId, room.log[0]!.kind, room.status], ['b', 'left', 'running'])

  applyAction(room, 'a', { type: 'host', playerId: 'c' })
  refuses(room, 'a', { type: 'kick', playerId: 'd' }, /dono/)
  allBadges(room, 'c')
  applyAction(room, 'c', { type: 'finish' })
  applyAction(room, 'c', { type: 'kick', playerId: 'a' })
  refuses(room, 'a', { type: 'time', minutes: 1 }, /não está nesta sala/)
  assert.equal(room.winnerId, 'b')
  applyAction(room, 'c', { type: 'kick', playerId: 'd' })
  assert.equal(room.status, 'finished', 'só sobrou quem já terminou')
  applyAction(room, 'c', { type: 'delete' })
  assert.equal(room.players.length, 0)
})

test('time: até 6, inicial fixo, só capturados', () => {
  const room = running()
  const me = player(room, 'a')
  const [starter, ...rest] = me.picks.map((p) => p.line)
  refuses(room, 'a', { type: 'team', line: starter!, inTeam: false }, /fixo/)
  refuses(room, 'a', { type: 'team', line: rest[0]!, inTeam: true }, /Capture/)
  for (const line of rest.slice(0, 6)) applyAction(room, 'a', { type: 'caught', line })
  for (const line of rest.slice(0, 5)) applyAction(room, 'a', { type: 'team', line, inTeam: true })
  refuses(room, 'a', { type: 'team', line: rest[5]!, inTeam: true }, /já tem 6/)
  refuses(room, 'b', { type: 'caught', line: rest[0]! }, /não é seu/)
})

function faintOf(rule: FaintRule, line: string) {
  const room = running({ faint: rule })
  const me = player(room, 'a')
  me.picks[1]!.line = line
  applyAction(room, 'a', { type: 'caught', line })
  applyAction(room, 'a', { type: 'faint', line })
  return { room, me, pick: me.picks[1]! }
}

test('morte: cada regra da sala', () => {
  assert.equal(faintOf('none', 'pidgey').pick.status, 'ok')
  assert.equal(faintOf('refind', 'pidgey').pick.status, 'lost')
  assert.equal(faintOf('refind', 'lapras').pick.status, 'dead', 'só existe um Lapras')
  const { room, pick } = faintOf('out', 'pidgey')
  assert.equal(pick.status, 'dead')
  applyAction(room, 'a', { type: 'undoFaint', line: 'pidgey' })
  assert.deepEqual([pick.status, pick.deaths], ['ok', 0])
})

test('morte: com "procurar de novo" o inicial continua no time', () => {
  const room = running({ faint: 'refind' })
  const starter = player(room, 'a').picks[0]!
  applyAction(room, 'a', { type: 'faint', line: starter.line })
  assert.deepEqual([starter.status, starter.inTeam, starter.deaths], ['ok', true, 1])
})

test('morte: perder todos tira o jogador do desafio, e desfazer traz de volta', () => {
  const room = running({ faint: 'out', perPlayer: 3 })
  const me = player(room, 'a')
  for (const pick of me.picks) {
    applyAction(room, 'a', { type: 'caught', line: pick.line })
    applyAction(room, 'a', { type: 'faint', line: pick.line })
  }
  assert.equal(me.outReason, 'team')
  refuses(room, 'a', { type: 'badge', badge: 0, has: true }, /fora/)
  applyAction(room, 'a', { type: 'undoFaint', line: me.picks[0]!.line })
  assert.equal(me.outAt, null)
})

test('HM: não entra na conta, pode repetir entre jogadores e precisa aprender o golpe', () => {
  const room = running()
  for (const who of ['a', 'b']) applyAction(room, who, { type: 'hmAdd', hm: 1, line: 'oddish' })
  assert.equal(player(room, 'b').hms.length, 1)
  assert.equal(player(room, 'b').picks.length, 15)
  refuses(room, 'a', { type: 'hmAdd', hm: 3, line: 'oddish' }, /não aprende/)
})

test('insígnias: cada uma muda sozinha, em qualquer ordem', () => {
  const room = running()
  for (const badge of [3, 0, 3]) applyAction(room, 'a', { type: 'badge', badge, has: true })
  assert.deepEqual(player(room, 'a').badges, [0, 3])
  applyAction(room, 'a', { type: 'time', minutes: 90 })
  applyAction(room, 'a', { type: 'badge', badge: 0, has: false })
  assert.deepEqual([player(room, 'a').badges, player(room, 'a').minutes], [[3], 90])
  refuses(room, 'a', { type: 'badge', badge: 8, has: true }, /inválidas/)
  refuses(room, 'a', { type: 'time', minutes: -1 }, /inválido/)
})

test('quem termina primeiro ganha, e a sala fecha quando todos acabam', () => {
  const room = running()
  refuses(room, 'b', { type: 'finish' }, /8 insígnias/)
  for (const who of ['b', 'a']) {
    allBadges(room, who)
    applyAction(room, who, { type: 'finish' })
  }
  assert.equal(room.winnerId, 'b')
  applyAction(room, 'c', { type: 'quit' })
  assert.equal(room.status, 'running')
  applyAction(room, 'd', { type: 'quit' })
  assert.equal(room.status, 'finished')
})

test('morte: com "o jogador é eliminado", a primeira tira do desafio, e desfazer reabre até a sala encerrada', () => {
  const room = running({ faint: 'eliminate' })
  const starters = Object.fromEntries(players.map((p) => [p, player(room, p).picks[0]!.line]))
  for (const p of players) applyAction(room, p, { type: 'faint', line: starters[p]! })
  assert.equal(player(room, 'a').outReason, 'faint')
  assert.equal(room.status, 'finished')
  applyAction(room, 'd', { type: 'undoFaint', line: starters.d! })
  assert.deepEqual([player(room, 'd').outAt, room.status], [null, 'running'])
})

test('save: registra insígnias, tempo, capturas e time, sem ressuscitar ninguém', () => {
  const room = running({ faint: 'refind' })
  const me = player(room, 'a')
  const [starter, first, second, third] = me.picks as [Pick, Pick, Pick, Pick]
  first.line = 'pidgey'
  second.line = 'spearow'
  third.line = 'rattata'
  applyAction(room, 'a', { type: 'caught', line: 'pidgey' })
  applyAction(room, 'a', { type: 'faint', line: 'pidgey' })
  const mon = { experience: 8000, level: 20 }
  const file = writeSave(emptyFile(), 0, 1, {
    hours: 10,
    minutes: 0,
    badges: [5, 0],
    party: [{ ...mon, dex: 17, nickname: 'PIDGEOTTO' }, { ...mon, dex: 22, nickname: 'Bico' }],
    box: [{ ...mon, dex: 19, nickname: 'RATTATA' }],
  })
  applySave(room, 'a', parseSave(file), 1000)
  assert.deepEqual([me.badges, me.minutes, me.save?.at], [[0, 5], 600, 1000])
  assert.deepEqual([first.status, first.inTeam], ['lost', false])
  assert.deepEqual([second.status, second.inTeam, second.nickname, second.level], ['ok', true, 'Bico', 20])
  assert.deepEqual([third.status, third.inTeam], ['ok', false])
  assert.equal(starter.inTeam, true, 'o inicial é fixo, mesmo guardado na caixa')
  assert.equal(me.save?.picks.spearow?.dex, 22)

  applyAction(room, 'a', { type: 'quit' })
  assert.throws(() => applySave(room, 'a', parseSave(file)), /fora/)
})

test('save: conta o mais forte da linha e avisa do que não podia capturar', () => {
  const room = running({ faint: 'refind' })
  const me = player(room, 'a')
  const lines = ['charmander', 'pidgey', 'jynx']
  me.picks = me.picks.slice(0, 3).map((p, i) => ({ ...p, line: lines[i]! }))
  const mon = (dex: number, level: number) => ({ dex, level, nickname: '', experience: level ** 3 })
  const send = (party: ReturnType<typeof mon>[], box: ReturnType<typeof mon>[]) =>
    applySave(room, 'a', parseSave(writeSave(emptyFile(), 0, 1, { hours: 1, minutes: 0, badges: [], party, box })))
  const wrong = () => notAllowed(me, me.save!.outside!).map((m) => m.dex)

  // Poliwhirl vale enquanto falta trocar pelo Jynx; Rattata e Geodude não são dele.
  send([mon(4, 5), mon(16, 3), mon(19, 4)], [mon(6, 60), mon(61, 25), mon(74, 9)])
  assert.deepEqual([me.save!.picks.charmander!.dex, me.picks[0]!.inTeam, me.picks[1]!.level], [6, true, 3])
  assert.deepEqual(wrong(), [19, 74])
  assert.deepEqual([room.log[0]!.kind, room.log[0]!.value], ['outside', 2])
  applyAction(room, 'a', { type: 'hmAdd', hm: 4, line: 'geodude' })
  assert.deepEqual(wrong(), [19])

  // O mesmo aviso não se repete no histórico, e a troca feita deixa de valer.
  const logged = room.log.filter((e) => e.kind === 'outside').length
  send([mon(4, 5), mon(19, 4)], [])
  assert.equal(room.log.filter((e) => e.kind === 'outside').length, logged)
  send([mon(4, 5), mon(124, 20)], [mon(61, 25)])
  assert.deepEqual(wrong(), [61])

  // Depois de uma morte, o antigo segue na caixa e vale o novo, do time.
  applyAction(room, 'a', { type: 'faint', line: 'pidgey' })
  applyAction(room, 'a', { type: 'caught', line: 'pidgey' })
  send([mon(4, 5), mon(16, 8)], [mon(18, 40)])
  assert.equal(me.picks[1]!.level, 8)
})

test('à mão: detalhes do pokémon, progresso e mochila, até depois de terminar', () => {
  const room = running()
  const me = player(room, 'a')
  me.picks[1]!.line = 'magikarp'
  const gyarados = { dex: 130, moves: [57, 44], nature: 3, ability: 22, item: 200, stats: [332, 383, 194, 261, 140, 236], place: 91, metLevel: 15, shiny: false }
  const edit = (details: HandMon): Action => ({ type: 'edit', line: 'magikarp', nickname: 'Rex', level: 50, details })
  applyAction(room, 'a', edit(gyarados))
  assert.deepEqual([me.save?.source, me.save?.picks.magikarp?.dex, me.picks[1]!.level], ['hand', 130, 50])
  refuses(room, 'a', edit({ ...gyarados, dex: 6 }), /evolução/)
  refuses(room, 'a', edit({ ...gyarados, moves: [9999] }), /Golpe/)
  refuses(room, 'a', edit({ ...gyarados, ability: 66 }), /habilidade/)
  refuses(room, 'a', edit({ ...gyarados, stats: [1, 2] }), /6 atributos/)

  applyAction(room, 'a', { type: 'bag', item: 13, amount: 5 })
  applyAction(room, 'a', { type: 'bag', item: 4, amount: 9 })
  applyAction(room, 'a', { type: 'bag', item: 13, amount: 0 })
  assert.deepEqual([me.save?.bag.items, me.save?.bag.balls], [[], [[4, 9]]])

  allBadges(room, 'a')
  applyAction(room, 'a', { type: 'time', minutes: 1500 })
  applyAction(room, 'a', { type: 'finish' })
  const profile = { trainer: 'DAVI', money: 5000, coins: null, dexSeen: 80, dexCaught: 30, clearedAt: 1500, hallOfFame: [{ dex: 130, level: 50, nickname: 'Rex' }] }
  applyAction(room, 'a', { type: 'profile', profile })
  assert.deepEqual([me.save?.money, me.save?.clearedAt, me.save?.hallOfFame.length, me.save?.bag.balls.length], [5000, 1500, 1, 1])
  refuses(room, 'a', { type: 'profile', profile: { ...profile, hallOfFame: [{ dex: 999, level: 5, nickname: '' }] } }, /time da vitória/)

  // O arquivo do save substitui o que estava à mão, e a partir daí vale só ele.
  applySave(room, 'a', parseSave(writeSave(emptyFile(), 0, 1, { hours: 26, minutes: 0, badges: [0], party: [], money: 9 })))
  assert.deepEqual([me.save?.source, me.save?.money], ['file', 9])
  refuses(room, 'a', { type: 'profile', profile }, /envie o save/)
})
