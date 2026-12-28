import { useState, type FormEvent } from 'react'
import { DEFAULT_SETTINGS, maxPerPlayer, maxPlayers } from '../shared/rules.ts'
import type { FaintRule, Settings } from '../shared/types.ts'
import { ErrorNote } from './ui.tsx'

export const FAINT_LABEL: Record<FaintRule, { title: string; text: string }> = {
  eliminate: { title: 'O jogador é eliminado', text: 'A primeira morte de qualquer pokémon encerra a run da pessoa.' },
  out: { title: 'O pokémon é eliminado', text: 'Ele não pode mais ser usado. Quem perder todos está fora do desafio.' },
  refind: {
    title: 'Procurar de novo',
    text: 'Precisa capturar outro da mesma linha. Os que só existem uma vez no jogo saem de vez, menos o inicial.',
  },
  none: { title: 'Nada acontece', text: 'A morte só entra na contagem.' },
}

export function SettingsForm({ initial = DEFAULT_SETTINGS, players = 0, submitLabel, onSubmit }: {
  initial?: Settings
  players?: number
  submitLabel: string
  onSubmit: (s: Settings) => Promise<void>
}) {
  const [s, setS] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setS((old) => ({ ...old, [key]: value }))

  const valid = Number.isInteger(s.perPlayer) && s.perPlayer >= 2
  const max = valid ? maxPlayers(s) : 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSubmit(s)
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="stack">
      <label>
        Nome da sala
        <input value={s.name} onChange={(e) => set('name', e.target.value)} required maxLength={40} placeholder="Desafio de Kanto" />
      </label>

      <label>
        Pokémon por pessoa
        <input
          type="number"
          min={2}
          max={40}
          value={Number.isNaN(s.perPlayer) ? '' : s.perPlayer}
          onChange={(e) => set('perPlayer', e.target.valueAsNumber)}
          required
          className="short"
        />
        <small>Conta com o inicial. Os pokémon de HM ficam fora.</small>
      </label>

      {valid && (
        <div className={max < Math.max(2, players) ? 'note warn' : 'note'} aria-live="polite">
          <p>{max < 2 ? 'O FireRed não tem pokémon suficientes para esta quantidade.' : `Com estas regras, cabem até ${max} pessoas na sala.`}</p>
          <p>
            Máximo por pessoa: {[3, 4, 5, 6].map((n) => `${maxPerPlayer(s, n)} em ${n}`).join(', ')} pessoas.
          </p>
        </div>
      )}

      <fieldset>
        <legend>Sorteio</legend>
        <Check checked={s.equalTiers} onChange={(v) => set('equalTiers', v)} title="Mesma quantidade de cada tier para todos" text="Ninguém fica só com os de 1 estrela." />
        <Check checked={s.allowTrade} onChange={(v) => set('allowTrade', v)} title="Vale pokémon que só evolui por troca" text="Abra, Gastly, Geodude e Machop." />
      </fieldset>

      <fieldset>
        <legend>Durante o jogo</legend>
        <Check checked={s.levelCap} onChange={(v) => set('levelCap', v)} title="Level cap" text="Ninguém passa do maior nível do próximo líder de ginásio." />
      </fieldset>

      <fieldset>
        <legend>Quando um pokémon morre</legend>
        {(Object.keys(FAINT_LABEL) as FaintRule[]).map((rule) => (
          <label key={rule} className="option">
            <input type="radio" name="faint" checked={s.faint === rule} onChange={() => set('faint', rule)} />
            <span>
              <strong>{FAINT_LABEL[rule].title}</strong>
              <small>{FAINT_LABEL[rule].text}</small>
            </span>
          </label>
        ))}
      </fieldset>

      <ErrorNote>{error}</ErrorNote>
      <button className="primary" disabled={busy || max < 2}>
        {submitLabel}
      </button>
    </form>
  )
}

function Check({ checked, onChange, title, text }: { checked: boolean; onChange: (v: boolean) => void; title: string; text: string }) {
  return (
    <label className="option">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
    </label>
  )
}

export function RulesSummary({ settings: s }: { settings: Settings }) {
  const rules = [
    `${s.perPlayer} pokémon por pessoa, com o inicial`,
    s.equalTiers ? 'Mesma divisão de tiers para todos' : 'Tiers totalmente ao acaso',
    s.allowTrade ? 'Evolução por troca vale' : 'Sem evolução por troca',
    s.levelCap ? 'Com level cap' : 'Sem level cap',
    `Morte: ${FAINT_LABEL[s.faint].title.toLowerCase()}`,
  ]
  return (
    <ul className="rules">
      {rules.map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
  )
}
