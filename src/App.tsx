import { useEffect, useRef, useState } from 'react'
import { Dialogs } from './Dialogs'
import { useMarquee, useShortcuts } from './hooks'
import { SelectionBar } from './SelectionBar'
import { Sidebar } from './Sidebar'
import { active, THEMES, useStudio } from './store'
import { Stream } from './Stream'
import { CodeView, Toolbar } from './Toolbar'
import { Icon, Logo } from './ui'

function Header() {
  const s = useStudio()
  const project = active(s)
  const unit = project?.data.chapters.find((c) => String(c.unit_id) === s.unit)
  return (
    <header className="top">
      <button className="icon" onClick={s.menu} aria-label="Toggle menu" aria-controls="side" aria-expanded={s.nav || s.side} title="Toggle sidebar (Ctrl+B)"><Icon name="menu" /></button>
      <nav aria-label="Breadcrumb" className="crumbs">
        <ol>
          <li>{unit ? <button onClick={() => s.setUnit('all')} title="Back to all chapters">{project?.title}</button> : <span aria-current="page">{project?.title ?? 'polarpdf'}</span>}</li>
          {unit && <li><span aria-current="page">{unit.unit_title}</span></li>}
        </ol>
      </nav>
      <button className="btn find-btn" onClick={() => s.setDialog('search')} aria-label="Search all banks (Ctrl+K)">
        <Icon name="search" size={14} /><span>Search</span><kbd>Ctrl K</kbd>
      </button>
      <button className="icon" onClick={() => s.setTheme(THEMES[(THEMES.indexOf(s.theme as (typeof THEMES)[number]) + 1) % THEMES.length]!)} aria-label={`Colour theme: ${s.theme}. Click for the next one`} title={`Theme: ${s.theme}`}><span className="swatch" /></button>
      <button className="icon" onClick={s.toggleDark} aria-label={s.dark ? 'Switch to light mode' : 'Switch to dark mode'}><Icon name={s.dark ? 'sun' : 'moon'} /></button>
    </header>
  )
}

function Studio() {
  const side = useStudio((s) => s.side)
  const nav = useStudio((s) => s.nav)
  const tab = useStudio((s) => s.tab)
  const toast = useStudio((s) => s.toast)
  const hasProject = useStudio((s) => !!active(s))
  const { init, setNav } = useStudio.getState()
  const scroller = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { init() }, [init])
  useShortcuts()
  useMarquee(scroller, box)

  return (
    <div className={`app${side ? '' : ' side-off'}${nav ? ' nav-on' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <Sidebar />
      <div className="scrim" onClick={() => setNav(false)} />
      <div className="main" ref={scroller}>
        <Header />
        <main id="main">
          {hasProject && <Toolbar />}
          {tab === 'stream' ? <Stream /> : <CodeView tab={tab} />}
          <SelectionBar />
        </main>
      </div>
      <Dialogs />
      <div className="marquee" ref={box} />
      {toast && <div className={`toast${toast.error ? ' error' : ''}`} role={toast.error ? 'alert' : 'status'}>{toast.msg}</div>}
    </div>
  )
}

function Onboarding({ done }: { done: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Enter' && done()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [done])
  return (
    <div className="welcome">
      <main>
        <Logo size={72} />
        <h1>PolarPDF</h1>
        <p>Deterministic offline question bank &amp; exam intelligence studio</p>
        <button className="btn primary big" onClick={done} autoFocus>Enter studio <Icon name="arrow" /></button>
        <a href="https://codehype.ai/product/polarpdf?utm_source=codehype_badge" target="_blank" rel="noopener noreferrer">
          <img src="https://codehype.ai/badges/polarpdf.svg?variant=find-us&v=20" alt="Featured on CodeHype" width="180" height="65" loading="lazy" />
        </a>
      </main>
      <aside className="traction"><img src="/traction_t_logo.svg" alt="Traction" /><span>a Traction product</span></aside>
    </div>
  )
}

export default function App() {
  const [ready, setReady] = useState(() => { try { return localStorage.getItem('polarpdf_onboarded') === 'true' } catch { return true } })
  if (ready) return <Studio />
  return <Onboarding done={() => { try { localStorage.setItem('polarpdf_onboarded', 'true') } catch { /* ignore */ } setReady(true) }} />
}
