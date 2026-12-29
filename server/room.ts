import { randomUUID } from 'node:crypto'
import { BADGES, HMS, LINE, lineHms } from '../shared/firered.ts'
import { MAX_PLAYERS, TEAM_SIZE, allowedLines, urnReady } from '../shared/rules.ts'
import { matchPicks, notAllowed, outsideOf, type GameSave } from '../shared/save.ts'
import type { Action, LogEntry, Pick, Player, RoomState, Settings } from '../shared/types.ts'
import { fillUrn, sealDraft, shuffle } from './draft.ts'
import { UserError } from './errors.ts'
import { setItem, setMon, setProfile } from './hand.ts'

const LOG_LIMIT = 300

export function parseSettings(input: unknown): Settings {
  const s = (input ?? {}) as Record<string, unknown>
  const name = typeof s.name === 'string' ? s.name.trim() : ''
  if (name.length < 1 || name.length > 40) throw new UserError('Dê um nome de até 40 letras para a sala.')
  if (!isInt(s.perPlayer, 2, 40)) throw new UserError('A quantidade por pessoa vai de 2 a 40.')
  if (s.faint !== 'eliminate' && s.faint !== 'out' && s.faint !== 'refind' && s.faint !== 'none') throw new UserError('Escolha o que acontece quando um pokémon morre.')
  return {
    name,
    perPlayer: s.perPlayer,
    allowTrade: s.allowTrade === true,
    equalTiers: s.equalTiers === true,
    levelCap: s.levelCap === true,
    faint: s.faint,
  }
}

function isInt(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max
}

function newPlayer(id: string): Player {
  return { id, picks: [], hms: [], badges: [], minutes: 0, save: null, finishedAt: null, outAt: null, outReason: null }
}

export function createRoom(settings: Settings, hostId: string): RoomState {
  return {
    rev: 0,
    settings,
    status: 'lobby',
    hostId,
    players: [newPlayer(hostId)],
    urn: [],
    sealed: null,
    turn: 0,
    startedAt: null,
    winnerId: null,
    log: [],
  }
}

export function join(room: RoomState, userId: string): void {
  if (room.players.some((p) => p.id === userId)) return
  if (room.status !== 'lobby') throw new UserError('O sorteio desta sala já começou.', 409)
  if (room.players.length >= MAX_PLAYERS) throw new UserError('A sala está cheia.', 409)
  room.players.push(newPlayer(userId))
}

/** De quem é a vez e em que rodada o sorteio está (rodada 0 = inicial). */
export function currentTurn(room: RoomState): { player: Player; round: number } {
  const n = room.players.length
  return { player: room.players[room.turn % n]!, round: Math.floor(room.turn / n) }
}

/** Aplica uma ação do jogador, alterando a sala. Lança UserError se as regras não deixarem. */
export function applyAction(room: RoomState, userId: string, action: Action, now = Date.now()): void {
  const me = room.players.find((p) => p.id === userId)
  if (!me) throw new UserError('Você não está nesta sala.', 403)
  const isHost = room.hostId === userId
  const log = logger(room, me, now)

  switch (action.type) {
    case 'settings': {
      inLobby(room)
      hostOnly(isHost)
      room.settings = parseSettings(action.settings)
      const allowed = new Set(allowedLines(room.settings).map((l) => l.id))
      room.urn = room.urn.filter((e) => allowed.has(e.line))
      return
    }
    case 'leave':
      removePlayer(room, me, 'left', now)
      return
    case 'kick':
      hostOnly(isHost)
      if (action.playerId === userId) throw new UserError('Para sair, use “Sair da sala”.')
      removePlayer(room, member(room, action.playerId), 'kicked', now)
      return
    case 'host': {
      hostOnly(isHost)
      const next = member(room, action.playerId)
      if (next === me) return
      room.hostId = next.id
      if (room.status !== 'lobby') logger(room, next, now)('host')
      return
    }
    case 'delete':
      hostOnly(isHost)
      // Sem ninguém dentro, a sala é apagada ao salvar.
      room.players = []
      return
    case 'urnAdd': {
      inLobby(room)
      if (!allowedLines(room.settings).some((l) => l.id === action.line)) throw new UserError('Este pokémon não vale nesta sala.')
      if (!room.urn.some((e) => e.line === action.line)) room.urn.push({ line: action.line, by: userId })
      return
    }
    case 'urnRemove': {
      inLobby(room)
      const entry = room.urn.find((e) => e.line === action.line)
      if (!entry) return
      if (entry.by !== userId && !isHost) throw new UserError('Só quem colocou ou o dono da sala pode tirar.', 403)
      room.urn = room.urn.filter((e) => e !== entry)
      return
    }
    case 'urnFill':
      inLobby(room)
      hostOnly(isHost)
      room.urn = fillUrn(room.urn, Math.max(2, room.players.length), room.settings)
      return
    case 'start': {
      inLobby(room)
      hostOnly(isHost)
      if (room.players.length < 2) throw new UserError('Precisa de pelo menos 2 jogadores.')
      const ids = room.urn.map((e) => e.line)
      if (!urnReady(ids, room.players.length, room.settings)) throw new UserError('A Urna ainda não tem pokémon suficientes.')
      const sealed = sealDraft(ids, room.players.map((p) => p.id), room.settings)
      if (!sealed) throw new UserError('Não deu para dividir esta Urna sem repetir escolhas únicas. Coloque mais pokémon.')
      room.players = shuffle(room.players)
      room.sealed = sealed
      room.turn = 0
      room.status = 'draft'
      return
    }
    case 'draw': {
      if (room.status !== 'draft' || !room.sealed) throw new UserError('O sorteio não está aberto.', 409)
      if (action.turn !== room.turn) throw new UserError('Esta vez já foi sorteada.', 409)
      const { player, round } = currentTurn(room)
      if (player.id !== userId && !isHost) throw new UserError('Ainda não é a sua vez.', 403)
      const line = room.sealed[player.id]![round]!
      // O inicial já vem no time; o resto precisa ser encontrado no jogo.
      const isStarter = round === 0
      player.picks.push({ line, status: isStarter ? 'ok' : 'todo', inTeam: isStarter, nickname: '', level: 0, deaths: 0 })
      log('draw', { by: player.id, line, value: round })
      room.turn++
      // O desafio só começa quando o dono da sala continua, para todos verem o último sorteio.
      if (room.turn === room.players.length * room.settings.perPlayer) room.sealed = null
      return
    }
    case 'begin':
      if (room.status !== 'draft') throw new UserError('O sorteio não está aberto.', 409)
      hostOnly(isHost)
      if (room.sealed) throw new UserError('Ainda falta sortear pokémon.', 409)
      room.status = 'running'
      room.startedAt = now
      return
  }

  // Daqui para baixo, só o acompanhamento da própria run. Desfazer uma morte também vale
  // com o desafio encerrado, porque a eliminação do último jogador é que o encerra.
  if (action.type === 'undoFaint') {
    if (room.status !== 'running' && room.status !== 'finished') throw new UserError('O desafio não está em andamento.', 409)
    const pick = ownPick(me, action.line)
    if (me.finishedAt) throw new UserError('Você já terminou o desafio.', 409)
    if (me.outReason === 'quit') throw new UserError('Você saiu do desafio.', 409)
    if (pick.deaths === 0) return
    pick.status = 'ok'
    pick.deaths--
    if (LINE.get(pick.line)!.starter) seatStarter(me, pick)
    me.outAt = null
    me.outReason = null
    room.status = 'running'
    log('undo', { line: pick.line })
    return
  }

  // Os detalhes também podem ser escritos depois de terminar, como o time da vitória.
  if (action.type === 'edit' || action.type === 'profile' || action.type === 'bag') {
    if (room.status !== 'running' && room.status !== 'finished') throw new UserError('O desafio não está em andamento.', 409)
    if (me.outAt) throw new UserError('Você está fora do desafio.', 409)
    if (action.type === 'profile') setProfile(me, action.profile, now)
    if (action.type === 'bag') setItem(me, action.item, action.amount, now)
    if (action.type === 'edit') {
      const pick = ownPick(me, action.line)
      setDetails(pick, action)
      if (action.details) setMon(me, pick, action.details, now)
    }
    return
  }

  if (room.status !== 'running') throw new UserError('O desafio não está em andamento.', 409)

  if (me.finishedAt) throw new UserError('Você já terminou o desafio.', 409)
  if (me.outAt) throw new UserError('Você está fora do desafio.', 409)

  switch (action.type) {
    case 'caught': {
      const pick = ownPick(me, action.line)
      if (pick.status !== 'todo' && pick.status !== 'lost') return
      pick.status = 'ok'
      log('caught', { line: pick.line })
      return
    }
    case 'team': {
      const pick = ownPick(me, action.line)
      if (!action.inTeam) {
        if (LINE.get(pick.line)!.starter) throw new UserError('O inicial é fixo no time.')
        pick.inTeam = false
        return
      }
      if (pick.status !== 'ok') throw new UserError('Capture o pokémon antes de colocar no time.')
      if (!pick.inTeam && me.picks.filter((p) => p.inTeam).length >= TEAM_SIZE) throw new UserError('O time já tem 6 pokémon.')
      pick.inTeam = true
      return
    }
    case 'faint': {
      const pick = ownPick(me, action.line)
      if (pick.status !== 'ok') throw new UserError('Este pokémon não está com você.')
      pick.deaths++
      log('faint', { line: pick.line })
      const next = statusAfterFaint(pick, room.settings.faint)
      if (next === 'ok') return
      pick.status = next
      pick.inTeam = false
      const eliminated = room.settings.faint === 'eliminate'
      if (eliminated || me.picks.every((p) => p.status === 'dead')) {
        me.outAt = now
        me.outReason = eliminated ? 'faint' : 'team'
        log('out')
        closeIfOver(room)
      }
      return
    }
    case 'badge': {
      // Uma insígnia por vez: cliques seguidos não apagam uns aos outros.
      const others = me.badges.filter((b) => b !== action.badge)
      setBadges(me, action.has ? [...others, action.badge] : others, log)
      return
    }
    case 'time':
      setMinutes(me, action.minutes)
      return
    case 'hmAdd': {
      const line = LINE.get(action.line)
      if (!line || line.starter || !HMS.some((h) => h.id === action.hm) || !lineHms(line).includes(action.hm)) {
        throw new UserError('Este pokémon não aprende esse HM.')
      }
      if (me.hms.some((h) => h.hm === action.hm && h.line === action.line)) return
      if (me.hms.length >= 20) throw new UserError('Já tem pokémon de HM demais.')
      me.hms.push({ id: randomUUID(), hm: action.hm, line: action.line })
      return
    }
    case 'hmRemove':
      me.hms = me.hms.filter((h) => h.id !== action.id)
      return
    case 'finish':
      if (me.badges.length < BADGES.length) throw new UserError('Marque as 8 insígnias antes de terminar.')
      me.finishedAt = now
      room.winnerId ??= me.id
      log('finish')
      closeIfOver(room)
      return
    case 'quit':
      me.outAt = now
      me.outReason = 'quit'
      log('quit')
      closeIfOver(room)
      return
    default:
      throw new UserError('Ação desconhecida.')
  }
}

type Log = (kind: LogEntry['kind'], extra?: Partial<LogEntry>) => void

function logger(room: RoomState, player: Player, now: number): Log {
  return (kind, extra = {}) => {
    room.log.unshift({ at: now, by: player.id, kind, ...extra })
    room.log.length = Math.min(room.log.length, LOG_LIMIT)
  }
}

/** Registra tudo que o save mostra. Também vale depois de terminar, para o save da vitória. */
export function applySave(room: RoomState, userId: string, save: GameSave, now = Date.now()): void {
  const me = room.players.find((p) => p.id === userId)
  if (!me) throw new UserError('Você não está nesta sala.', 403)
  if (room.status !== 'running' && room.status !== 'finished') throw new UserError('O desafio não está em andamento.', 409)
  if (me.outAt) throw new UserError('Você está fora do desafio.', 409)
  const log = logger(room, me, now)
  const { minutes, badges, mons: _all, ...rest } = save
  const picks = matchPicks(me, save)
  const before = speciesNotAllowed(me)
  me.save = { ...rest, source: 'file', at: now, picks, outside: outsideOf(me, save) }
  setBadges(me, badges, log)
  setMinutes(me, minutes)

  for (const pick of me.picks) {
    pick.inTeam = false
    const mon = picks[pick.line]
    // Um pokémon perdido pode continuar guardado no save, então só o jogador diz se achou outro.
    if (!mon || pick.status === 'lost' || pick.status === 'dead') continue
    if (pick.status === 'todo') log('caught', { line: pick.line })
    pick.status = 'ok'
    pick.nickname = mon.nickname
    pick.level = mon.level
    pick.inTeam = mon.inParty
  }
  const starter = me.picks.find((p) => LINE.get(p.line)!.starter)!
  if (starter.status === 'ok' && !starter.inTeam) seatStarter(me, starter)

  const wrong = speciesNotAllowed(me)
  if ([...wrong].some((dex) => !before.has(dex))) log('outside', { value: wrong.size })
}

const speciesNotAllowed = (me: Player) => new Set(notAllowed(me, me.save?.outside ?? []).map((m) => m.dex))

function setBadges(me: Player, badges: number[], log: Log): void {
  if (!badges.every((b) => isInt(b, 0, BADGES.length - 1))) throw new UserError('Insígnias inválidas.')
  const next = [...new Set(badges)].sort((a, b) => a - b)
  if (next.length !== me.badges.length) log('badge', { value: next.length })
  me.badges = next
}

function setMinutes(me: Player, minutes: number): void {
  if (!isInt(minutes, 0, 999 * 60 + 59)) throw new UserError('Tempo de jogo inválido.')
  me.minutes = minutes
}

function setDetails(pick: Pick, { nickname, level }: { nickname: string; level: number }): void {
  if (typeof nickname !== 'string' || nickname.length > 12) throw new UserError('O apelido vai até 12 letras.')
  if (!isInt(level, 0, 100)) throw new UserError('O nível vai de 0 a 100.')
  pick.nickname = nickname.trim()
  pick.level = level
}

function statusAfterFaint(pick: Pick, rule: Settings['faint']): Pick['status'] {
  const line = LINE.get(pick.line)!
  if (rule === 'none') return 'ok'
  if (rule === 'out' || rule === 'eliminate') return 'dead'
  // Procurar de novo: o inicial é fixo e continua; os outros únicos não têm como ser achados outra vez.
  if (line.starter) return 'ok'
  return line.once ? 'dead' : 'lost'
}

/** O inicial é fixo: se o time estiver cheio, ele toma a vaga do último da lista. */
function seatStarter(me: Player, starter: Pick): void {
  const team = me.picks.filter((p) => p.inTeam && p !== starter)
  if (team.length >= TEAM_SIZE) team.at(-1)!.inTeam = false
  starter.inTeam = true
}

function closeIfOver(room: RoomState): void {
  if (room.players.every((p) => p.finishedAt || p.outAt)) room.status = 'finished'
}

function ownPick(me: Player, line: unknown): Pick {
  const pick = me.picks.find((p) => p.line === line)
  if (!pick) throw new UserError('Este pokémon não é seu.', 403)
  return pick
}

function inLobby(room: RoomState): void {
  if (room.status !== 'lobby') throw new UserError('O sorteio já começou.', 409)
}

function hostOnly(isHost: boolean): void {
  if (!isHost) throw new UserError('Só o dono da sala pode fazer isso.', 403)
}

function member(room: RoomState, id: unknown): Player {
  const player = room.players.find((p) => p.id === id)
  if (!player) throw new UserError('Essa pessoa não está mais na sala.', 409)
  return player
}

/** Tira alguém em qualquer fase. O que a pessoa fez some, mas uma vitória continua valendo. */
function removePlayer(room: RoomState, player: Player, kind: 'left' | 'kicked', now: number): void {
  const n = room.players.length
  const seat = room.players.indexOf(player)
  room.players = room.players.filter((p) => p !== player)
  const heir = room.players[0]
  if (!heir) return

  if (room.status === 'lobby') {
    room.urn = room.urn.filter((e) => e.by !== player.id)
  } else {
    logger(room, player, now)(kind)
  }
  if (room.status === 'draft') {
    // A vez continua com quem estava, ou passa para o próximo se era de quem saiu.
    const round = Math.floor(room.turn / n)
    const at = room.turn % n
    room.turn = round * (n - 1) + (seat < at ? at - 1 : at)
    if (room.sealed) delete room.sealed[player.id]
    if (room.turn === room.players.length * room.settings.perPlayer) room.sealed = null
  }
  if (room.hostId === player.id) {
    room.hostId = heir.id
    if (room.status !== 'lobby') logger(room, heir, now)('host')
  }
  if (room.status === 'running') closeIfOver(room)
}
