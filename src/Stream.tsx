import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { LETTERS, qid, tokens, view } from './format'
import { active, useStudio } from './store'
import { Icon, Menu } from './ui'
import type { Question } from './types'

const BATCH = 30
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Wraps search-token matches in <mark>. split() with a capture group puts matches at odd indices. */
function hl(text: string, query: string): ReactNode {
  const toks = tokens(query)
  if (!text || !toks.length) return text
  return text.split(new RegExp(`(${toks.map(esc).join('|')})`, 'gi')).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

const onActivate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); fn() }
}
const stop = { onClick: (e: { stopPropagation(): void }) => e.stopPropagation() }

function Diagram({ src, n }: { src: string; n: number }) {
  const [failed, setFailed] = useState(false)
  return failed
    ? <p className="fig-missing">[Figure for Q{n} unavailable — re-import the PDF]</p>
    : <img src={src} alt={`Diagram for question ${n}`} loading="lazy" onError={() => setFailed(true)} />
}

const Card = memo(function Card({ q, query }: { q: Question; query: string }) {
  const id = qid(q)
  const selected = useStudio((s) => s.sel.has(id))
  const focused = useStudio((s) => s.focus === id)
  const showAnswers = useStudio((s) => s.showAnswers)
  const shown = useStudio((s) => s.showAnswers || s.revealed.has(id))
  const edit = useStudio((s) => s.edit)
  const attempt = useStudio((s) => s.quiz[id])
  const st = useStudio.getState
  const editable = edit ? 'plaintext-only' : undefined
  const commit = (current: string | null | undefined, text: string, change: (t: string) => Partial<Question>, msg: string) => {
    if (text.trim() !== (current ?? '').trim()) st().patch(id, () => change(text.trim()), msg)
  }
  const blurOnEsc = (e: KeyboardEvent<HTMLElement>) => e.key === 'Escape' && e.currentTarget.blur()
  const showKey = shown || edit

  return (
    <article
      className={`card${selected ? ' selected' : ''}${focused ? ' focused' : ''}`}
      data-id={id}
      onClick={(e) => {
        if ((edit && (e.target as HTMLElement).isContentEditable) || window.getSelection()?.toString()) return
        st().click(id, e.ctrlKey || e.metaKey, e.shiftKey)
      }}
    >
      <header>
        <div className="badges">
          <button className="num" aria-pressed={selected} title="Select question" onClick={(e) => { e.stopPropagation(); st().click(id, true, e.shiftKey) }}>Q{q.sr_no}</button>
          <span className="tag">{q.marks} mark{q.marks === 1 ? '' : 's'}</span>
        </div>
        <span className="pg">Page {q.page ?? 1}</span>
      </header>

      {q.question || edit ? (
        <p
          className={`stem${edit ? ' editable' : ''}`}
          contentEditable={editable}
          suppressContentEditableWarning
          data-placeholder="Type the question…"
          onKeyDown={blurOnEsc}
          onBlur={(e) => edit && commit(q.question, e.currentTarget.innerText, (question) => ({ question }), `Updated Q${q.sr_no}`)}
        >
          {edit ? q.question : hl(q.question, query)}
        </p>
      ) : (
        <p className="nostem">[No question text extracted — click Edit to add text]</p>
      )}

      {!!q.images?.length && <div className="figs">{q.images.map((src, i) => <Diagram key={i} src={src} n={q.sr_no} />)}</div>}

      {q.type === 'mcq' && (
        <div className="opts" {...stop}>
          {LETTERS.map((l) => {
            const text = q.options?.[l] ?? ''
            const right = l === q.correct_option
            const state = shown ? (right ? 'right' : '') : attempt ? (attempt === l ? (right ? 'right' : 'wrong') : right ? 'hint' : '') : ''
            const tap = () => !shown && !edit && st().answer(id, l)
            return (
              <div key={l} className={`opt ${state}`} role={edit ? undefined : 'button'} tabIndex={edit ? undefined : 0}
                aria-disabled={shown || undefined} onClick={tap} onKeyDown={onActivate(tap)}>
                <b>{l}</b>
                <span
                  contentEditable={editable}
                  suppressContentEditableWarning
                  onBlur={(e) => edit && commit(text, e.currentTarget.innerText, (t) => ({
                    options: { ...q.options, [l]: t },
                    ...(right ? { correct_answer_text: t } : {}),
                  }), `Updated option ${l} of Q${q.sr_no}`)}
                >
                  {edit ? text : hl(text, query)}
                </span>
              </div>
            )
          })}
        </div>
      )}

      {q.type === 'mcq' && (
        <footer {...stop}>
          {showKey ? (
            <>
              <span className="key">Correct Option: <b>{q.correct_option ?? '–'}</b><span>{hl(q.correct_answer_text ?? '', query)}</span></span>
              {edit ? (
                <div className="keysel"><span>Key:</span>
                  <Menu label="Correct option" className="sel" trigger={<><span>Option {q.correct_option ?? 'A'}</span><Icon name="chevron" size={14} /></>}>
                    {LETTERS.map((l) => (
                      <button key={l} role="menuitemradio" aria-checked={l === (q.correct_option ?? 'A')} onClick={() => st().patch(id, (x) => ({ correct_option: l, correct_answer_text: x.options?.[l] ?? '' }), `Key for Q${q.sr_no} → ${l}`)}>Option {l}</button>
                    ))}
                  </Menu>
                </div>
              ) : !showAnswers && <button className="reveal" onClick={() => st().hide(id)}>Hide</button>}
            </>
          ) : attempt ? (
            <>
              <span className={`key ${attempt === q.correct_option ? 'good' : 'bad'}`}>{attempt === q.correct_option ? 'Correct!' : <>Wrong — correct is <b>{q.correct_option}</b></>}</span>
              <button className="reveal" onClick={() => st().retry(id)}>Try Again</button>
            </>
          ) : (
            <>
              <span className="hintx">Click an option to self-test</span>
              <button className="reveal" onClick={() => st().reveal(id)}>Reveal</button>
            </>
          )}
        </footer>
      )}

      {q.type === 'short_answer' && (
        <footer {...stop}>
          {showKey ? (
            <>
              <span className="key">Key / Solution:
                <code
                  className={edit ? 'editable' : ''}
                  contentEditable={editable}
                  suppressContentEditableWarning
                  onKeyDown={blurOnEsc}
                  onBlur={(e) => edit && commit(q.correct_answer_text, e.currentTarget.innerText, (correct_answer_text) => ({ correct_answer_text }), `Updated solution for Q${q.sr_no}`)}
                >
                  {edit ? q.correct_answer_text ?? '' : hl(q.correct_answer_text ?? '', query)}
                </code>
              </span>
              {!showAnswers && !edit && <button className="reveal" onClick={() => st().hide(id)}>Hide</button>}
            </>
          ) : (
            <>
              <span className="hintx">Answer hidden</span>
              <button className="reveal" onClick={() => st().reveal(id)}>Reveal Solution</button>
            </>
          )}
        </footer>
      )}
    </article>
  )
})

export function Stream() {
  const project = useStudio(active)
  const [unit, filter, liveQuery, focus] = useStudio(useShallow((s) => [s.unit, s.filter, s.query, s.focus] as const))
  const query = useDeferredValue(liveQuery)
  const loadSamples = useStudio((s) => s.loadSamples)
  const loading = useStudio((s) => s.loading)

  const items = useMemo(
    () => view(project, unit, filter, query).flatMap((s) => [{ sep: s.title, n: s.qs.length } as const, ...s.qs.map((q) => ({ q }) as const)]),
    [project, unit, filter, query],
  )
  // Render in batches. The batch size resets whenever the view changes (adjusted during render, not in an effect).
  const sig = `${project?.id}|${unit}|${filter}|${query}`
  const [grow, setGrow] = useState({ sig, count: BATCH })
  if (grow.sig !== sig) setGrow({ sig, count: BATCH })
  const focusAt = items.findIndex((x) => 'q' in x && qid(x.q) === focus) // keyboard/search can target a card beyond the batch
  const count = Math.max(grow.sig === sig ? grow.count : BATCH, focusAt >= 0 ? focusAt + BATCH : 0)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => { // render the next batch as the sentinel nears the viewport
    if (count >= items.length || !end.current) return
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && setGrow((g) => ({ ...g, count: count + BATCH })), { rootMargin: '800px' })
    io.observe(end.current)
    return () => io.disconnect()
  }, [count, items.length])

  if (loading) return <p className="empty">Loading…</p>
  if (!project)
    return (
      <div className="empty">
        <p>No question bank loaded. Drop a PDF or JSON file to begin.</p>
        <button className="link" onClick={loadSamples}>Or reload sample question banks</button>
      </div>
    )
  if (!items.length)
    return (
      <div className="empty">
        <p>No questions match this view.</p>
        <button className="link" onClick={() => { const s = useStudio.getState(); s.setQuery(''); s.setFilter('all'); s.setUnit('all') }}>Reset filters</button>
      </div>
    )

  return (
    <div className="stream">
      {items.slice(0, count).map((x, i) =>
        'sep' in x ? (
          <h3 className="sep" key={`s${i}`}><b>{x.sep}</b><small>{x.n} question{x.n === 1 ? '' : 's'}</small></h3>
        ) : (
          <Card key={qid(x.q)} q={x.q} query={query} />
        ),
      )}
      {count < items.length && <div ref={end} className="sentinel" />}
    </div>
  )
}
