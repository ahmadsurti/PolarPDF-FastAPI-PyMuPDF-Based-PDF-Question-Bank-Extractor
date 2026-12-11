import { active, useStudio } from './store'
import { Icon, Importer, Logo, Menu, type IconName } from './ui'
import type { Filter } from './types'

const TYPES: [Filter, string, string, IconName, string][] = [
  ['all', 'Total', 'total_questions', 'layers', 'All questions'], ['mcq', 'MCQs', 'total_mcqs', 'dot', 'MCQs'],
  ['short_answer', 'Short Ans', 'total_short_answers', 'lines', 'Short answers'], ['descriptive', 'Descriptive', 'total_descriptive', 'file', 'Descriptive'],
]

export function Sidebar() {
  const s = useStudio()
  const project = active(s)
  const meta = project?.data.metadata ?? {}
  const chapters = project?.data.chapters ?? []
  const rail = !s.mobile && !s.side && s.collapse === 'icon'

  const banks = s.projects.map((p) => (
    <button key={p.id} role="menuitemradio" aria-checked={p.id === s.activeId} onClick={() => s.open(p.id)} title={p.title}>{p.title}</button>
  ))
  const units = (
    <>
      <button role="menuitemradio" aria-checked={s.unit === 'all'} onClick={() => s.setUnit('all')}><i>ALL</i>All Chapters<small>{meta.total_questions ?? 0}</small></button>
      {chapters.map((c, i) => (
        <button key={c.unit_id} role="menuitemradio" aria-checked={s.unit === String(c.unit_id)} onClick={() => s.setUnit(String(c.unit_id))}>
          <i>{String(i + 1).padStart(2, '0')}</i>{c.unit_title}<small>{c.questions.length}</small>
        </button>
      ))}
    </>
  )

  return (
    <aside className="side" id="side" aria-label="Question banks">
      <div className="side-in">
        <div className="side-head">
          <div className="brand" title="polarpdf"><Logo size={20} /><div><b>polarpdf</b><small>Offline Question Bank</small></div></div>
          <button className="ib sm close" onClick={() => s.setNav(false)} aria-label="Close menu"><Icon name="x" /></button>
        </div>

        {rail ? (
          <div className="rail">
            <Menu label={`Bank: ${project?.title ?? 'none'}. Click to switch`} className="rb bank" side="right" trigger={<Icon name="bank" />}>{banks}</Menu>
            <hr />
            {TYPES.map(([id, , key, icon, tip]) => (
              <button key={id} className="rb" aria-pressed={s.filter === id} onClick={() => s.setFilter(id)} title={`${tip} (${meta[key] ?? 0})`} aria-label={`${tip} (${meta[key] ?? 0})`}><Icon name={icon} /></button>
            ))}
            <hr />
            <Menu label={`Chapters & units (${chapters.length})`} className="rb" side="right" trigger={<Icon name="filter" />}>{units}</Menu>
            <label className="rb up" title="Import PDF / JSON" aria-label="Import PDF or JSON">
              <input type="file" accept=".pdf,.json" hidden disabled={s.busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) s.importFile(f); e.target.value = '' }} />
              <Icon name="upload" />
            </label>
          </div>
        ) : (
          <div className="sc">
            <div className="fld">
              <span className="lbl">Active Question Bank</span>
              <div className="pick">
                <Menu label="Active question bank" className="sel" disabled={!s.projects.length || s.busy} trigger={<><span>{project?.title ?? 'No Question Bank'}</span><Icon name="chevron" size={14} /></>}>{banks}</Menu>
                <button className="sq" disabled={!project || s.busy} onClick={() => s.setDialog('rename')} aria-label="Rename active project" title="Rename active project"><Icon name="edit" size={14} /></button>
                <button className="sq danger" disabled={!project || s.busy} onClick={() => s.setDialog('delete')} aria-label="Delete active project" title="Delete active project"><Icon name="trash" size={14} /></button>
              </div>
            </div>

            <div className="fld">
              <span className="lbl">Filter by Type</span>
              <div className="tiles">
                {TYPES.map(([id, label, key, icon]) => (
                  <button key={id} aria-pressed={s.filter === id} onClick={() => s.setFilter(id)}>
                    <span><Icon name={icon} size={12} />{label}</span><b>{meta[key] ?? 0}</b>
                  </button>
                ))}
              </div>
            </div>

            <div className="fld">
              <span className="lbl">Chapters &amp; Units</span>
              <nav className="units" aria-label="Chapters">
                <button aria-current={s.unit === 'all'} onClick={() => s.setUnit('all')}><span><b>ALL</b><em>All Chapters</em></span><small>{meta.total_questions ?? 0}</small></button>
                {chapters.map((c, i) => (
                  <button key={c.unit_id} aria-current={s.unit === String(c.unit_id)} onClick={() => s.setUnit(String(c.unit_id))}>
                    <span><b>{String(i + 1).padStart(2, '0')}</b><em title={c.unit_title}>{c.unit_title}</em></span><small>{c.questions.length}</small>
                  </button>
                ))}
              </nav>
            </div>

            <Importer />
          </div>
        )}
      </div>
    </aside>
  )
}
