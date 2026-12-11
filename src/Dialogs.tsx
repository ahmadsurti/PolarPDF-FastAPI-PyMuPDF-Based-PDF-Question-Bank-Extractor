import { useMemo, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { searchAll } from './format'
import { active, useStudio, type Collapse, type Variant } from './store'
import { Icon, Modal, Rich } from './ui'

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
            <span><Rich text={h.q.question} query={query} /></span>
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
      <h2 className={title.startsWith('Delete') ? 'bad' : ''}>{title}</h2>
      {children}
      <div className="actions">
        <button type="button" className="btn" onClick={() => close(null)}>Cancel</button>
        <button className={`btn ${title.startsWith('Delete') ? 'danger' : 'solid'}`}>{title.startsWith('Delete') ? 'Delete' : 'Save'}</button>
      </div>
    </form>
  )
}

const THEME_CARDS: [string, string, string, string, string][] = [
  ['polar', 'Polar', 'Inter · studio monochrome', 'oklch(1 0 0)', 'oklch(.5555 0 0)'],
  ['forest', 'Forest', 'Outfit · emerald accent', 'oklch(.9911 0 0)', 'oklch(.48 .16 155)'],
  ['parchment', 'Parchment', 'Warm slate · violet accent', 'oklch(.923 .003 48.72)', 'oklch(.585 .204 277.12)'],
]
const SIDEBARS: [Variant, string, string][] = [['inset', 'Inset', 'Rounded'], ['sidebar', 'Sidebar', 'Full'], ['floating', 'Float', 'Elevated']]
const LAYOUTS: ['default' | Collapse, string, string][] = [['default', 'Default', 'Expanded'], ['icon', 'Compact', 'Icons'], ['offcanvas', 'Hidden', 'Full width']]

function Section({ title, dirty, reset, className, children }: { title: string; dirty: boolean; reset: () => void; className?: string; children: ReactNode }) {
  return (
    <section className={`sec ${className ?? ''}`}>
      <h3>{title}{dirty && <button type="button" onClick={reset}><Icon name="reset" size={12} /> Reset</button>}</h3>
      {children}
    </section>
  )
}

function Choice<T extends string>({ name, value, checked, set, children }: { name: string; value: T; checked: boolean; set: (v: T) => void; children: ReactNode }) {
  return <label className="choice"><input type="radio" name={name} checked={checked} onChange={() => set(value)} />{children}</label>
}

function Appearance() {
  const s = useStudio()
  const mode = s.side ? 'default' : s.collapse
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <header>
        <h2>Appearance</h2>
        <p>Colour theme, card effects, sidebar style, and layout settings.</p>
        <button type="button" className="ib" onClick={() => s.setDialog(null)} aria-label="Close"><Icon name="x" /></button>
      </header>
      <div className="body">
        <Section title="Colour Theme" dirty={s.theme !== 'polar'} reset={() => s.setTheme('polar')}>
          <div className="grid2">
            {THEME_CARDS.map(([id, name, sub, bg, accent]) => (
              <label key={id} className="choice theme" style={{ '--bg-c': bg, '--accent-c': accent } as CSSProperties}>
                <input type="radio" name="theme" checked={s.theme === id} onChange={() => s.setTheme(id)} />
                <span className="sample"><i /><u /><u /></span>
                <b>{name}</b><small>{sub}</small>
              </label>
            ))}
          </div>
        </Section>
        <Section title="Dashboard Cards" dirty={!s.glow} reset={() => s.setGlow(true)}>
          <div className="cardbox">
            <label htmlFor="glow">Card Gradients<small>Atmospheric glow &amp; dot matrix backdrop</small></label>
            <span className="sw"><input id="glow" type="checkbox" role="switch" checked={s.glow} onChange={(e) => s.setGlow(e.target.checked)} /><i /></span>
          </div>
        </Section>
        <Section title="Sidebar Style" className="hide-sm" dirty={s.variant !== 'inset'} reset={() => s.setVariant('inset')}>
          <div className="grid3">
            {SIDEBARS.map(([id, name, sub]) => <Choice key={id} name="variant" value={id} checked={s.variant === id} set={s.setVariant}><b>{name}</b><small>{sub}</small></Choice>)}
          </div>
        </Section>
        <Section title="Layout Mode" className="hide-sm" dirty={mode !== 'default'} reset={() => s.setLayout('default')}>
          <div className="grid3">
            {LAYOUTS.map(([id, name, sub]) => <Choice key={id} name="layout" value={id} checked={mode === id} set={s.setLayout}><b>{name}</b><small>{sub}</small></Choice>)}
          </div>
        </Section>
      </div>
      <footer><button type="button" className="btn" onClick={s.resetLook}><Icon name="reset" size={14} /> Reset to defaults</button></footer>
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
      <Modal name="appearance" label="Appearance" className="sheet"><Appearance /></Modal>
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
