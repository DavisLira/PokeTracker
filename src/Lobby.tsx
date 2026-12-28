import { useState } from 'react'
import { GROUP_LABEL, TIERS, type Line, type Tier } from '../shared/firered.ts'
import { allowedLines, maxPlayers, urnReady, quotas } from '../shared/rules.ts'
import type { RoomView } from '../shared/types.ts'
import type { Act } from './RoomPage.tsx'
import { RulesSummary, SettingsForm } from './SettingsForm.tsx'
import { Confirm, Sprite, Stars, Window, faceDex } from './ui.tsx'

export function Lobby({ room, act }: { room: RoomView; act: Act }) {
  const isHost = room.hostId === room.me
  const [editing, setEditing] = useState(false)
  const [starting, setStarting] = useState(false)
  const [copied, setCopied] = useState(false)
  const n = room.players.length

  const copy = async () => {
    await navigator.clipboard.writeText(`${location.origin}/sala/${room.code}`).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <div className="columns">
        <Window title="Jogadores" aside={<span className="count">{n}</span>}>
          <ul className="players">
            {room.players.map((p) => (
              <li key={p.id}>
                <strong>{room.names[p.id]}</strong>
                {p.id === room.hostId && <span className="muted">dono da sala</span>}
                <span className="muted">{room.urn.filter((e) => e.by === p.id).length} na Urna</span>
                {isHost && p.id !== room.me && (
                  <button type="button" className="link" onClick={() => act({ type: 'kick', playerId: p.id })}>
                    Remover
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="invite">
            Código <strong className="code">{room.code}</strong>
            <button type="button" onClick={copy}>
              {copied ? 'Copiado' : 'Copiar convite'}
            </button>
          </p>
          <button type="button" className="link" onClick={() => act({ type: 'leave' })}>
            Sair da sala
          </button>
        </Window>

        <Window
          title="Regras"
          aside={
            isHost && (
              <button type="button" className="link" onClick={() => setEditing(!editing)}>
                {editing ? 'Fechar' : 'Mudar'}
              </button>
            )
          }
        >
          {editing ? (
            <SettingsForm
              initial={room.settings}
              players={n}
              submitLabel="Salvar regras"
              onSubmit={async (settings) => {
                if (await act({ type: 'settings', settings })) setEditing(false)
              }}
            />
          ) : (
            <RulesSummary settings={room.settings} />
          )}
        </Window>
      </div>

      <Urn room={room} act={act} onStart={() => setStarting(true)} />

      {starting && (
        <Confirm
          title="Começar o sorteio?"
          text={`A Urna e as regras ficam travadas, e ninguém mais entra. São ${n} jogadores.`}
          action="Começar"
          onConfirm={() => act({ type: 'start' })}
          onClose={() => setStarting(false)}
        />
      )}
    </>
  )
}

function Urn({ room, act, onStart }: { room: RoomView; act: Act; onStart: () => void }) {
  const isHost = room.hostId === room.me
  const n = room.players.length
  const ids = room.urn.map((e) => e.line)
  const owner = new Map(room.urn.map((e) => [e.line, e.by]))
  const lines = allowedLines(room.settings)
  const need = (room.settings.perPlayer - 1) * n
  const ready = urnReady(ids, n, room.settings)
  const impossible = n >= 2 && maxPlayers(room.settings) < n

  return (
    <Window title="Urna" aside={<span className="count">{ids.length} de {lines.length}</span>}>
      <div className="urn-status">
        <div>
          <p>
            {impossible ? (
              <strong>
                O FireRed não tem pokémon para {n} jogadores com {room.settings.perPlayer} cada. {isHost ? 'Diminua a quantidade em Regras.' : 'O dono da sala precisa diminuir a quantidade.'}
              </strong>
            ) : n < 2 ? (
              'Chame pelo menos mais uma pessoa. Enquanto isso, já dá para montar a Urna.'
            ) : ready ? (
              <strong>A Urna está pronta para o sorteio.</strong>
            ) : ids.length < need ? (
              `Faltam pelo menos ${need - ids.length} para ${n} jogadores.`
            ) : (
              'A quantidade basta, mas falta equilibrar os tiers.'
            )}
          </p>
          {ready && room.settings.equalTiers && <QuotaLine ids={ids} players={n} perPlayer={room.settings.perPlayer} />}
          <p className="muted">Toque para colocar ou tirar. O que você colocar pode cair para qualquer um, até para você.</p>
        </div>
        {isHost && (
          <div className="row">
            {!ready && !impossible && (
              <button type="button" onClick={() => act({ type: 'urnFill' })}>
                Completar ao acaso
              </button>
            )}
            <button type="button" className="primary" disabled={!ready} onClick={onStart}>
              Começar o sorteio
            </button>
          </div>
        )}
      </div>

      {TIERS.map((tier) => {
        const inTier = lines.filter((l) => l.tier === tier)
        return (
          <section key={tier} className="tier">
            <h3>
              <Stars tier={tier} />
              <span className="muted">
                {inTier.filter((l) => owner.has(l.id)).length} de {inTier.length}
              </span>
            </h3>
            <div className="mons">
              {inTier.map((line) => (
                <UrnCard
                  key={line.id}
                  line={line}
                  by={owner.has(line.id) ? (room.names[owner.get(line.id) ?? ''] ?? 'ao acaso') : null}
                  locked={owner.has(line.id) && owner.get(line.id) !== room.me && !isHost}
                  onToggle={() => act(owner.has(line.id) ? { type: 'urnRemove', line: line.id } : { type: 'urnAdd', line: line.id })}
                />
              ))}
            </div>
          </section>
        )
      })}
    </Window>
  )
}

function UrnCard({ line, by, locked, onToggle }: { line: Line; by: string | null; locked: boolean; onToggle: () => void }) {
  const notes = [line.trade && 'evolui por troca', line.group && GROUP_LABEL[line.group]].filter(Boolean).join('; ')
  return (
    <button type="button" className={`mon ${by === null ? '' : 'mon-in'}`} aria-pressed={by !== null} disabled={locked} onClick={onToggle} title={[line.where, notes].filter(Boolean).join('. ')}>
      <Sprite dex={faceDex(line)} name="" />
      <strong>{line.name}</strong>
      <span className="muted">{by ?? (line.trade ? 'troca' : line.group ? 'escolha única' : '')}</span>
    </button>
  )
}

function QuotaLine({ ids, players, perPlayer }: { ids: string[]; players: number; perPlayer: number }) {
  const q = quotas(ids, players, perPlayer)
  return (
    <p className="quota">
      Cada um recebe o inicial e:{' '}
      {TIERS.filter((t) => q[t] > 0).map((t: Tier) => (
        <span key={t}>
          {q[t]} de {t}★
        </span>
      ))}
    </p>
  )
}
