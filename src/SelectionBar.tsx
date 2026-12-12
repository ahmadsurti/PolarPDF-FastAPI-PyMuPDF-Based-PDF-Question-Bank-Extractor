import { useState } from 'react'
import { copyDiagrams, copySelected } from './clipboard'
import { PRESETS, buildPrompt, download, mdQuestion } from './format'
import { active, selected, useStudio } from './store'
import { Icon, Menu } from './ui'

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
      <hr />
      <button className={`b${edit ? ' on' : ''}`} aria-pressed={edit} title={edit ? 'Exit Edit Mode' : 'Edit selected question text & answers'} onClick={() => setEdit(!edit)}><Icon name="edit" size={14} /> {edit ? 'Editing' : 'Edit'}</button>
      <hr />
      <span className="split">
        <button title={`Copy selected questions with: ${preset.label}`} onClick={() => copySelected(preset)}><Icon name="bot" size={14} /> Copy for AI</button>
        <Menu label="Select AI prompt preset" className="chev" wide trigger={<Icon name="chevron" size={14} />}>
          <div className="ph"><Icon name="sparkle" size={12} /> Prompt presets</div>
          {PRESETS.map((p) => (
            <button key={p.id} role="menuitemradio" aria-checked={p.id === presetId} className="pr" onClick={() => setPresetId(p.id)}>
              <b>{p.label}{p.id === presetId && <Icon name="check" size={12} />}</b><span>{p.desc}</span>
            </button>
          ))}
          <hr />
          <button onClick={() => navigator.clipboard.writeText(buildPrompt(preset, qs, active(useStudio.getState())?.title ?? '')).then(() => say('Copied prompt text only (for ChatGPT)'), clipboardDenied)}><Icon name="copy" size={14} /> Copy Text Prompt Only</button>
          {qs.some((q) => q.images?.length) && (
            <button onClick={() => copyDiagrams(qs).then((n) => say(n ? (n > 1 ? `Copied ${n} diagrams (stitched) to clipboard!` : 'Copied diagram image to clipboard!') : 'No diagram could be copied', !n), clipboardDenied)}><Icon name="image" size={14} /> Copy Diagram Image Only</button>
          )}
        </Menu>
      </span>
      <hr />
      <button className="b" title="Copy questions formatted in clean Markdown" onClick={() => navigator.clipboard.writeText(qs.map((q) => mdQuestion(q)).join('')).then(() => say(`Copied ${qs.length} question(s) as Markdown`), clipboardDenied)}><Icon name="file" size={14} /> Copy MD</button>
      <button className="b" title="Export selected questions as a JSON file" onClick={() => { download(`${id}_selected_${qs.length}.json`, JSON.stringify(qs, null, 2), 'application/json'); say(`Exported ${qs.length} questions as JSON`) }}><Icon name="filedown" size={14} /> Export JSON</button>
      <button className="ib sm" onClick={clearSelection} aria-label="Clear selection" title="Clear selection (Esc)"><Icon name="x" /></button>
    </div>
  )
}
