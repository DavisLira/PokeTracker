import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LINE, LINES, URN_LINES, TIERS } from '../shared/firered.ts'
import { DEFAULT_SETTINGS, allowedLines, maxPerPlayer, maxPlayers, urnReady, quotas } from '../shared/rules.ts'
import type { Settings } from '../shared/types.ts'
import { fillUrn, sealDraft } from '../server/draft.ts'

const settings = (s: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, name: 'Teste', ...s })
const allIds = (s: Settings) => allowedLines(s).map((l) => l.id)

function assertValid(hands: Record<string, string[]>, s: Settings) {
  const drafted = Object.values(hands).flatMap((h) => h.slice(1))
  assert.equal(new Set(drafted).size, drafted.length, 'ninguém repete linha da Urna')
  for (const hand of Object.values(hands)) {
    assert.equal(hand.length, s.perPlayer)
    assert.ok(LINE.get(hand[0]!)!.starter, 'o primeiro é o inicial')
    assert.ok(hand.slice(1).every((id) => !LINE.get(id)!.starter))
    const groups = hand.map((id) => LINE.get(id)!.group).filter(Boolean)
    assert.equal(new Set(groups).size, groups.length, 'só uma escolha única de cada')
    if (!s.allowTrade) assert.ok(hand.every((id) => !LINE.get(id)!.trade))
  }
}

test('dados: ids e nomes não se repetem', () => {
  assert.equal(new Set(LINES.map((l) => l.id)).size, LINES.length)
  assert.equal(URN_LINES.length, 66)
})

for (const allowTrade of [true, false]) {
  for (const equalTiers of [true, false]) {
    test(`4 jogadores com 15 cada (troca: ${allowTrade}, tiers iguais: ${equalTiers})`, () => {
      const s = settings({ allowTrade, equalTiers })
      const players = ['a', 'b', 'c', 'd']
      for (let i = 0; i < 30; i++) {
        const hands = sealDraft(allIds(s), players, s)
        assert.ok(hands)
        assertValid(hands, s)
        if (equalTiers) {
          const tiers = players.map((p) => TIERS.map((t) => hands[p]!.slice(1).filter((id) => LINE.get(id)!.tier === t).length).join())
          assert.equal(new Set(tiers).size, 1, 'todos recebem a mesma divisão de tiers')
        }
      }
    })
  }
}

test('com 2 jogadores, um dos três Eevees sempre sobra', () => {
  const s = settings({ perPlayer: 31, equalTiers: false })
  const hands = sealDraft(allIds(s), ['a', 'b'], s)
  assert.ok(hands)
  assertValid(hands, s)
})

test('sala pequena com tiers iguais: tudo que a Urna diz que cabe, o sorteio entrega', () => {
  for (const players of [2, 3]) {
    for (let i = 0; i < 300; i++) {
      const s = settings({ perPlayer: 2 + (i % 20) })
      const ids = Array.from({ length: players }, (_, p) => `p${p}`)
      const urn = fillUrn(['vaporeon', 'jolteon', 'flareon'].map((line) => ({ line, by: 'p0' })), players, s).map((e) => e.line)
      const hands = sealDraft(urn, ids, s)
      assert.ok(hands, `${players} jogadores, ${s.perPlayer} cada`)
      assertValid(hands, s)
    }
  }
})

test('limites de jogadores com a Urna completa', () => {
  assert.equal(maxPlayers(settings()), 4)
  assert.equal(maxPerPlayer(settings({ equalTiers: false }), 5), 14)
  assert.equal(sealDraft(allIds(settings()), ['a', 'b', 'c', 'd', 'e'], settings()), null)
})

test('completar a Urna respeita o que já foi colocado e chega ao suficiente', () => {
  for (const equalTiers of [true, false]) {
    for (const players of [2, 3, 4]) {
      const s = settings({ equalTiers })
      const start = ['zubat', 'weedle', 'abra'].map((line) => ({ line, by: 'a' }))
      const urn = fillUrn(start, players, s)
      assert.deepEqual(urn.slice(0, 3), start)
      const ids = urn.map((e) => e.line)
      assert.equal(new Set(ids).size, ids.length)
      assert.ok(urnReady(ids, players, s))
      assert.ok(sealDraft(ids, Array.from({ length: players }, (_, i) => `p${i}`), s))
    }
  }
})

test('as cotas somam a quantidade por pessoa sem o inicial', () => {
  const q = quotas(allIds(settings()), 4, 15)
  assert.equal(TIERS.reduce((sum, t) => sum + q[t], 0), 14)
})
