import { useDeferredValue, useMemo, useRef } from 'react'
import { download, flat, toCSV, toMarkdown, view } from './format'
import { active, useStudio } from './store'
import { Icon } from './ui'
import type { Filter, Tab } from './types'

const TABS: [Tab, string][] = [['stream', 'Stream'], ['structured', 'Structured JSON'], ['flat', 'Flat JSON'], ['markdown', 'Markdown'], ['csv', 'CSV']]
const FILTERS: [Filter, string][] = [['all', 'All'], ['mcq', 'MCQs'], ['short_answer', 'Short answer'], ['descriptive', 'Descriptive']]

export function Toolbar() {
  const s = useStudio()
  const project = active(s)
  const input = useRef<HTMLInputElement>(null)
  const query = useDeferredValue(s.query) // typing stays instant; the heavy filter render catches up

  const counts = useMemo(() => {
    const qs = (project?.data.chapters ?? []).filter((c) => s.unit === 'all' || String(c.unit_id) === s.unit).flatMap((c) => c.questions)
    return { all: qs.length, mcq: qs.filter((q) => q.type === 'mcq').length, short_answer: qs.filter((q) => q.type === 'short_answer').length, descriptive: qs.filter((q) => q.type === 'descriptive').length }
  }, [project, s.unit])
  const matches = useMemo(() => (query.trim() ? view(project, s.unit, s.filter, query).reduce((n, x) => n + x.qs.length, 0) : null), [project, s.unit, s.filter, query])

  return (
    <div className="toolbar">
      <div className="row">
        <div className="tabs" role="tablist" aria-label="Output format">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={s.tab === id} onClick={() => s.setTab(id)}>{label}</button>
          ))}
        </div>
        <div className="switches">
          <label><input type="checkbox" role="switch" checked={s.showAnswers} onChange={(e) => s.setShowAnswers(e.target.checked)} /><i />Show answers</label>
          <label><input type="checkbox" role="switch" checked={s.edit} onChange={(e) => s.setEdit(e.target.checked)} /><i />Edit mode</label>
        </div>
      </div>
      {s.tab === 'stream' && (
        <div className="row">
          <div className="chips">
            {FILTERS.map(([id, label]) => (
              <button key={id} className="chip" aria-pressed={s.filter === id} onClick={() => s.setFilter(id)}>
                {label} <small>{counts[id]}</small>
              </button>
            ))}
          </div>
          <div className="find">
            <Icon name="search" size={14} />
            <input
              ref={input} type="search" value={s.query} placeholder="Filter this view…" aria-label="Filter questions"
              onChange={(e) => s.setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); s.cycle(e.shiftKey ? -1 : 1) }
                else if (e.key === 'Escape') { e.stopPropagation(); s.setQuery(''); s.clearSelection(); input.current?.blur() }
              }}
            />
            {matches !== null && <small>{matches} match{matches === 1 ? '' : 'es'}</small>}
          </div>
        </div>
      )}
    </div>
  )
}

const CAP = 40000

export function CodeView({ tab }: { tab: Exclude<Tab, 'stream'> }) {
  const project = useStudio(active)
  const say = useStudio((s) => s.say)
  const out = useMemo(() => {
    if (!project) return null
    const { id, data } = project
    // Build only the visible format (the others can be large).
    const make = {
      structured: () => ({ text: JSON.stringify(data, null, 2), name: `${id}_structured.json`, type: 'application/json', title: 'Structured JSON' }),
      flat: () => ({ text: JSON.stringify(flat(data), null, 2), name: `${id}_flat.json`, type: 'application/json', title: 'Flat question array' }),
      markdown: () => ({ text: toMarkdown(data), name: `${id}.md`, type: 'text/markdown', title: 'Markdown' }),
      csv: () => ({ text: toCSV(data), name: `${id}.csv`, type: 'text/csv', title: 'CSV' }),
    }
    return make[tab]()
  }, [project, tab])
  // Diagrams are base64: show a stub in the preview, keep the full text for copy / download.
  // A multi-hundred-KB <pre> takes seconds to lay out, so the preview is capped; Copy / Download stay complete.
  const preview = useMemo(() => {
    const t = out?.text.replace(/data:image\/png;base64,[A-Za-z0-9+/=]{80,}/g, (m) => `${m.slice(0, 30)}…[${m.length >> 10} KB]`)
    return t && t.length > CAP ? `${t.slice(0, CAP)}\n\n… preview truncated — Copy or Download for the full ${(t.length / 1024).toFixed(0)} KB` : t
  }, [out])
  if (!out || preview === undefined) return <p className="empty">No project loaded.</p>

  return (
    <section className="code">
      <header>
        <strong>{out.title}</strong>
        <small>{(out.text.length / 1024).toFixed(0)} KB</small>
        <button className="btn" onClick={() => navigator.clipboard.writeText(out.text).then(() => say(`Copied ${out.title}`), () => say('Clipboard unavailable', true))}>
          <Icon name="copy" size={14} /> Copy
        </button>
        <button className="btn primary" onClick={() => { download(out.name, out.text, out.type); say(`Downloaded ${out.name}`) }}>
          <Icon name="download" size={14} /> Download
        </button>
      </header>
      <pre tabIndex={0}>{preview}</pre>
    </section>
  )
}
