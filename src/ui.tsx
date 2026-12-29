import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BADGES, HMS, LINE, badgeUrl, lineHms, spriteUrl, type Line, type Tier } from '../shared/firered.ts'
import { speciesName } from '../shared/save.ts'

export function Sprite({ dex, name, size = 64 }: { dex: number; name: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <span className="sprite sprite-missing" style={{ width: size, height: size }}>
        {name.slice(0, 3)}
      </span>
    )
  }
  return (
    <img className="sprite" src={spriteUrl(dex)} alt={name} width={size} height={size} loading="lazy" onError={() => setFailed(true)} />
  )
}

/** A forma que dá nome à linha: o primeiro estágio, ou a evolução escolhida do Eevee. */
export const faceDex = (line: Line) => (line.group === 'eevee' ? line.dex.at(-1)! : line.dex[0]!)
/** O nome da linha ou, se evoluiu, o da espécie atual. */
export const monName = (line: Line, dex: number) => (dex === faceDex(line) ? line.name : speciesName(dex))

/** A imagem de uma insígnia; apagada quando ainda não foi conquistada. */
export function Badge({ badge, has, size }: { badge: number; has: boolean; size: number }) {
  return <img className={has ? 'badge' : 'badge badge-off'} src={badgeUrl(badge)} alt="" width={size} height={size} />
}

export function BadgeRow({ badges }: { badges: number[] }) {
  const names = badges.map((b) => BADGES[b]).join(', ')
  return (
    <span className="badge-row" role="img" aria-label={names ? `Insígnias: ${names}` : 'Nenhuma insígnia'}>
      {BADGES.map((name, i) => (
        <Badge key={name} badge={i} has={badges.includes(i)} size={20} />
      ))}
    </span>
  )
}

export function Stars({ tier }: { tier: Tier }) {
  return (
    <span className="stars" role="img" aria-label={`${tier} de 5 estrelas`}>
      {'★'.repeat(tier)}
      <span className="stars-off">{'★'.repeat(5 - tier)}</span>
    </span>
  )
}

export function HmTags({ line }: { line: Line }) {
  const hms = lineHms(line)
  if (hms.length === 0) return null
  return <span className="muted">HM: {hms.map((id) => HMS.find((h) => h.id === id)?.name).join(', ')}</span>
}

export const lineOf = (id: string): Line => LINE.get(id)!

export function Window({ title, aside, children, className = '' }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`window ${className}`}>
      {title && (
        <header className="window-head">
          <h2>{title}</h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  )
}

/** Confirmação antes de algo que os outros vão ver ou que não dá para desfazer. */
export function Confirm({ title, text, action, onConfirm, onClose }: { title: string; text: string; action: string; onConfirm: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog ref={ref} className="window dialog" onClose={onClose} aria-labelledby="confirm-title">
      <h2 id="confirm-title">{title}</h2>
      <p>{text}</p>
      <div className="row end">
        <button type="button" onClick={() => ref.current?.close()}>
          Cancelar
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            onConfirm()
            ref.current?.close()
          }}
        >
          {action}
        </button>
      </div>
    </dialog>
  )
}

export const ErrorNote = ({ children }: { children: ReactNode }) =>
  children ? (
    <p className="error" role="alert">
      {children}
    </p>
  ) : null

export function formatMinutes(minutes: number): string {
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`
}

export const formatDate = (at: number) => new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
