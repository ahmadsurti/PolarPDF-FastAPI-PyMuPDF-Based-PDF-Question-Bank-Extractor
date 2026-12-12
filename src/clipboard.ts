import { PRESETS, buildPrompt, type Preset } from './format'
import { active, selected, useStudio } from './store'
import type { Question } from './types'

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif'
const loadImg = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const i = new Image()
    i.onload = () => done(i)
    i.onerror = () => done(null)
    i.src = src
  })
const toBlob = (c: HTMLCanvasElement) => new Promise<Blob | null>((done) => c.toBlob(done, 'image/png'))
const pngItem = (extra: Record<string, Blob>, png: Blob) => new ClipboardItem({ ...extra, 'image/png': png })

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  return text.split('\n').flatMap((para) => {
    const lines: string[] = []
    let line = ''
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${w}` : w
      if (line && ctx.measureText(next).width > max) { lines.push(line); line = w } else line = next
    }
    return [...lines, line]
  })
}

/** Renders questions + diagrams as one crisp PNG card, for chatbots that only accept an image paste. */
async function cardBlob(qs: Question[], task: string): Promise<Blob | null> {
  const imgs = new Map<string, HTMLImageElement | null>()
  await Promise.all(qs.flatMap((q) => q.images ?? []).map(async (s) => imgs.set(s, await loadImg(s))))

  const W = 840, P = 28, CW = W - P * 2, dpr = 2
  // One layout routine drives both passes: draw=false measures the height, draw=true paints.
  const layout = (ctx: CanvasRenderingContext2D, draw: boolean) => {
    const text = (s: string, x: number, y: number, font: string, color: string) => {
      ctx.font = font; ctx.fillStyle = color
      if (draw) ctx.fillText(s, x, y)
    }
    const box = (x: number, y: number, w: number, h: number, fill: string, stroke?: string) => {
      if (!draw) return
      ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill()
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke() }
    }
    let y = P
    box(P, y, 124, 28, '#111827')
    text('POLARPDF', P + 12, y + 18, `bold 11px ${FONT}`, '#fff')
    box(P + 132, y, Math.min(320, CW - 132), 28, '#e5e7eb')
    text(`TASK: ${task.toUpperCase()}`, P + 144, y + 18, `bold 11px ${FONT}`, '#111827')
    y += 44
    qs.forEach((q, i) => {
      if (i) { if (draw) { ctx.fillStyle = '#e5e7eb'; ctx.fillRect(P, y, CW, 1) } y += 24 }
      text(`${q.unit_name ? q.unit_name + ' • ' : ''}${q.marks} Mark${q.marks > 1 ? 's' : ''} • ${q.type.toUpperCase()}`, P, y, `600 13px ${FONT}`, '#6b7280')
      y += 20
      ctx.font = `bold 18px ${FONT}`
      for (const line of wrap(ctx, `Q${q.sr_no}. ${q.question || '[Diagram / Visual Question]'}`, CW)) {
        text(line, P, y, `bold 18px ${FONT}`, '#111827'); y += 28
      }
      y += 8
      for (const im of (q.images ?? []).map((s) => imgs.get(s))) {
        if (!im) continue
        const k = Math.min(1, CW / im.naturalWidth), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k)
        if (draw) { ctx.strokeStyle = '#e5e7eb'; ctx.strokeRect(P + (CW - w) / 2 - 4, y - 4, w + 8, h + 8); ctx.drawImage(im, P + (CW - w) / 2, y, w, h) }
        y += h + 18
      }
      for (const l of q.type === 'mcq' ? Object.keys(q.options ?? {}) : []) {
        const t = q.options?.[l]
        if (!t) continue
        box(P, y - 16, CW, 26, '#f9fafb', '#e5e7eb')
        text(`(${l})`, P + 10, y + 2, `bold 13px ${FONT}`, '#111827')
        text(t, P + 38, y + 2, `13px ${FONT}`, '#1f2937')
        y += 34
      }
    })
    y += 10
    box(P, y, CW, 42, '#f3f4f6')
    text('Please analyze the question(s) and diagram(s) above, then provide the complete solution.', P + 16, y + 26, `600 13px ${FONT}`, '#374151')
    return y + 42 + P
  }

  const height = layout(document.createElement('canvas').getContext('2d')!, false)
  const canvas = Object.assign(document.createElement('canvas'), { width: W * dpr, height: height * dpr })
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, height)
  layout(ctx, true)
  return toBlob(canvas)
}

/** Text prompt (ChatGPT) plus a composite card image (Claude) in one multi-format clipboard item. */
export async function copyForAI(qs: Question[], prompt: string, task: string): Promise<boolean> {
  await navigator.clipboard.writeText(prompt) // also lands in clipboard history as plain text
  if (!qs.some((q) => q.images?.length) || typeof ClipboardItem === 'undefined') return false
  try {
    const png = await cardBlob(qs, task)
    if (!png) return false
    await navigator.clipboard.write([pngItem({ 'text/plain': new Blob([prompt], { type: 'text/plain' }) }, png)])
    return true
  } catch {
    return false // text is already on the clipboard
  }
}

/** Copies every selected diagram as one PNG (stacked and labelled when there are several). */
export async function copyDiagrams(qs: Question[]): Promise<number> {
  const found = await Promise.all(qs.flatMap((q) => (q.images ?? []).map(async (s) => ({ n: q.sr_no, im: await loadImg(s) }))))
  const items = found.filter((f): f is { n: number; im: HTMLImageElement } => !!f.im)
  if (!items.length) return 0
  const P = 20, label = items.length > 1 ? 28 : 0
  const w = Math.max(...items.map((i) => i.im.naturalWidth)) + (items.length > 1 ? P * 2 : 0)
  const canvas = Object.assign(document.createElement('canvas'), {
    width: w, height: items.reduce((s, i) => s + i.im.naturalHeight + label + (items.length > 1 ? P : 0), items.length > 1 ? P : 0),
  })
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  let y = items.length > 1 ? P : 0
  for (const { n, im } of items) {
    if (label) { ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.roundRect(P, y, 130, 22, 5); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `bold 11px ${FONT}`; ctx.fillText(`DIAGRAM • Q${n}`, P + 10, y + 15) }
    ctx.drawImage(im, Math.round((w - im.naturalWidth) / 2), y + label)
    y += im.naturalHeight + label + (label ? P : 0)
  }
  const png = await toBlob(canvas)
  if (!png) return 0
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
  return items.length
}

/** Copies the selection as a prompt (+ image card when it has diagrams). Shared by the button and Ctrl+C. */
export async function copySelected(preset: Preset = PRESETS[0]!) {
  const s = useStudio.getState()
  const qs = selected(s)
  if (!qs.length) return
  try {
    const card = await copyForAI(qs, buildPrompt(preset, qs, active(s)?.title ?? ''), preset.label)
    s.say(card ? 'Copied Visual Card + Diagram for Claude & ChatGPT! Ready for 1-shot paste.' : `Copied ${qs.length} question(s) with prompt: "${preset.label}"`)
  } catch { s.say('Clipboard unavailable — allow clipboard access', true) }
}
