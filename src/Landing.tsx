import { useEffect, useRef, useState } from 'react'
import { LINES, STARTERS, TIERS, URN_LINES, type Line } from '../shared/firered.ts'
import { DEFAULT_SETTINGS, maxPlayers } from '../shared/rules.ts'
import type { FaintRule } from '../shared/types.ts'
import { Link } from './router.tsx'
import { FAINT_LABEL } from './SettingsForm.tsx'
import { BadgeRow, Sprite, Stars, Window, faceDex } from './ui.tsx'

const STEPS = [
  ['Crie a sala', 'Escolha as regras e mande o convite para os amigos. Cada um entra com a própria conta.'],
  ['Montem a Urna', 'Todos colocam pokémon. Dá para pôr um Zubat só para atrapalhar, mas ele pode cair para você.'],
  ['Sorteiem ao vivo', 'Primeiro o inicial, depois um pokémon por vez, com todo mundo vendo na mesma hora.'],
  ['Joguem o FireRed', 'Cada um só usa o que caiu para si. Pokémon para carregar HM ficam fora da conta.'],
  ['Acompanhem a corrida', 'Insígnias, time, níveis e mortes de todos aparecem lado a lado.'],
  ['Zere primeiro e ganhe', 'Quem vencer a Elite e o Campeão antes dos outros leva o desafio.'],
] as const

/** O que é o site, para quem chega sem conta e para quem quer rever as regras. */
export function Landing({ signedIn }: { signedIn: boolean }) {
  const cta = signedIn ? (
    <Link href="/salas" className="button primary">
      Ver suas salas
    </Link>
  ) : (
    <Link href="/criar-conta" className="button primary">
      Criar conta
    </Link>
  )

  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-text">
          <h1>Sorteiem os times e corram até a Elite.</h1>
          <p>Um desafio de Pokémon FireRed entre amigos. O sorteio decide quais pokémon cada um pode usar, e quem zerar o jogo primeiro ganha.</p>
          <div className="row">
            {cta}
            {!signedIn && (
              <Link href="/entrar" className="button">
                Já tenho conta
              </Link>
            )}
          </div>
        </div>
        <DrawDemo />
      </section>

      <section className="paper">
        <h2>Como funciona</h2>
        <ol className="steps">
          {STEPS.map(([title, text]) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="blue">
        <h2>Cada pokémon vale de 1 a 5 estrelas</h2>
        <p>
          As estrelas dizem o quanto ele ajuda a zerar o jogo. Se vocês quiserem, todos recebem a mesma quantidade de cada faixa, e ninguém fica só com os
          fracos.
        </p>
        <ul className="tier-rows">
          {TIERS.map((tier) => (
            <li key={tier}>
              <Stars tier={tier} />
              <div>
                {URN_LINES.filter((l) => l.tier === tier)
                  .slice(0, 12)
                  .map((l) => (
                    <Sprite key={l.id} dex={faceDex(l)} name={l.name} size={80} />
                  ))}
              </div>
            </li>
          ))}
        </ul>
        <p className="muted">
          São {LINES.length} linhas evolutivas, todas possíveis no FireRed antes da Elite. Lendários e exclusivos do LeafGreen ficam de fora.
        </p>
      </section>

      <section className="paper">
        <h2>As regras são de vocês</h2>
        <dl className="facts">
          <Fact title="Quantos pokémon por pessoa">
            Com {DEFAULT_SETTINGS.perPlayer} para cada, cabem até {maxPlayers(DEFAULT_SETTINGS)} pessoas. Com 6, cabem {maxPlayers({ ...DEFAULT_SETTINGS, perPlayer: 6 })}.
          </Fact>
          <Fact title="Level cap">Ligado, o site avisa quem passou do maior nível do próximo líder de ginásio.</Fact>
          <Fact title="Evolução por troca">Vocês decidem se Abra, Gastly, Geodude e Machop entram na Urna.</Fact>
        </dl>
        <h3>Quando um pokémon morre, vocês escolhem:</h3>
        <dl className="facts pairs">
          {(Object.keys(FAINT_LABEL) as FaintRule[]).map((rule) => (
            <Fact key={rule} title={FAINT_LABEL[rule].title}>
              {FAINT_LABEL[rule].text}
            </Fact>
          ))}
        </dl>
      </section>

      <section>
        <h2>Registrar o progresso é rápido</h2>
        <div className="columns">
          <Window title="Joga no emulador?">
            <p>Envie o arquivo do save (.sav, .srm ou .sps). O site lê insígnias, tempo, time, níveis, golpes, itens e Pokédex.</p>
            <BadgeRow badges={[0, 1, 2, 3, 4]} />
            <p>Se houver algum pokémon que não era seu, a sala toda vê o aviso.</p>
          </Window>
          <Window title="Joga no console?">
            <p>Marque à mão o que capturou, as insígnias, o nível e quem está no time. Golpes, itens e atributos são opcionais.</p>
            <p>Os dois jeitos aparecem juntos na comparação.</p>
          </Window>
        </div>
      </section>

      <section className="paper">
        <h2>Dúvidas comuns</h2>
        <dl className="facts pairs">
          <Fact title="Se ele evoluir, continua valendo?">Sim. O sorteio vale para a linha inteira: quem tira Caterpie pode usar Metapod e Butterfree.</Fact>
          <Fact title="Duas pessoas podem ter o mesmo?">Só o inicial. Os outros saem uma vez só, para uma pessoa.</Fact>
          <Fact title="E o Eevee, que só tem um no jogo?">Vaporeon, Jolteon e Flareon são sorteados separados, e ninguém recebe dois deles. Com os Hitmons e os fósseis é igual.</Fact>
          <Fact title="Dá para sair no meio?">Sim. O dono da sala também pode expulsar alguém, passar a sala para outra pessoa ou excluir tudo.</Fact>
        </dl>
      </section>

      <section className="closing">
        <h2>Chame os amigos e montem a primeira Urna.</h2>
        {cta}
      </section>
    </div>
  )
}

function Fact({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{title}</dt>
      <dd>{children}</dd>
    </div>
  )
}

const TEAM = 6
const any = (lines: Line[]) => lines[Math.floor(Math.random() * lines.length)]!

/** Um sorteio de mentira, com as mesmas regras do de verdade para uma pessoa. */
function DrawDemo() {
  const [team, setTeam] = useState<Line[]>(() => [any(STARTERS)])
  const [shaking, setShaking] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const last = team.at(-1)
  const full = team.length === TEAM

  const draw = () => {
    const had = full ? [] : team
    const groups = had.map((l) => l.group).filter(Boolean)
    const next = had.length === 0 ? any(STARTERS) : any(URN_LINES.filter((l) => !had.includes(l) && !(l.group && groups.includes(l.group))))
    setTeam(had)
    setShaking(true)
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    timer.current = window.setTimeout(() => {
      setTeam([...had, next])
      setShaking(false)
    }, calm ? 0 : 1100)
  }

  return (
    <Window className="demo stage" title="Experimente o sorteio">
      <div className="stage-art" aria-live="polite">
        {shaking || !last ? (
          <img src="/ball.svg" alt="Sorteando" className="ball shake" width={96} height={96} />
        ) : (
          <div className="reveal" key={team.length}>
            <div className="reveal-line">
              {last.dex.map((dex) => (
                <Sprite key={dex} dex={dex} name="" size={128} />
              ))}
            </div>
            <p>
              Você ficou com <strong>{last.name}</strong>
            </p>
            {last.starter ? <span className="muted">inicial</span> : <Stars tier={last.tier} />}
          </div>
        )}
      </div>
      <ul className="demo-team" aria-label="Seu time de teste">
        {Array.from({ length: TEAM }, (_, i) => (
          <li key={i}>{team[i] && <Sprite dex={faceDex(team[i])} name={team[i].name} size={64} />}</li>
        ))}
      </ul>
      <div className="textbox">
        <p>{full ? 'Time completo!' : `Pokémon ${team.length + 1} de ${TEAM}`}</p>
        <button type="button" className="primary" disabled={shaking} onClick={draw}>
          {full ? 'Sortear outro time' : 'Sortear'}
        </button>
      </div>
    </Window>
  )
}
