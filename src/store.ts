import { create } from 'zustand'
import { db } from './db'
import { flat, qid, recount, view, type Hit } from './format'
import type { Filter, Project, ProjectData, Question, Tab } from './types'

const store = {
  get: (k: string, fallback = '') => { try { return localStorage.getItem('qs-' + k) ?? fallback } catch { return fallback } },
  set: (k: string, v: string) => { try { localStorage.setItem('qs-' + k, v) } catch { /* private mode: prefs just won't persist */ } },
  del: (k: string) => { try { localStorage.removeItem('qs-' + k) } catch { /* ditto */ } },
}
export const THEMES = ['polar', 'forest', 'parchment'] as const
export type Dialog = 'search' | 'rename' | 'delete' | 'appearance' | null
export type Variant = 'inset' | 'sidebar' | 'floating'
export type Collapse = 'icon' | 'offcanvas'
const pick = <T extends string>(v: string, ok: readonly T[], d: T): T => (ok as readonly string[]).includes(v) ? (v as T) : d
const CHROME: Record<string, [string, string]> = { polar: ['#ffffff', '#141414'], forest: ['#f3f8f3', '#1a2416'], parchment: ['#ece8e0', '#1c1610'] }

interface S {
  projects: Project[]; activeId: string | null; unit: string; filter: Filter; tab: Tab; query: string
  showAnswers: boolean; picks: boolean; zen: boolean; edit: boolean
  sel: Set<string>; anchor: string | null; focus: string | null
  revealed: Set<string>; quiz: Record<string, string>
  loading: boolean; busy: boolean; toast: { msg: string; error?: boolean } | null
  dialog: Dialog; nav: boolean; side: boolean; theme: string; dark: boolean
  variant: Variant; collapse: Collapse; mobile: boolean

  init(): Promise<void>
  say(msg: string, error?: boolean): void
  open(id: string): void
  setUnit(u: string): void
  setFilter(f: Filter): void
  setTab(t: Tab): void
  setQuery(q: string): void
  setShowAnswers(v: boolean): void
  setPicks(v: boolean): void
  clearPicks(): void
  setZen(v: boolean): void
  setEdit(v: boolean): void
  setDialog(d: Dialog): void
  setNav(v: boolean): void
  menu(): void
  setVariant(v: Variant): void
  setLayout(mode: 'default' | Collapse): void
  resetLook(): void
  setTheme(name: string): void
  toggleDark(): void
  click(id: string, multi: boolean, range: boolean): void
  addToSelection(ids: string[]): void
  clearSelection(): void
  selectAll(): void
  move(dir: 1 | -1): void
  cycle(dir: 1 | -1): void
  answer(id: string, letter: string): void
  reveal(id: string): void
  hide(id: string): void
  retry(id: string): void
  patch(id: string, change: (q: Question) => Partial<Question>, msg: string): void
  rename(title: string): void
  remove(): void
  importFile(file: File): Promise<void>
  loadSamples(): Promise<void>
  go(hit: Hit): void
}

export const active = (s: Pick<S, 'projects' | 'activeId'>) => s.projects.find((p) => p.id === s.activeId)
export const visibleSections = (s: S) => view(active(s), s.unit, s.filter, s.query)
const visibleIds = (s: S) => visibleSections(s).flatMap((x) => x.qs.map(qid))
export const selected = (s: S) => { const p = active(s); return p ? flat(p.data).filter((q) => s.sel.has(qid(q))) : [] }

const scrollTo = (id: string, block: ScrollLogicalPosition) =>
  setTimeout(() => document.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block, behavior: 'smooth' }), 30)
const range = (ids: string[], a: string, b: string) => {
  const [i, j] = [ids.indexOf(a), ids.indexOf(b)]
  return i < 0 || j < 0 ? null : ids.slice(Math.min(i, j), Math.max(i, j) + 1)
}
const loadQuiz = (id: string | null): Record<string, string> => { try { return JSON.parse(store.get('quiz-' + id, '{}')) } catch { return {} } }
const reset = { sel: new Set<string>(), anchor: null, focus: null, revealed: new Set<string>() }
const slug = (name: string) => name.replace(/\.(pdf|json)$/i, '').replace(/\s+/g, '_')
let toastTimer: ReturnType<typeof setTimeout>

export const useStudio = create<S>((set, get) => {
  const persist = (p: Project) => db.put(p).catch(() => get().say('Could not save to browser storage', true))
  const upsert = (p: Project) => set((s) => ({ projects: [p, ...s.projects.filter((x) => x.id !== p.id)] }))
  const saveQuiz = (quiz: Record<string, string>) => store.set('quiz-' + get().activeId, JSON.stringify(quiz))
  const apply = (name: string, dark: boolean) => {
    const root = document.documentElement
    root.classList.remove('forest', 'parchment')
    if (name !== 'polar') root.classList.add(name)
    root.classList.toggle('dark', dark)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', (CHROME[name] ?? CHROME.polar!)[dark ? 1 : 0])
    store.set('theme', name); store.set('dark', String(dark))
    set({ theme: name, dark })
  }
  const setSide = (side: boolean) => { store.set('side', String(side)); set({ side }) }

  return {
    projects: [], activeId: null, unit: 'all', filter: 'all', tab: 'stream', query: '',
    showAnswers: store.get('answers', 'true') === 'true', picks: store.get('picks', 'true') === 'true', zen: store.get('zen') === 'true', edit: false, ...reset, quiz: {},
    loading: true, busy: false, toast: null, dialog: null, nav: false, side: store.get('side', 'true') === 'true',
    theme: ['forest', 'parchment'].find((t) => document.documentElement.classList.contains(t)) ?? 'polar', dark: document.documentElement.classList.contains('dark'),
    variant: pick(store.get('variant'), ['inset', 'sidebar', 'floating'], 'inset'), collapse: pick(store.get('collapse'), ['icon', 'offcanvas'], 'icon'),
    mobile: matchMedia('(max-width: 767px)').matches,

    async init() {
      matchMedia('(max-width: 767px)').addEventListener('change', (e) => set({ mobile: e.matches, nav: false }))
      try {
        const projects = await db.all()
        const activeId = projects.find((p) => p.id === store.get('project'))?.id ?? projects[0]?.id ?? null
        const unit = store.get('unit', 'all')
        const p = projects.find((x) => x.id === activeId)
        const f = store.get('filter') as Filter, t = store.get('tab') as Tab
        set({
          projects, activeId, loading: false,
          unit: unit === 'all' || p?.data.chapters.some((c) => String(c.unit_id) === unit) ? unit : 'all',
          filter: ['mcq', 'short_answer', 'descriptive'].includes(f) ? f : 'all',
          tab: ['structured', 'flat', 'markdown', 'csv'].includes(t) ? t : 'stream',
          quiz: loadQuiz(activeId),
        })
      } catch {
        set({ loading: false })
        get().say('Browser storage is unavailable; imported banks will not be saved', true)
      }
    },
    say(msg, error) {
      clearTimeout(toastTimer)
      set({ toast: { msg, error } })
      toastTimer = setTimeout(() => set({ toast: null }), error ? 6000 : 2500)
    },
    open(id) {
      if (!get().projects.some((p) => p.id === id)) return
      store.set('project', id); store.set('unit', 'all')
      set({ activeId: id, unit: 'all', ...reset, quiz: loadQuiz(id), nav: false })
    },
    setUnit: (unit) => { store.set('unit', unit); set({ unit, nav: false }) },
    setFilter: (filter) => { store.set('filter', filter); set({ filter, nav: false }) },
    setTab: (tab) => { store.set('tab', tab); set({ tab }) },
    setQuery: (query) => set({ query }),
    setShowAnswers: (showAnswers) => { store.set('answers', String(showAnswers)); set({ showAnswers }) },
    setPicks: (picks) => { store.set('picks', String(picks)); set({ picks }) },
    clearPicks() {
      const n = Object.keys(get().quiz).length
      saveQuiz({}); set({ quiz: {} })
      get().say(n ? `Cleared ${n} answer${n === 1 ? '' : 's'}` : 'You have not answered anything yet')
    },
    setZen: (zen) => { store.set('zen', String(zen)); set({ zen }) },
    setEdit: (edit) => set({ edit }),
    setDialog: (dialog) => set({ dialog }),
    setNav: (nav) => set({ nav }),
    menu() { // slide-over drawer on phones, collapsible column on larger screens
      if (get().mobile) set({ nav: !get().nav })
      else setSide(!get().side)
    },
    setVariant: (variant) => { store.set('variant', variant); set({ variant }) },
    setLayout(mode) { // default = expanded; icon = compact rail; offcanvas = hidden
      if (mode === 'default') return setSide(true)
      store.set('collapse', mode); set({ collapse: mode }); setSide(false)
    },
    resetLook() {
      apply('polar', get().dark); get().setVariant('inset')
      store.set('collapse', 'icon'); set({ collapse: 'icon' }); setSide(true)
    },
    setTheme: (name) => apply(name, get().dark),
    toggleDark: () => apply(get().theme, !get().dark),

    click(id, multi, rangeSel) {
      const s = get()
      if (rangeSel) {
        const ids = range(visibleIds(s), s.anchor ?? s.focus ?? id, id)
        if (ids) set({ sel: new Set(ids), focus: id, anchor: s.anchor ?? s.focus ?? id })
      } else if (multi || (s.sel.size > 0 && matchMedia('(pointer: coarse)').matches)) {
        const sel = new Set(s.sel)
        if (!sel.delete(id)) sel.add(id)
        const last = [...sel].pop() ?? null
        set({ sel, focus: last, anchor: sel.size ? (s.anchor && sel.has(s.anchor) ? s.anchor : [...sel][0]!) : null })
      } else if (s.sel.size === 1 && s.sel.has(id)) set({ ...reset, revealed: s.revealed })
      else set({ sel: new Set([id]), focus: id, anchor: id })
    },
    addToSelection(ids) {
      if (ids.length) set((s) => ({ sel: new Set([...s.sel, ...ids]), anchor: s.anchor ?? ids[0]!, focus: ids[ids.length - 1]! }))
    },
    clearSelection: () => set({ sel: new Set(), anchor: null, focus: null }),
    selectAll() {
      const ids = visibleIds(get())
      set({ sel: new Set(ids), anchor: ids[0] ?? null, focus: ids.at(-1) ?? null })
      get().say(`Selected all ${ids.length} question${ids.length === 1 ? '' : 's'}`)
    },
    move(dir) {
      const s = get(), ids = visibleIds(s)
      if (!ids.length) return
      const anchor = s.anchor && ids.includes(s.anchor) ? s.anchor : ids[0]!
      const lead = s.sel.size && s.focus ? ids.indexOf(s.focus) : ids.indexOf(anchor) - (dir === 1 ? 1 : -1)
      const target = ids[Math.min(ids.length - 1, Math.max(0, lead + dir))]!
      set({ sel: new Set(range(ids, anchor, target)), anchor, focus: target })
      scrollTo(target, 'nearest')
    },
    cycle(dir) {
      const ids = visibleIds(get())
      if (!ids.length) return
      const i = get().focus ? ids.indexOf(get().focus!) : -1
      const id = ids[i < 0 ? (dir === 1 ? 0 : ids.length - 1) : (i + dir + ids.length) % ids.length]!
      set({ sel: new Set([id]), anchor: id, focus: id })
      scrollTo(id, 'center')
    },

    answer(id, letter) {
      const quiz = { ...get().quiz }
      if (quiz[id] === letter) delete quiz[id]; else quiz[id] = letter
      saveQuiz(quiz); set({ quiz, picks: true }) // answering turns your marks back on
    },
    reveal: (id) => set((s) => ({ revealed: new Set(s.revealed).add(id) })),
    hide(id) {
      const revealed = new Set(get().revealed); revealed.delete(id)
      const quiz = { ...get().quiz }; delete quiz[id]
      saveQuiz(quiz); set({ revealed, quiz })
    },
    retry(id) {
      const quiz = { ...get().quiz }; delete quiz[id]
      saveQuiz(quiz); set({ quiz })
    },

    patch(id, change, msg) {
      const p = active(get())
      if (!p) return
      let hit = false
      const chapters = p.data.chapters.map((c) =>
        !c.questions.some((q) => qid(q) === id) ? c : (hit = true, { ...c, questions: c.questions.map((q) => (qid(q) === id ? { ...q, ...change(q) } : q)) }))
      if (!hit) return
      const next = { ...p, data: recount({ ...p.data, chapters }) }
      set((s) => ({ projects: s.projects.map((x) => (x.id === next.id ? next : x)) }))
      persist(next); get().say(msg)
    },
    rename(title) {
      const p = active(get())
      if (!p || !title.trim()) return
      const next = { ...p, title: title.trim() }
      set((s) => ({ projects: s.projects.map((x) => (x.id === p.id ? next : x)) }))
      persist(next); get().say(`Renamed project to "${next.title}"`)
    },
    remove() {
      const s = get(), p = active(s)
      if (!p) return
      db.del(p.id).catch(() => get().say('Could not delete from browser storage', true))
      store.del('quiz-' + p.id)
      const projects = s.projects.filter((x) => x.id !== p.id)
      const activeId = projects[0]?.id ?? null
      if (activeId) store.set('project', activeId); else store.del('project')
      set({ projects, activeId, unit: 'all', ...reset, quiz: loadQuiz(activeId) })
      get().say('Project deleted')
    },

    async importFile(file) {
      if (get().busy) return
      const ext = file.name.split('.').pop()?.toLowerCase()
      const add = async (data: ProjectData) => {
        const p: Project = { id: slug(file.name), title: file.name.replace(/\.[^.]+$/, ''), data: recount(data) }
        upsert(p); await persist(p)
        store.set('project', p.id); store.set('unit', 'all')
        set({ activeId: p.id, unit: 'all', tab: 'stream', ...reset, quiz: loadQuiz(p.id), nav: false })
        get().say(`Imported: ${file.name}`)
      }
      set({ busy: true })
      try {
        if (ext === 'json') {
          const data = JSON.parse(await file.text()) as ProjectData
          if (!Array.isArray(data?.chapters)) throw new Error("Invalid project file: missing 'chapters' list")
          await add({ metadata: data.metadata ?? {}, chapters: data.chapters })
        } else if (ext === 'pdf') {
          get().say(`Extracting questions from ${file.name}…`)
          const body = new FormData()
          body.append('file', file)
          const res = await fetch('/api/extract', { method: 'POST', body }).catch(() => {
            throw new Error('Cannot reach the extractor. Start it with "python server/server.py", or import a JSON export instead.')
          })
          if (!res.ok) {
            const detail = await res.json().then((j) => j.detail as string).catch(() => '')
            throw new Error(res.status === 413 ? 'This PDF is too large for the server upload limit.' : detail || `Extractor error (HTTP ${res.status})`)
          }
          await add(await res.json())
        } else throw new Error('Choose a PDF or a JSON export.')
      } catch (e) {
        get().say((e as Error).message, true)
      } finally {
        set({ busy: false })
      }
    },
    async loadSamples() {
      const samples: Project[] = (await import('./seed.json')).default as Project[]
      await Promise.all(samples.map(persist))
      set((s) => ({ projects: [...samples, ...s.projects.filter((p) => !samples.some((x) => x.id === p.id))] }))
      get().open(samples[0]!.id)
      get().say('Restored sample question banks')
    },
    go({ project, q }) {
      const id = qid(q)
      if (get().activeId !== project.id) get().open(project.id)
      store.set('unit', 'all'); store.set('filter', 'all'); store.set('tab', 'stream')
      set({ unit: 'all', filter: 'all', tab: 'stream', query: '', sel: new Set([id]), anchor: id, focus: id, dialog: null })
      scrollTo(id, 'center')
    },
  }
})
