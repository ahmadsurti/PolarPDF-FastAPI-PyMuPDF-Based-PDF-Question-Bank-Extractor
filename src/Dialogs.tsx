import { useMemo, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { searchAll } from './format'
import { active, useStudio } from './store'
import { Icon, Modal } from './ui'

function Search() {
  const projects = useStudio((s) => s.projects)
  const go = useStudio((s) => s.go)
  const [query, setQuery] = useState('')
  const [i, setI] = useState(0)
  const hits = useMemo(() => searchAll(projects, query), [projects, query])
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setI((n) => (hits.length ? (n + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length : 0))
    } else if (e.key === 'Enter' && hits[i]) go(hits[i]!)
  }
  return (
    <div className="search" onKeyDown={key}>
      <label>
        <Icon name="search" />
        <input autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setI(0) }} placeholder="Search every bank: questions, options, keys…" aria-label="Search all question banks" />
        <kbd>Esc</kbd>
      </label>
      <ul role="listbox">
        {!query.trim() && <li className="empty">Type to search across all banks and chapters.</li>}
        {query.trim() && !hits.length && <li className="empty">No results for “{query}”.</li>}
        {hits.map((h, n) => (
          <li key={`${h.project.id}/${h.q.unit_number}.${h.q.sr_no}`} role="option" aria-selected={n === i} ref={(el) => { if (n === i) el?.scrollIntoView({ block: 'nearest' }) }} onClick={() => go(h)}>
            <small>{h.project.title} • {h.chapter.unit_title}<b>Q{h.q.sr_no}</b></small>
            <span>{h.q.question}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Form({ title, children, onSubmit }: { title: string; children: ReactNode; onSubmit: (e: FormEvent<HTMLFormElement>) => void }) {
  const close = useStudio((s) => s.setDialog)
  return (
    <form className="panel" onSubmit={onSubmit}>
      <h2>{title}</h2>
      {children}
      <div className="actions">
        <button type="button" className="btn" onClick={() => close(null)}>Cancel</button>
        <button className="btn primary">{title.startsWith('Delete') ? 'Delete' : 'Save'}</button>
      </div>
    </form>
  )
}

export function Dialogs() {
  const project = useStudio(active)
  const { rename, remove, setDialog } = useStudio.getState()
  const done = (e: FormEvent<HTMLFormElement>, fn: () => void) => { e.preventDefault(); fn(); setDialog(null) }
  return (
    <>
      <Modal name="search" label="Search"><Search /></Modal>
      <Modal name="rename" label="Rename project">
        <Form title="Rename project" onSubmit={(e) => done(e, () => rename(String(new FormData(e.currentTarget).get('title'))))}>
          <input name="title" autoFocus required defaultValue={project?.title} onFocus={(e) => e.target.select()} aria-label="Project name" />
        </Form>
      </Modal>
      <Modal name="delete" label="Delete project">
        <Form title="Delete project" onSubmit={(e) => done(e, remove)}>
          <p>Delete “{project?.title}” and all its questions from this browser? This cannot be undone.</p>
        </Form>
      </Modal>
    </>
  )
}
