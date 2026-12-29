import { useState, type FormEvent } from 'react'
import { api, type Me } from './api.ts'
import { ErrorNote, Sprite, Window } from './ui.tsx'

export function Auth({ onDone, invited, creating: startCreating }: { onDone: (me: Me) => void; invited: boolean; creating: boolean }) {
  const [creating, setCreating] = useState(startCreating)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const username = String(form.get('username')).trim()
    const password = String(form.get('password'))
    setBusy(true)
    setError('')
    try {
      onDone(await (creating ? api.signup : api.login)(username, password))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <div className="auth-intro">
        <div className="auth-sprites" aria-hidden="true">
          <Sprite dex={3} name="Venusaur" size={96} />
          <Sprite dex={6} name="Charizard" size={128} />
          <Sprite dex={9} name="Blastoise" size={96} />
        </div>
        <h1>Montem a Urna, sorteiem os times e corram até a Elite.</h1>
        <p>O desafio de FireRed entre amigos: cada um recebe seus pokémon no sorteio, e quem zerar primeiro ganha.</p>
      </div>
      <Window title={creating ? 'Criar conta' : 'Entrar'}>
        {invited && <p>Você foi convidado para uma sala. {creating ? 'Crie sua conta' : 'Entre'} para participar.</p>}
        <form onSubmit={submit} className="stack">
          <label>
            Nome de usuário
            <input name="username" autoComplete="username" autoCapitalize="none" required minLength={3} maxLength={20} />
          </label>
          <label>
            Senha
            <input name="password" type="password" autoComplete={creating ? 'new-password' : 'current-password'} required minLength={creating ? 8 : 1} />
            {creating && <small>Pelo menos 8 caracteres. Guarde bem: não há recuperação por e-mail.</small>}
          </label>
          <ErrorNote>{error}</ErrorNote>
          <button className="primary" disabled={busy}>
            {creating ? 'Criar conta' : 'Entrar'}
          </button>
        </form>
        <button
          type="button"
          className="link"
          onClick={() => {
            setCreating(!creating)
            setError('')
          }}
        >
          {creating ? 'Já tenho conta' : 'Criar uma conta'}
        </button>
      </Window>
    </div>
  )
}
