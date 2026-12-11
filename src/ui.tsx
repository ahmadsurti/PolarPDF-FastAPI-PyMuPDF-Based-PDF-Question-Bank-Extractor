import { useEffect, useRef, type ReactNode } from 'react'
import { useStudio, type Dialog } from './store'

const PATHS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3',
  x: 'M6 6l12 12M18 6L6 18',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  check: 'M5 12.5l4.5 4.5L19 7',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
  chevron: 'M6 9l6 6 6-6',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5a.5.5 0 1 0 0 .01',
} as const

export function Icon({ name, size = 16 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  )
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="100 98.5 200 200" role="img" aria-label="polarpdf logo">
      <rect x="122" y="122" width="43" height="29" rx="6" />
      <rect x="235" y="122" width="43" height="29" rx="6" />
      <path d="M160 181Q160 178 164 178H236Q240 178 240 181Q240 184 238 187L208 228Q204 233 204 240V258Q204 263 209 263H224Q230 263 230 269Q230 275 224 275H176Q170 275 170 269Q170 263 176 263H191Q196 263 196 258V240Q196 233 192 228L162 187Q160 184 160 181Z" />
    </svg>
  )
}

/** Native <dialog>: focus trap, Esc and the backdrop come from the platform. */
export function Modal({ name, label, children }: { name: Exclude<Dialog, null>; label: string; children: ReactNode }) {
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
    <dialog ref={ref} aria-label={label} onClose={() => close(null)} onClick={(e) => e.target === ref.current && close(null)}>
      {open && children}
    </dialog>
  )
}

/** Upload control used by the sidebar and the empty state (drop target + click-to-browse). */
export function Importer({ compact }: { compact?: boolean }) {
  const busy = useStudio((s) => s.busy)
  const importFile = useStudio((s) => s.importFile)
  const pick = (f?: File | null) => f && importFile(f)
  return (
    <label
      className={`drop${compact ? ' compact' : ''}`}
      aria-busy={busy}
      onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('over') }}
      onDragLeave={(e) => e.currentTarget.classList.remove('over')}
      onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('over'); pick(e.dataTransfer.files[0]) }}
    >
      <input type="file" accept=".pdf,.json" hidden disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
      <Icon name="upload" size={compact ? 16 : 22} />
      <strong>{busy ? 'Extracting… please wait' : 'Drop a PDF or JSON here'}</strong>
      {!busy && <span>or tap to browse</span>}
    </label>
  )
}
