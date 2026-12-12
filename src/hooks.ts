import { useEffect, type RefObject } from 'react'
import { copySelected } from './clipboard'
import { useStudio } from './store'

const blur = () => (document.activeElement as HTMLElement | null)?.blur()

/** Global shortcuts. Registered once; state is read through getState() so it never goes stale. */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return // dialogs own their keys (Esc closes natively)
      const s = useStudio.getState()
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()

      if (e.key === 'Escape') {
        if (s.nav) s.setNav(false)
        else if (s.edit) { blur(); s.setEdit(false); s.say('Edit mode exited') }
        else if (s.query) { s.setQuery(''); s.clearSelection(); blur() }
        else s.clearSelection()
      } else if (mod && k === 'k') { e.preventDefault(); blur(); s.setDialog('search') }
      else if (mod && k === '.') { e.preventDefault(); s.setZen(!s.zen) }
      else if (mod && k === 'b') { e.preventDefault(); s.menu() }
      else if (mod && k === 'e') { e.preventDefault(); s.setEdit(!s.edit); s.say(s.edit ? 'Edit mode disabled' : 'Edit mode enabled (Esc to exit)') }
      else {
        const t = e.target as HTMLElement
        if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || s.tab !== 'stream') return
        if (e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); s.move(e.key === 'ArrowDown' ? 1 : -1) }
        else if (e.key === 'Enter' && s.query) { e.preventDefault(); s.cycle(e.shiftKey ? -1 : 1) }
        else if (mod && k === 'a') { e.preventDefault(); s.selectAll() }
        else if (mod && k === 'c' && s.sel.size && !getSelection()?.toString()) { e.preventDefault(); copySelected() } // keep native copy for highlighted text
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** Rubber-band selection with the mouse; touch uses tap-to-multi-select instead. */
export function useMarquee(scroller: RefObject<HTMLElement | null>, box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = scroller.current, el = box.current
    if (!root || !el || !matchMedia('(pointer: fine)').matches) return
    let from: { x: number; y: number } | null = null
    let at = { x: 0, y: 0 }
    let raf = 0

    const update = () => {
      if (!from) return
      const [x, y, w, h] = [Math.min(from.x, at.x), Math.min(from.y, at.y), Math.abs(at.x - from.x), Math.abs(at.y - from.y)]
      Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
      const hit = [...root.querySelectorAll<HTMLElement>('.card')].filter((c) => {
        const r = c.getBoundingClientRect()
        return r.right >= x && r.left <= x + w && r.bottom >= y && r.top <= y + h
      })
      const s = useStudio.getState()
      const fresh = hit.map((c) => c.dataset.id!).filter((id) => !s.sel.has(id))
      if (fresh.length) s.addToSelection(fresh)
    }
    const tick = () => { // scroll while the pointer sits near the top/bottom edge
      if (!from) return
      const r = root.getBoundingClientRect()
      const edge = 70
      root.scrollTop += at.y > r.bottom - edge ? Math.ceil(18 * Math.min(1, (at.y - r.bottom + edge) / edge)) : at.y < r.top + edge ? -Math.ceil(18 * Math.min(1, (r.top + edge - at.y) / edge)) : 0
      update()
      raf = requestAnimationFrame(tick)
    }
    const down = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      const overScrollbar = e.clientX >= root.getBoundingClientRect().left + root.clientWidth
      if (e.button || overScrollbar || !t.closest('main') || t.closest('.toolbar, .bar, button, input, select, textarea, a, label, [contenteditable]') || (t.closest('.card') && !e.shiftKey)) return
      from = at = { x: e.clientX, y: e.clientY }
      e.preventDefault()
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey) useStudio.getState().clearSelection()
      el.style.display = 'block'
      raf = requestAnimationFrame(tick)
    }
    const move = (e: MouseEvent) => { at = { x: e.clientX, y: e.clientY } }
    const up = () => { from = null; cancelAnimationFrame(raf); el.style.display = 'none' }

    root.addEventListener('mousedown', down)
    window.addEventListener('mousemove', move, { passive: true })
    window.addEventListener('mouseup', up)
    return () => { root.removeEventListener('mousedown', down); window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); up() }
  }, [scroller, box])
}
