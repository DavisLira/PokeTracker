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

/** Um pokémon lido do save. Os números são os do jogo; os nomes ficam em gamedata.ts. */
export interface SaveMon {
  dex: number
  level: number
  /** Vazio quando o pokémon está com o nome da espécie. */
  nickname: string
  inParty: boolean
  moves: number[]
  // O que é null não foi informado; IVs e EVs só vêm do arquivo, porque o jogo não mostra.
  nature: number | null
  ability: number | null
  item: number
  /** HP, ataque, defesa, velocidade, ataque especial e defesa especial. */
  stats: number[] | null
  ivs: number[] | null
  evs: number[] | null
  place: number | null
  metLevel: number | null
  shiny: boolean
}

export type Pocket = 'items' | 'balls' | 'tms' | 'berries' | 'key' | 'pc'

/** O que o jogador escreve sobre um pokémon quando não tem o arquivo do save. */
export type HandMon = Omit<SaveMon, 'level' | 'nickname' | 'inParty' | 'ivs' | 'evs'>

export type OutsideMon = Omit<HallMon, 'nickname'> & { inParty: boolean }

export interface HallMon {
  dex: number
  level: number
  nickname: string
}

/** O resto do progresso que dá para ver no jogo e escrever à mão. */
export type HandProfile = Omit<SaveSnapshot, 'source' | 'at' | 'champion' | 'trainers' | 'stats' | 'bag' | 'party' | 'boxed' | 'picks' | 'outside'>

/** Os detalhes do progresso: do último arquivo enviado, ou escritos à mão. */
export interface SaveSnapshot {
  source: 'file' | 'hand'
  at: number
  trainer: string
  champion: boolean
  /** Tempo de jogo, em minutos, da primeira vitória na Elite. */
  clearedAt: number | null
  hallOfFame: HallMon[]
  money: number | null
  coins: number | null
  dexSeen: number | null
  dexCaught: number | null
  trainers: number | null
  stats: Record<'steps' | 'wildBattles' | 'trainerBattles' | 'captures' | 'evolutions' | 'pokecenter' | 'saves', number> | null
  bag: Record<Pocket, [item: number, amount: number][]>
  /** Só do arquivo; à mão, o time é o que está marcado na run. */
  party: SaveMon[]
  boxed: number | null
  /** Os do sorteio, pela linha. */
  picks: Record<string, SaveMon>
  /** Todos os que não são das linhas do jogador; null quando não veio do arquivo. */
  outside: OutsideMon[] | null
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
  save: SaveSnapshot | null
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
  kind: 'draw' | 'caught' | 'faint' | 'undo' | 'badge' | 'finish' | 'out' | 'quit' | 'outside' | 'left' | 'kicked' | 'host'
  line?: string
  value?: number
}

/** O que fica salvo no banco. */
export interface RoomState {
  /** Sobe a cada mudança salva, para o navegador ignorar respostas que chegam atrasadas. */
  rev: number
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
  | { type: 'host'; playerId: string }
  | { type: 'delete' }
  | { type: 'urnAdd'; line: string }
  | { type: 'urnRemove'; line: string }
  | { type: 'urnFill' }
  | { type: 'start' }
  | { type: 'draw'; turn: number }
  | { type: 'begin' }
  | { type: 'caught'; line: string }
  | { type: 'edit'; line: string; nickname: string; level: number; details?: HandMon }
  | { type: 'profile'; profile: HandProfile }
  | { type: 'bag'; item: number; amount: number }
  | { type: 'team'; line: string; inTeam: boolean }
  | { type: 'faint'; line: string }
  | { type: 'undoFaint'; line: string }
  | { type: 'badge'; badge: number; has: boolean }
  | { type: 'time'; minutes: number }
  | { type: 'hmAdd'; hm: number; line: string }
  | { type: 'hmRemove'; id: string }
  | { type: 'finish' }
  | { type: 'quit' }
