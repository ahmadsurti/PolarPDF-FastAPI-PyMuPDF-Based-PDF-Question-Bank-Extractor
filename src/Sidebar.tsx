import { active, useStudio } from './store'
import { Icon, Importer, Logo } from './ui'
import type { Filter } from './types'

const TYPES: [Filter, string, string][] = [
  ['all', 'Total', 'total_questions'], ['mcq', 'MCQs', 'total_mcqs'],
  ['short_answer', 'Short ans.', 'total_short_answers'], ['descriptive', 'Descriptive', 'total_descriptive'],
]

export function Sidebar() {
  const s = useStudio()
  const project = active(s)
  const meta = project?.data.metadata ?? {}

  return (
    <aside className="side" id="side" aria-label="Question banks">
      <div className="brand"><Logo /><div><b>polarpdf</b><small>Offline question bank</small></div>
        <button className="icon close" onClick={() => s.setNav(false)} aria-label="Close menu"><Icon name="x" /></button>
      </div>

      <section>
        <h4>Question bank</h4>
        <div className="pick">
          <select value={s.activeId ?? ''} onChange={(e) => s.open(e.target.value)} disabled={!s.projects.length || s.busy} aria-label="Active question bank">
            {!s.projects.length && <option value="">No question bank</option>}
            {s.projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <button className="icon" disabled={!project || s.busy} onClick={() => s.setDialog('rename')} aria-label="Rename bank" title="Rename"><Icon name="edit" /></button>
          <button className="icon danger" disabled={!project || s.busy} onClick={() => s.setDialog('delete')} aria-label="Delete bank" title="Delete"><Icon name="trash" /></button>
        </div>
      </section>

      <section>
        <h4>Filter by type</h4>
        <div className="tiles">
          {TYPES.map(([id, label, key]) => (
            <button key={id} aria-pressed={s.filter === id} onClick={() => s.setFilter(id)}>
              <small>{label}</small><b>{meta[key] ?? 0}</b>
            </button>
          ))}
        </div>
      </section>

      <section className="grow">
        <h4>Chapters &amp; units</h4>
        <nav className="units" aria-label="Chapters">
          <button aria-current={s.unit === 'all'} onClick={() => s.setUnit('all')}><i>ALL</i><span>All chapters</span><small>{meta.total_questions ?? 0}</small></button>
          {project?.data.chapters.map((c, i) => (
            <button key={c.unit_id} aria-current={s.unit === String(c.unit_id)} onClick={() => s.setUnit(String(c.unit_id))}>
              <i>{String(i + 1).padStart(2, '0')}</i><span title={c.unit_title}>{c.unit_title}</span><small>{c.questions.length}</small>
            </button>
          ))}
        </nav>
      </section>

      <Importer compact />
    </aside>
  )
}
