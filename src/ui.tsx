import { useEffect, useId, useRef, type ReactNode } from 'react'
import { tokens } from './format'
import { useStudio, type Dialog } from './store'

const PATHS = {
  panel: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 3v18',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3',
  x: 'M6 6l12 12M18 6L6 18',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  settings: 'M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7V20a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  reset: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5',
  upload: 'M12 13v8M8 17l4-4 4 4M20 17.6A5 5 0 0 0 18 8h-1.26A8 8 0 1 0 4 16.3',
  folder: 'M12 10v6M9 13h6M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z',
  bank: 'M10 2v8l3-1 3 1V2M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20',
  layers: 'M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  dot: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  lines: 'M15 12H3M17 18H3M21 6H3',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  filedown: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M12 18v-6M9 15l3 3 3-3',
  filter: 'M3 6h18M7 12h10M10 18h4',
  code: 'M16 18l6-6-6-6M8 6l-6 6 6 6',
  table: 'M12 3v18M3 9h18M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  check: 'M5 12.5l4.5 4.5L19 7',
  bot: 'M12 8V4H8M4 8h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM2 14h2M20 14h2M15 13v2M9 13v2',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
  chevron: 'M6 9l6 6 6-6',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5a.5.5 0 1 0 0 .01',
  fold: 'M8 5l4 4 4-4M8 19l4-4 4 4',
  unfold: 'M8 9l4-4 4 4M8 15l4 4 4-4',
} as const
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  )
}

/** The bear mark. Fill comes from CSS: black on Polar light, the theme primary elsewhere (as in the original). */
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="100 98.5 200 200" role="img" aria-label="polarpdf logo">
      <rect x="122" y="122" width="43" height="29" rx="6" />
      <rect x="235" y="122" width="43" height="29" rx="6" />
      <path d="M160 181Q160 178 164 178H236Q240 178 240 181Q240 184 238 187L208 228Q204 233 204 240V258Q204 263 209 263H224Q230 263 230 269Q230 275 224 275H176Q170 275 170 269Q170 263 176 263H191Q196 263 196 258V240Q196 233 192 228L162 187Q160 184 160 181Z" />
    </svg>
  )
}

/** Native <dialog>: focus trap, Esc and the backdrop come from the platform. */
export function Modal({ name, label, className, children }: { name: Exclude<Dialog, null>; label: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const open = useStudio((s) => s.dialog === name)
  const close = useStudio((s) => s.setDialog)
  useEffect(() => {
    const d = ref.current
    if (!d || open === d.open) return
    if (open) d.showModal()
    else d.close()
  }, [open])
  return (
    <dialog ref={ref} className={className} aria-label={label} onClose={() => close(null)} onClick={(e) => e.target === ref.current && close(null)}>
      {open && children}
    </dialog>
  )
}

/** Dropdown on the native Popover API (top layer, light-dismiss, Esc), positioned beside its trigger. */
export function Menu({ label, trigger, className, side = 'bottom', wide, disabled, children }: {
  label: string; trigger: ReactNode; className: string; side?: 'bottom' | 'right'; wide?: boolean; disabled?: boolean; children: ReactNode
}) {
  const id = useId()
  const btn = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const place = () => {
    const b = btn.current!.getBoundingClientRect(), p = pop.current!
    p.style.minWidth = side === 'bottom' ? `${b.width}px` : ''
    const left = side === 'right' ? b.right + 6 : b.left
    const top = side === 'right' ? b.top : b.bottom + 6
    p.style.left = `${Math.max(8, Math.min(left, innerWidth - p.offsetWidth - 8))}px`
    p.style.top = `${top + p.offsetHeight > innerHeight - 8 ? Math.max(8, side === 'right' ? innerHeight - p.offsetHeight - 8 : b.top - p.offsetHeight - 6) : top}px`
  }
  return (
    <>
      <button ref={btn} type="button" className={className} popoverTarget={id} aria-label={label} aria-haspopup="menu" disabled={disabled} title={label}>{trigger}</button>
      <div ref={pop} id={id} popover="auto" role="menu" className={`pop${wide ? ' wide' : ''}`} onToggle={(e) => (e.nativeEvent as ToggleEvent).newState === 'open' && place()} onClick={(e) => (e.target as Element).closest('button') && pop.current?.hidePopover()}>
        {children}
      </div>
    </>
  )
}

/** Upload control (drop target + click-to-browse) used by the sidebar. */
export function Importer() {
  const busy = useStudio((s) => s.busy)
  const importFile = useStudio((s) => s.importFile)
  const pick = (f?: File | null) => f && importFile(f)
  return (
    <label
      className="drop"
      aria-busy={busy}
      onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('over') }}
      onDragLeave={(e) => e.currentTarget.classList.remove('over')}
      onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('over'); pick(e.dataTransfer.files[0]) }}
    >
      <input type="file" accept=".pdf,.json" hidden disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
      <Icon name={busy ? 'upload' : 'folder'} />
      <strong>{busy ? 'Extracting PDF… please wait' : 'Drop PDF or JSON here'}</strong>
      {!busy && <span>or click to browse files</span>}
    </label>
  )
}

// ^{2} and _{i} come from the extractor; bare ^2, ^n and ^(n+1) are what older PDFs and JSON files carry.
const MATH = /[\^_]\{[^{}]*\}|\^(?:\([^()]*\)|\d+|[A-Za-z](?![A-Za-z]))/g
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Question text: real superscripts / subscripts / roots, search matches wrapped in <mark>. */
export function Rich({ text: raw, query = '' }: { text: string; query?: string }) {
  if (!raw) return null
  const text = raw.replace(/(?<![A-Za-z])sqrt(?=\()/g, '√')
  const toks = tokens(query)
  const re = toks.length ? new RegExp(`(${toks.map(esc).join('|')})`, 'gi') : null
  const mark = (s: string, k: string) => (re ? s.split(re).map((p, i) => (i % 2 ? <mark key={`${k}${i}`}>{p}</mark> : p)) : [s])
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(MATH)) {
    out.push(...mark(text.slice(last, m.index), `t${last}`))
    const body = m[0].slice(1).replace(/^[{(]|[})]$/g, '')
    out.push(m[0][0] === '_' ? <sub key={`m${last}`}>{mark(body, `s${last}`)}</sub> : <sup key={`m${last}`}>{mark(body, `s${last}`)}</sup>)
    last = m.index + m[0].length
  }
  return <>{out}{mark(text.slice(last), 'end')}</>
}
