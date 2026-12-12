import { useDeferredValue, useMemo, useRef } from 'react'
import { download, flat, toCSV, toMarkdown, view } from './format'
import { active, useStudio } from './store'
import { Icon, type IconName } from './ui'
import type { Filter, Tab } from './types'

const TABS: [Tab, string, IconName][] = [['stream', 'Stream', 'layers'], ['structured', 'Structured JSON', 'code'], ['flat', 'Flat JSON', 'code'], ['markdown', 'Markdown', 'lines'], ['csv', 'CSV', 'table']]
const FILTERS: [Filter, string][] = [['all', 'All'], ['mcq', 'MCQs'], ['short_answer', 'Short Answer'], ['descriptive', 'Descriptive']]

export function Toolbar() {
  const s = useStudio()
  const project = active(s)
  const input = useRef<HTMLInputElement>(null)
  const n = Object.keys(s.quiz).length
  const query = useDeferredValue(s.query) // typing stays instant; the heavy filter render catches up

  const counts = useMemo(() => {
    const qs = (project?.data.chapters ?? []).filter((c) => s.unit === 'all' || String(c.unit_id) === s.unit).flatMap((c) => c.questions)
    return { all: qs.length, mcq: qs.filter((q) => q.type === 'mcq').length, short_answer: qs.filter((q) => q.type === 'short_answer').length, descriptive: qs.filter((q) => q.type === 'descriptive').length }
  }, [project, s.unit])
  const matches = useMemo(() => (query.trim() ? view(project, s.unit, s.filter, query).reduce((n, x) => n + x.qs.length, 0) : null), [project, s.unit, s.filter, query])
  const clear = () => { s.setQuery(''); s.clearSelection(); input.current?.focus() }

  return (
    <div className="toolbar">
      <div className="row">
        <div className="tabs" role="tablist" aria-label="Output format">
          {TABS.map(([id, label, icon]) => (
            <button key={id} role="tab" aria-selected={s.tab === id} onClick={() => s.setTab(id)}><Icon name={icon} size={14} />{label}</button>
          ))}
        </div>
        <div className="switches">
          <label><span>Show Answers</span><span className="sw"><input type="checkbox" role="switch" checked={s.showAnswers} onChange={(e) => s.setShowAnswers(e.target.checked)} /><i /></span></label>
          <hr />
          <label><span>My Picks</span><span className="sw"><input type="checkbox" role="switch" checked={s.picks} onChange={(e) => s.setPicks(e.target.checked)} /><i /></span></label>
          {n > 0 && <button className="ib sm" onClick={s.clearPicks} aria-label={`Clear my ${n} answers`} title={`Clear my ${n} answer${n === 1 ? '' : 's'}`}><Icon name="reset" size={14} /></button>}
          <hr />
          <label><span>Edit Mode</span><span className="sw"><input type="checkbox" role="switch" checked={s.edit} onChange={(e) => s.setEdit(e.target.checked)} /><i /></span></label>
        </div>
      </div>
      {s.tab === 'stream' && (
        <div className="row">
          <div className="chips">
            {FILTERS.map(([id, label]) => (
              <button key={id} className="chip" aria-pressed={s.filter === id} onClick={() => s.setFilter(id)}>
                {label}<small>{counts[id]}</small>
              </button>
            ))}
          </div>
          <div className="find">
            <Icon name="search" size={14} />
            <input
              ref={input} type="text" value={s.query} placeholder="Filter current view…" aria-label="Filter questions"
              onChange={(e) => s.setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); s.cycle(e.shiftKey ? -1 : 1) }
                else if (e.key === 'Escape') { e.stopPropagation(); s.setQuery(''); s.clearSelection(); input.current?.blur() }
              }}
            />
            {s.query && (
              <div>
                {matches !== null && <small>{matches ? `${matches}` : '0 matches'}</small>}
                <button onClick={clear} aria-label="Clear search" title="Clear search (Esc)"><Icon name="x" size={12} /></button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const FORMATS = {
  structured: (id: string, data: Parameters<typeof flat>[0]) => ({ text: JSON.stringify(data, null, 2), name: `${id}_structured.json`, type: 'application/json', title: 'Structured JSON Representation' }),
  flat: (id: string, data: Parameters<typeof flat>[0]) => ({ text: JSON.stringify(flat(data), null, 2), name: `${id}_flat.json`, type: 'application/json', title: 'Flat Question Array (Denormalized)' }),
  markdown: (id: string, data: Parameters<typeof flat>[0]) => ({ text: toMarkdown(data), name: `${id}.md`, type: 'text/markdown', title: 'Markdown Documentation Export' }),
  csv: (id: string, data: Parameters<typeof flat>[0]) => ({ text: toCSV(data), name: `${id}.csv`, type: 'text/csv', title: 'Comma Separated Values (CSV)' }),
}
const CAP = 40000

export function CodeView({ tab }: { tab: Exclude<Tab, 'stream'> }) {
  const project = useStudio(active)
  const say = useStudio((s) => s.say)
  // Build only the visible format (the others can be large).
  const out = useMemo(() => (project ? FORMATS[tab](project.id, project.data) : null), [project, tab])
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
        <small>({out.text.length.toLocaleString()} bytes)</small>
        <button className="btn" onClick={() => navigator.clipboard.writeText(out.text).then(() => say(`Copied ${tab.toUpperCase()} to clipboard`), () => say('Clipboard unavailable', true))}>
          <Icon name="copy" size={14} /> Copy
        </button>
        <button className="btn primary" onClick={() => { download(out.name, out.text, out.type); say(`Downloaded ${out.name}`) }}>
          <Icon name="download" size={14} /> Export File
        </button>
      </header>
      <pre tabIndex={0}>{preview}</pre>
    </section>
  )
}
