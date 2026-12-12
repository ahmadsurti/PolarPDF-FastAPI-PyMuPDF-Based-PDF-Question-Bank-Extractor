import { useEffect, useRef, useState } from 'react'
import { Dialogs } from './Dialogs'
import { useMarquee, useShortcuts } from './hooks'
import { SelectionBar } from './SelectionBar'
import { Sidebar } from './Sidebar'
import { useShallow } from 'zustand/react/shallow'
import { active, useStudio } from './store'
import { Stream } from './Stream'
import { CodeView, Toolbar } from './Toolbar'
import { Icon } from './ui'

function Header() {
  const s = useStudio()
  const project = active(s)
  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  return (
    <header className="top">
      <button className="ib sm" onClick={s.menu} aria-label="Toggle sidebar" aria-controls="side" aria-expanded={s.mobile ? s.nav : s.side} title="Toggle sidebar (Ctrl+B)"><Icon name="panel" /></button>
      <span className="vsep" />
      <h1 className="ttl">{project?.title ?? 'polarpdf'}</h1>
      <span style={{ flex: 1 }} />
      <button className="srch" onClick={() => s.setDialog('search')} aria-label="Search questions (Ctrl+K)">
        <Icon name="search" size={14} /><kbd>{mac ? '⌘' : 'Ctrl '}K</kbd>
      </button>
      <button className="ib sm" onClick={() => s.setZen(!s.zen)} aria-label={s.zen ? 'Show toolbar' : 'Hide toolbar'} aria-pressed={s.zen} title={`${s.zen ? 'Show' : 'Hide'} toolbar (Ctrl+.)`}><Icon name={s.zen ? 'unfold' : 'fold'} /></button>
      <button className="ib sm" onClick={s.toggleDark} aria-label={s.dark ? 'Switch to light mode' : 'Switch to dark mode'} title="Toggle light / dark"><Icon name={s.dark ? 'sun' : 'moon'} /></button>
      <button className="ib sm" onClick={() => s.setDialog('appearance')} aria-label="Appearance settings" title="Appearance settings"><Icon name="settings" /></button>
    </header>
  )
}

function Studio() {
  const [side, collapse, variant, mobile, nav, tab, toast, zen] = useStudio(useShallow((s) => [s.side, s.collapse, s.variant, s.mobile, s.nav, s.tab, s.toast, s.zen] as const))
  const { init, setNav } = useStudio.getState()
  const scroller = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { init() }, [init])
  useShortcuts()
  useMarquee(scroller, box)
  const collapsed = !mobile && !side

  return (
    <div className={`app${nav ? ' nav-on' : ''}`} data-variant={variant} data-state={collapsed ? 'collapsed' : 'expanded'} data-collapsible={collapse}>
      <a className="skip" href="#main">Skip to content</a>
      <Sidebar />
      <div className="scrim" onClick={() => setNav(false)} />
      <div className="inset">
        <Header />
        <main id="main" className={`page${zen ? ' zen' : ''}`}>
          {!zen && <Toolbar />}
          <div className="scroll" ref={scroller}>
            {tab === 'stream' ? <Stream /> : <CodeView tab={tab} />}
            <SelectionBar />
          </div>
        </main>
      </div>
      <Dialogs />
      <div className="marquee" ref={box} />
      {toast && <div className={`toast${toast.error ? ' error' : ''}`} role={toast.error ? 'alert' : 'status'}>{toast.msg}</div>}
    </div>
  )
}

function Onboarding({ done }: { done: () => void }) {
  const [out, setOut] = useState(false)
  const start = () => { setOut(true); setTimeout(done, 200) }  // fades out, as the original did
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); start() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <div className={`welcome${out ? ' out' : ''}`}>
      <main>
        <div className="name"><img src="/polar-sitting.webp" alt="" /><h1>PolarPDF</h1></div>
        <p>Deterministic offline question bank &amp; exam intelligence studio</p>
        <div className="cta">
          <button className="flow" onClick={start} autoFocus>
            <Icon name="arrow" /><span>Enter Studio</span><Icon name="arrow" />
          </button>
        </div>
        <a className="badge" href="https://codehype.ai/product/polarpdf?utm_source=codehype_badge" target="_blank" rel="noopener noreferrer">
          <img src="https://codehype.ai/badges/polarpdf.svg?variant=find-us&v=20" alt="Featured on CodeHype" width="180" height="65" loading="lazy" />
        </a>
      </main>
      <aside className="traction"><span>a</span><img src="/traction_t_logo.svg" alt="Traction Logo" /><span>Traction product</span></aside>
    </div>
  )
}

export default function App() {
  const [ready, setReady] = useState(() => { try { return localStorage.getItem('polarpdf_onboarded') === 'true' } catch { return true } })
  if (ready) return <Studio />
  return <Onboarding done={() => { try { localStorage.setItem('polarpdf_onboarded', 'true') } catch { /* ignore */ } setReady(true) }} />
}
