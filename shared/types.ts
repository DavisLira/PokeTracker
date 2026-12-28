export type FaintRule = 'eliminate' | 'out' | 'refind' | 'none'

export interface Settings {
  name: string
  /** Pokémon por pessoa, contando o inicial. */
  perPlayer: number
  allowTrade: boolean
  equalTiers: boolean
  levelCap: boolean
  faint: FaintRule
}

export type RoomStatus = 'lobby' | 'draft' | 'running' | 'finished'
/** todo: a procurar; ok: capturado; lost: perdido, precisa achar outro; dead: fora do desafio. */
export type PickStatus = 'todo' | 'ok' | 'lost' | 'dead'

export interface Pick {
  line: string
  status: PickStatus
  inTeam: boolean
  nickname: string
  level: number
  deaths: number
}

/** Um pokémon do sorteio encontrado no save do jogo. */
export interface ImportedMon {
  line: string
  level: number
  nickname: string
  inTeam: boolean
}

export interface HmHelper {
  id: string
  hm: number
  line: string
}

export interface Player {
  id: string
  picks: Pick[]
  hms: HmHelper[]
  /** Índices das insígnias conquistadas, em ordem crescente. */
  badges: number[]
  minutes: number
  finishedAt: number | null
  outAt: number | null
  outReason: 'team' | 'faint' | 'quit' | null
}

export interface UrnEntry {
  line: string
  /** null: completado ao acaso. */
  by: string | null
}

export interface LogEntry {
  at: number
  by: string
  kind: 'draw' | 'caught' | 'faint' | 'undo' | 'badge' | 'finish' | 'out' | 'quit'
  line?: string
  value?: number
}

/** O que fica salvo no banco. */
export interface RoomState {
  settings: Settings
  status: RoomStatus
  hostId: string
  players: Player[]
  urn: UrnEntry[]
  /** Resultado do sorteio, na ordem das rodadas. Nunca sai do servidor. */
  sealed: Record<string, string[]> | null
  turn: number
  startedAt: number | null
  winnerId: string | null
  log: LogEntry[]
}

/** O que o navegador recebe. */
export interface RoomView extends Omit<RoomState, 'sealed'> {
  code: string
  me: string
  names: Record<string, string>
}

export interface RoomPreview {
  code: string
  preview: true
  name: string
  status: RoomStatus
  players: string[]
}

export interface RoomSummary {
  code: string
  name: string
  status: RoomStatus
  players: string[]
  winner: string | null
}

export type Action =
  | { type: 'settings'; settings: Settings }
  | { type: 'leave' }
  | { type: 'kick'; playerId: string }
  | { type: 'urnAdd'; line: string }
  | { type: 'urnRemove'; line: string }
  | { type: 'urnFill' }
  | { type: 'start' }
  | { type: 'draw'; turn: number }
  | { type: 'caught'; line: string }
  | { type: 'edit'; line: string; nickname: string; level: number }
  | { type: 'team'; line: string; inTeam: boolean }
  | { type: 'faint'; line: string }
  | { type: 'undoFaint'; line: string }
  | { type: 'progress'; badges: number[]; minutes: number }
  | { type: 'import'; badges: number[]; minutes: number; mons: ImportedMon[] }
  | { type: 'hmAdd'; hm: number; line: string }
  | { type: 'hmRemove'; id: string }
  | { type: 'finish' }
  | { type: 'quit' }
