import { useState } from 'react'
import { copyDiagrams, copySelected } from './clipboard'
import { PRESETS, download, mdQuestion } from './format'
import { active, selected, useStudio } from './store'
import { Icon } from './ui'

const clipboardDenied = () => useStudio.getState().say('Clipboard unavailable — allow clipboard access', true)

export function SelectionBar() {
  const sel = useStudio((s) => s.sel)
  const edit = useStudio((s) => s.edit)
  const [presetId, setPresetId] = useState(PRESETS[0]!.id)
  if (!sel.size) return null

  const { say, setEdit, clearSelection } = useStudio.getState()
  const preset = PRESETS.find((p) => p.id === presetId)!
  const qs = selected(useStudio.getState())
  const id = active(useStudio.getState())?.id ?? 'questions'

  return (
    <div className="bar" role="toolbar" aria-label="Selected questions">
      <b className="count"><Icon name="check" size={14} /> {sel.size} selected</b>
      <button className={`btn${edit ? ' on' : ''}`} aria-pressed={edit} onClick={() => setEdit(!edit)}><Icon name="edit" size={14} /> {edit ? 'Editing' : 'Edit'}</button>
      <span className="split">
        <button className="btn primary" title={preset.desc} onClick={() => copySelected(preset)}><Icon name="sparkle" size={14} /> Copy for AI</button>
        <select value={presetId} onChange={(e) => setPresetId(e.target.value)} aria-label="Prompt preset">
          {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </span>
      <button className="btn" onClick={() => navigator.clipboard.writeText(qs.map((q) => mdQuestion(q)).join('')).then(() => say(`Copied ${qs.length} as Markdown`), clipboardDenied)}><Icon name="copy" size={14} /> Markdown</button>
      {qs.some((q) => q.images?.length) && (
        <button className="btn" onClick={() => copyDiagrams(qs).then((n) => say(n ? `Copied ${n} diagram${n > 1 ? 's (stacked)' : ''}` : 'No diagram could be copied', !n), clipboardDenied)}><Icon name="image" size={14} /> Diagrams</button>
      )}
      <button className="btn" onClick={() => { download(`${id}_selected_${qs.length}.json`, JSON.stringify(qs, null, 2), 'application/json'); say(`Exported ${qs.length} questions`) }}><Icon name="download" size={14} /> JSON</button>
      <button className="icon" onClick={clearSelection} aria-label="Clear selection" title="Clear selection (Esc)"><Icon name="x" /></button>
    </div>
  )
}
