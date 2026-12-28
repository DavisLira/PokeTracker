import { LINE, URN_LINES, TIERS, type Line, type Tier } from './firered.ts'
import type { Settings } from './types.ts'

export const TEAM_SIZE = 6
export const MAX_PLAYERS = 30
export const DEFAULT_SETTINGS: Settings = {
  name: '',
  perPlayer: 15,
  allowTrade: true,
  equalTiers: true,
  levelCap: true,
  faint: 'refind',
}

export type Quotas = Record<Tier, number>

export function allowedLines(settings: Settings): Line[] {
  return URN_LINES.filter((l) => settings.allowTrade || !l.trade)
}

/**
 * Quantos de cada tier dá para usar. Um grupo de escolha única com mais opções que
 * jogadores sempre deixa sobras (3 Eevees para 2 pessoas), e elas não contam. A sobra
 * sai do tier em que faz menos falta para fechar uma rodada.
 */
function usableCounts(ids: string[], players: number): Quotas {
  const counts: Quotas = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  const groups = new Map<string, Tier[]>()
  for (const id of ids) {
    const { tier, group } = LINE.get(id)!
    counts[tier]++
    if (group) groups.set(group, [...(groups.get(group) ?? []), tier])
  }
  for (const tiers of groups.values()) {
    while (tiers.length > players) {
      tiers.sort((a, b) => (counts[a] % players) - (counts[b] % players))
      counts[tiers.pop()!]--
    }
  }
  return counts
}

/** Quantos pokémon da Urna (fora o inicial) dá para entregar a cada jogador. */
export function capacity(ids: string[], players: number, equalTiers: boolean): number {
  if (players < 1) return 0
  const counts = usableCounts(ids, players)
  return equalTiers
    ? TIERS.reduce((sum, t) => sum + Math.floor(counts[t] / players), 0)
    : Math.floor(TIERS.reduce((sum, t) => sum + counts[t], 0) / players)
}

/**
 * Quantos de cada tier cada jogador recebe. Parte do máximo que a Urna permite e
 * corta sempre do tier mais cheio; no empate, corta das estrelas mais baixas.
 */
export function quotas(ids: string[], players: number, perPlayer: number): Quotas {
  const counts = usableCounts(ids, players)
  const q = { ...counts }
  for (const t of TIERS) q[t] = Math.floor(counts[t] / players)
  let total = TIERS.reduce((sum, t) => sum + q[t], 0)
  while (total > perPlayer - 1) {
    const max = Math.max(...TIERS.map((t) => q[t]))
    const cut = [...TIERS].reverse().find((t) => q[t] === max)!
    q[cut]--
    total--
  }
  return q
}

export function urnReady(ids: string[], players: number, settings: Settings): boolean {
  return players >= 2 && capacity(ids, players, settings.equalTiers) >= settings.perPlayer - 1
}

/** Maior número de jogadores que estas regras comportam usando todas as linhas do jogo. */
export function maxPlayers(settings: Settings): number {
  const ids = allowedLines(settings).map((l) => l.id)
  let n = 0
  while (n < MAX_PLAYERS && capacity(ids, n + 1, settings.equalTiers) >= settings.perPlayer - 1) n++
  return n
}

/** Maior "pokémon por pessoa" possível para este número de jogadores. */
export function maxPerPlayer(settings: Settings, players: number): number {
  return 1 + capacity(allowedLines(settings).map((l) => l.id), players, settings.equalTiers)
}
