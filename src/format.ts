import type { Chapter, Filter, Project, ProjectData, Question } from './types'

export const LETTERS = ['A', 'B', 'C', 'D']
export const qid = (q: Question) => `${q.unit_number}.${q.sr_no}` // sr_no alone repeats when a PDF restarts numbering per unit
export const flat = (d: ProjectData) => d.chapters.flatMap((c) => c.questions)

export function recount(d: ProjectData): ProjectData {
  const qs = flat(d)
  const n = (t: string) => qs.filter((q) => q.type === t).length
  return {
    chapters: d.chapters,
    metadata: {
      ...d.metadata,
      total_questions: qs.length,
      total_mcqs: n('mcq'),
      total_short_answers: n('short_answer'),
      total_descriptive: n('descriptive'),
      total_images: qs.reduce((s, q) => s + (q.images?.length ?? 0), 0),
      total_units: d.chapters.length,
    },
  }
}

// ── search / filter ──────────────────────────────────────────────
const hay = new WeakMap<Question, string>() // edits replace the question object, so the cache self-invalidates
const haystack = (q: Question) => {
  let h = hay.get(q)
  if (h === undefined) {
    h = [q.question, q.correct_answer_text, ...Object.values(q.options ?? {}), `q${q.sr_no}`].join(' ').toLowerCase()
    hay.set(q, h)
  }
  return h
}
export const tokens = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean)
const matches = (text: string, toks: string[]) => toks.every((t) => text.includes(t))

export interface Section { id: string | number; title: string; qs: Question[] }

/** Chapters narrowed by unit, type filter and search text; empty chapters are dropped. */
export function view(p: Project | undefined, unit: string, filter: Filter, query: string): Section[] {
  const toks = tokens(query)
  return (p?.data.chapters ?? [])
    .filter((c) => unit === 'all' || String(c.unit_id) === unit)
    .map((c) => ({
      id: c.unit_id,
      title: c.unit_title,
      qs: c.questions.filter((q) => (filter === 'all' || q.type === filter) && matches(haystack(q), toks)),
    }))
    .filter((s) => s.qs.length)
}

export interface Hit { project: Project; chapter: Chapter; q: Question }
export function searchAll(projects: Project[], query: string, limit = 80): Hit[] {
  const toks = tokens(query)
  const out: Hit[] = []
  if (!toks.length) return out
  for (const project of projects)
    for (const chapter of project.data.chapters)
      for (const q of chapter.questions)
        if (matches(`${haystack(q)} ${chapter.unit_title} ${project.title}`.toLowerCase(), toks) && out.push({ project, chapter, q }) >= limit) return out
  return out
}

// ── exports ──────────────────────────────────────────────────────
export function mdQuestion(q: Question, withImages = false): string {
  let s = `### Q${q.sr_no}. ${q.question}\n\n- **Marks**: ${q.marks} | **Type**: ${q.type.toUpperCase()}\n\n`
  if (withImages) for (const img of q.images ?? []) s += `![Fig](${img})\n\n`
  if (q.type === 'mcq') {
    for (const l of LETTERS) s += `- **(${l})** ${q.options?.[l] ?? ''}${q.correct_option === l ? ' *(Correct)*' : ''}\n`
    s += `\n> **Answer**: **${q.correct_option ?? ''}** ${q.correct_answer_text ?? ''}\n\n`
  } else if (q.type === 'short_answer') s += `> **Key**: \`${q.correct_answer_text ?? ''}\`\n\n`
  else s += '*(Descriptive — no key in source)*\n\n'
  return s + '---\n\n'
}

export function toMarkdown(d: ProjectData): string {
  const m = d.metadata
  let s = `# Question Bank: ${m.source_file ?? 'Export'}\n\n- **Total Questions**: ${m.total_questions}\n- **MCQs**: ${m.total_mcqs}\n`
  s += `- **Short Answer**: ${m.total_short_answers}\n- **Descriptive**: ${m.total_descriptive}\n\n---\n\n`
  for (const c of d.chapters) s += `## ${c.unit_title}\n\n${c.questions.map((q) => mdQuestion(q, true)).join('')}`
  return s
}

export function toCSV(d: ProjectData): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const head = 'Sr_No,Unit_Id,Unit_Name,Type,Marks,Question,Option_A,Option_B,Option_C,Option_D,Answer_Key,Answer_Text,Image_Count,Page'
  // Image_Count, not the data URIs: base64 blobs overflow spreadsheet cell limits and corrupt the file
  return [head, ...flat(d).map((q) => [q.sr_no, q.unit_number, q.unit_name, q.type, q.marks, q.question,
    ...LETTERS.map((l) => q.options?.[l]), q.correct_option, q.correct_answer_text, q.images?.length ?? 0, q.page ?? 1].map(esc).join(','))].join('\n')
}

export function download(name: string, content: string, type: string) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type })), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

// ── AI prompt presets ────────────────────────────────────────────
export interface Preset { id: string; label: string; desc: string; role: string; outro: string; rich?: boolean; opts?: boolean; key?: boolean; fig?: boolean }
export const PRESETS: Preset[] = [
  { id: 'steps', label: 'Step-by-Step Solution', desc: 'Detailed explanation followed by clear solution steps', rich: true, opts: true, key: true, fig: true,
    role: 'You are an expert tutor and academic mentor. Provide detailed step-by-step solutions for',
    outro: 'For each question:\n1. State the fundamental concept/formula.\n2. Walk through the reasoning step-by-step.\n3. State the final answer clearly.' },
  { id: 'key', label: 'Direct Answer Key & Logic', desc: 'Direct answer with concise 1-sentence verification', opts: true,
    role: 'You are an examination evaluator. Provide the direct correct answer key and a 1-sentence justification for each of',
    outro: 'Format output as:\nQ[No]: [Option/Answer] — [1-sentence rationale]' },
  { id: 'concept', label: 'Concept Analysis & Distractors', desc: 'Why wrong options are wrong and the right one is right', opts: true,
    role: 'You are a university professor. Analyze the pedagogical concept tested in',
    outro: 'For each question:\n- Core Syllabus Topic\n- Why the correct answer is valid\n- Why each distractor/alternative is incorrect\n- Common misconceptions students have' },
  { id: 'code', label: 'Code & Algorithm Implementation', desc: 'Clean, idiomatic executable code solutions', fig: true,
    role: 'You are a senior software engineer. Provide idiomatic, clean code implementations with brief inline comments for',
    outro: 'Provide clean runnable code blocks with comments explaining key lines and edge case handling.' },
]

export function buildPrompt(p: Preset, qs: Question[], title: string): string {
  const body = qs.map((q) => {
    let s = p.rich ? `${'─'.repeat(50)}\n[Q${q.sr_no}] (${q.marks}M) • ${q.unit_name ?? ''}\n${q.question}\n` : `[Q${q.sr_no}] ${q.question}\n`
    if (p.fig && q.images?.length) s += '[Visual Diagram / Figure attached with prompt]\n'
    if (q.type === 'mcq' && p.opts) s += 'Options:\n' + LETTERS.map((l) => `  (${l}) ${q.options?.[l] ?? ''}\n`).join('')
    if (p.key && q.type === 'mcq' && q.correct_option) s += `Given Official Key: ${q.correct_option} (${q.correct_answer_text ?? ''})\n`
    if (p.key && q.type === 'short_answer' && q.correct_answer_text) s += `Given Official Key: ${q.correct_answer_text}\n`
    return s + '\n'
  })
  return `${p.role} the following ${qs.length} question(s) from "${title}":\n\n${body.join('')}${p.outro}`
}
