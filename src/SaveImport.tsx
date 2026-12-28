import { useState } from 'react'
import { matchPicks, parseSave, type GameSave } from '../shared/save.ts'
import type { ImportedMon, Player } from '../shared/types.ts'
import type { Act } from './RoomPage.tsx'
import { BadgeRow, ErrorNote, Sprite, Window, faceDex, formatMinutes, lineOf } from './ui.tsx'

// O save tem 128 KB; alguns emuladores guardam um pouco mais.
const MAX_BYTES = 1_000_000

/** Lê o save no navegador, mostra o que achou e só registra depois do ok. */
export function SaveImport({ player, act }: { player: Player; act: Act }) {
  const [found, setFound] = useState<{ save: GameSave; mons: ImportedMon[] } | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const read = async (file: File) => {
    setFound(null)
    setError('')
    setDone(false)
    try {
      if (file.size > MAX_BYTES) throw new Error('Este arquivo é grande demais para ser um save do FireRed.')
      const save = parseSave(new Uint8Array(await file.arrayBuffer()))
      setFound({ save, mons: matchPicks(player, save) })
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Window title="Enviar save">
      <p className="muted">
        Escolha o arquivo .sav ou .srm do seu emulador para preencher insígnias, tempo, capturas, níveis e time de uma vez. Salve dentro do jogo antes.
        As mortes não ficam no save, então continue marcando aqui.
      </p>
      <label>
        Arquivo do save
        <input
          type="file"
          onChange={(e) => {
            const file = e.target.files?.[0]
            // Limpa o campo para dar para escolher o mesmo arquivo de novo.
            e.target.value = ''
            if (file) void read(file)
          }}
        />
      </label>
      <ErrorNote>{error}</ErrorNote>
      {done && <p role="status">Progresso registrado.</p>}
      {found && (
        <Found
          player={player}
          {...found}
          onCancel={() => setFound(null)}
          onConfirm={async () => {
            const { save, mons } = found
            if (await act({ type: 'import', badges: save.badges, minutes: save.minutes, mons })) {
              setFound(null)
              setDone(true)
            }
          }}
        />
      )}
    </Window>
  )
}

function Found({ player, save, mons, onConfirm, onCancel }: { player: Player; save: GameSave; mons: ImportedMon[]; onConfirm: () => void; onCancel: () => void }) {
  const statusOf = (line: string) => player.picks.find((p) => p.line === line)!.status
  const usable = mons.filter((m) => statusOf(m.line) === 'todo' || statusOf(m.line) === 'ok')
  const lost = mons.filter((m) => statusOf(m.line) === 'lost')
  const older = save.minutes < player.minutes || save.badges.length < player.badges.length

  return (
    <div className="found">
      <h3>Encontrado no save</h3>
      {older && <p className="note warn">Este save tem menos progresso do que o registrado aqui. Confira se é o arquivo certo.</p>}
      <BadgeRow badges={save.badges} />
      <p>Tempo de jogo: {formatMinutes(save.minutes)}</p>
      {usable.length === 0 ? (
        <p>Nenhum dos seus pokémon do sorteio está neste save ainda.</p>
      ) : (
        <ul className="found-mons">
          {usable.map((m) => (
            <li key={m.line}>
              <Sprite dex={faceDex(lineOf(m.line))} name="" size={40} />
              <strong>{m.nickname || lineOf(m.line).name}</strong>
              <span className="muted">
                Nv. {m.level}
                {m.inTeam && ', no time'}
                {statusOf(m.line) === 'todo' && ', captura nova'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {lost.length > 0 && (
        <p>
          {lost.map((m) => lineOf(m.line).name).join(', ')}: marcado como perdido, então não muda. Se você já capturou outro, toque em “Capturei” antes de enviar.
        </p>
      )}
      {save.champion && <p>Você já venceu a Elite neste save. Depois de registrar, toque em “Zerei o jogo”.</p>}
      <div className="row">
        <button type="button" className="primary" onClick={onConfirm}>
          Registrar progresso
        </button>
        <button type="button" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
