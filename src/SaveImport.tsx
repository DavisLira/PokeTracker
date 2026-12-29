import { useState } from 'react'
import { matchPicks, notAllowed, outsideOf, parseSave, type GameSave } from '../shared/save.ts'
import type { Player } from '../shared/types.ts'
import { OutsideList, countSpecies } from './SaveDetails.tsx'
import { BadgeRow, ErrorNote, Sprite, Window, formatMinutes, lineOf, monName } from './ui.tsx'

export type SendSave = (file: File) => Promise<boolean>

/** Lê o save no navegador, mostra o que achou e só registra depois do ok. */
export function SaveImport({ player, send }: { player: Player; send: SendSave }) {
  const [found, setFound] = useState<{ save: GameSave; file: File } | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const read = async (file: File) => {
    setFound(null)
    setError('')
    setDone(false)
    try {
      setFound({ save: parseSave(new Uint8Array(await file.arrayBuffer())), file })
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Window title="Enviar save">
      <p className="muted">
        Escolha o arquivo .sav, .srm ou .sps do seu emulador. Ele preenche insígnias, tempo, capturas, níveis e time, e leva golpes, itens, dinheiro e
        estatísticas para a comparação. Salve dentro do jogo antes. As mortes não ficam no save, então continue marcando aqui.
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
          save={found.save}
          onCancel={() => setFound(null)}
          onConfirm={async () => {
            if (await send(found.file)) {
              setFound(null)
              setDone(true)
            }
          }}
        />
      )}
    </Window>
  )
}

function Found({ player, save, onConfirm, onCancel }: { player: Player; save: GameSave; onConfirm: () => void; onCancel: () => void }) {
  const picks = matchPicks(player, save)
  const inSave = player.picks.filter((p) => picks[p.line])
  const usable = inSave.filter((p) => p.status === 'todo' || p.status === 'ok')
  const lost = inSave.filter((p) => p.status === 'lost')
  // Como a run fica depois de registrar: quem está no save conta como capturado.
  const after = { ...player, picks: player.picks.map((p) => (p.status === 'todo' && picks[p.line] ? { ...p, status: 'ok' as const } : p)) }
  const wrong = notAllowed(after, outsideOf(player, save))
  const older = save.minutes < player.minutes || save.badges.length < player.badges.length

  return (
    <div className="found">
      <h3>Encontrado no save</h3>
      {older && <p className="note warn">Este save tem menos progresso do que o registrado aqui. Confira se é o arquivo certo.</p>}
      <BadgeRow badges={save.badges} />
      <p>
        Treinador {save.trainer}, com {formatMinutes(save.minutes)} de jogo
      </p>
      {usable.length === 0 ? (
        <p>Nenhum dos seus pokémon do sorteio está neste save ainda.</p>
      ) : (
        <ul className="found-mons">
          {usable.map((pick) => {
            const mon = picks[pick.line]!
            return (
              <li key={pick.line}>
                <Sprite dex={mon.dex} name="" size={40} />
                <strong>{mon.nickname || monName(lineOf(pick.line), mon.dex)}</strong>
                <span className="muted">
                  Nv. {mon.level}
                  {mon.inParty && ', no time'}
                  {pick.status === 'todo' && ', captura nova'}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {wrong.length > 0 && (
        <div className="warn">
          <details open={wrong.length <= 12}>
            <summary>Não podia capturar: {countSpecies(wrong)}</summary>
            <OutsideList mons={wrong} />
          </details>
          <p>Todos da sala vão ver este aviso. Se algum for só para HM, adicione em “Pokémon de HM”.</p>
        </div>
      )}
      {lost.length > 0 && (
        <p>
          {lost.map((p) => lineOf(p.line).name).join(', ')}: marcado como perdido, então não muda. Se você já capturou outro, toque em “Capturei” antes de enviar.
        </p>
      )}
      {save.champion && !player.finishedAt && <p>Você já venceu a Elite neste save. Depois de registrar, toque em “Zerei o jogo”.</p>}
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
