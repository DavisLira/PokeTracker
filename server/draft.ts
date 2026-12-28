import { randomInt } from 'node:crypto'
import { LINE, STARTERS, TIERS } from '../shared/firered.ts'
import { allowedLines, urnReady, quotas } from '../shared/rules.ts'
import type { UrnEntry, Settings } from '../shared/types.ts'

export function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/**
 * Sorteia tudo de uma vez: para cada jogador, o inicial e depois as linhas da Urna,
 * na ordem em que serão reveladas. Embaralha de novo até respeitar as escolhas
 * únicas (ninguém fica com dois Eevees), o que mantém todas as divisões válidas
 * com a mesma chance. Devolve null se a Urna não permitir.
 */
export function sealDraft(urn: string[], playerIds: string[], settings: Settings): Record<string, string[]> | null {
  const n = playerIds.length
  if (!urnReady(urn, n, settings)) return null
  const perTier = settings.equalTiers ? quotas(urn, n, settings.perPlayer) : null

  for (let attempt = 0; attempt < 5000; attempt++) {
    const shuffled = shuffle(urn)
    const chosen = perTier
      ? TIERS.flatMap((t) => shuffled.filter((id) => LINE.get(id)!.tier === t).slice(0, perTier[t] * n))
      : shuffled.slice(0, (settings.perPlayer - 1) * n)
    const hands = playerIds.map((_, p) => chosen.filter((_, i) => i % n === p))
    if (!hands.every(coherent)) continue
    return Object.fromEntries(
      playerIds.map((id, p) => [id, [STARTERS[randomInt(STARTERS.length)]!.id, ...shuffle(hands[p]!)]]),
    )
  }
  return null
}

function coherent(hand: string[]): boolean {
  const groups = hand.map((id) => LINE.get(id)!.group).filter(Boolean)
  return new Set(groups).size === groups.length
}

/** Completa a Urna com linhas aleatórias até dar para sortear (ou até acabarem as opções). */
export function fillUrn(urn: UrnEntry[], players: number, settings: Settings): UrnEntry[] {
  const out = [...urn]
  const inUrn = new Set(urn.map((e) => e.line))
  let free = shuffle(allowedLines(settings).map((l) => l.id).filter((id) => !inUrn.has(id)))
  const ids = () => out.map((e) => e.line)
  while (free.length > 0 && !urnReady(ids(), players, settings)) {
    const next = (settings.equalTiers && closestTier(ids(), free, players)) || free[0]!
    out.push({ line: next, by: null })
    free = free.filter((id) => id !== next)
  }
  return out
}

/** No modo "mesma quantidade por tier", escolhe o tier que falta menos para fechar mais uma rodada. */
function closestTier(ids: string[], free: string[], players: number): string | undefined {
  const options = TIERS.map((t) => {
    const have = ids.filter((id) => LINE.get(id)!.tier === t).length
    const available = free.filter((id) => LINE.get(id)!.tier === t)
    return { missing: players - (have % players), have, available }
  }).filter((o) => o.available.length >= o.missing)
  options.sort((a, b) => a.have - b.have || a.missing - b.missing)
  return options[0]?.available[0]
}
