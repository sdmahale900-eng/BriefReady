import { useState } from 'react'
import type { ClientQuestion, Workspace } from '../types/brief'
import { formatQuestions } from '../utils/formatCopy'
import { getQuestionUrgency } from '../utils/urgency'
import { Icon } from './Icons'
import type { Highlight } from './OriginalTextPanel'
import { CopyButton, EditableText, newId, UserBadge } from './ReviewControls'

export function QuestionsPanel({ workspace: w, setWorkspace, highlight, activeHighlight }: {
  workspace: Workspace; setWorkspace: (w: Workspace) => void; highlight?: (h: Highlight) => void; activeHighlight?: Highlight
}) {
  const [editing, setEditing] = useState<string | null>(null)
  function save(questions: ClientQuestion[]) {
    setWorkspace({ ...w, questions: questions.map((q, i) => ({ ...q, priority: i + 1 })) })
  }
  function closeEdit(id: string) {
    const q = w.questions.find(x => x.id === id)
    if (q && !q.question.trim()) save(w.questions.filter(x => x.id !== id))
    setEditing(null)
  }
  function move(index: number, delta: number) {
    const questions = [...w.questions]
    const [q] = questions.splice(index, 1)
    questions.splice(index + delta, 0, q)
    save(questions)
  }
  function locateQuote(quote: string, pin = false) {
    const match = w.findings.find(f => f.quote === quote && f.quote_span)
    if (!match?.quote_span) return
    if (pin && activeHighlight?.pinned && activeHighlight.span.start === match.quote_span.start && activeHighlight.span.end === match.quote_span.end) {
      highlight?.(null)
      return
    }
    highlight?.({ span: match.quote_span, status: match.status, pinned: pin })
  }
  return <section>
    <div className="panel-heading">
      <div><div className="overline">CLIENT FOLLOW-UP</div><h2>Client questions</h2></div>
    </div>
    <p className="intro">Ordered by delivery impact. Urgent and high-impact questions are highlighted so you can confirm the riskiest items first.</p>
    <div className="copy-row">
      <CopyButton label="Copy Questions for Client" content={() => formatQuestions(w)}
        disabled={w.questions.every(q => !q.question.trim())}/>
    </div>
    {w.questions.length === 0 && <p className="empty">No client questions.</p>}
    {w.questions.map((q, i) => {
      const display = q.question || `Question ${i + 1}`
      const urgency = getQuestionUrgency(q)
      const textTone = urgency.level === 'urgent' ? 'text-urgent' : urgency.level === 'high' ? 'text-high' : ''
      return <article className={`editor-block ${urgency.level === 'urgent' ? 'is-urgent' : ''}`} key={q.id}>
        <div className="item-meta">
          <span className="question-number">{String(i + 1).padStart(2, '0')}</span>
          <span className={`urgency-pill ${urgency.level}`}>
            <Icon name={urgency.level === 'urgent' ? 'alert' : urgency.level === 'high' ? 'clock' : 'help'} size={12}/>
            {urgency.label}
          </span>
          <UserBadge provenance={q.provenance}/>
        </div>
        {editing === q.id ? <>
          <EditableText label="Edit question" value={q.question} onChange={question =>
            save(w.questions.map(x => x.id === q.id ? { ...x, question, provenance: 'added_by_user', related_quote: null } : x))}
            onClose={() => closeEdit(q.id)}/>
          <EditableText label="Edit why this matters" value={q.why_it_matters} onChange={why_it_matters =>
            save(w.questions.map(x => x.id === q.id ? { ...x, why_it_matters, provenance: 'added_by_user' } : x))}
            onClose={() => closeEdit(q.id)}/>
        </> : <>
          <p className={`question-text ${textTone}`}>{q.question || 'New question'}</p>
          <p className="question-why"><strong>Why this matters</strong> · {q.why_it_matters}</p>
        </>}
        {q.related_quote && (w.findings.some(f => f.quote === q.related_quote && f.quote_span)
          ? <button className="quote-chip" onClick={() => locateQuote(q.related_quote!, true)}
              onMouseEnter={() => locateQuote(q.related_quote!)}>“{q.related_quote}”</button>
          : <span className="quote-chip">“{q.related_quote}”</span>)}
        <div className="item-actions">
          <button aria-label={`${editing === q.id ? 'Finish editing' : 'Edit'}: ${display}`}
            onClick={() => editing === q.id ? closeEdit(q.id) : setEditing(q.id)}>
            <Icon name={editing === q.id ? 'check' : 'edit'} size={13}/>{editing === q.id ? 'Done' : 'Edit'}
          </button>
          <button aria-label={`Move up: ${display}`} disabled={i === 0} onClick={() => move(i, -1)}>Move up</button>
          <button aria-label={`Move down: ${display}`} disabled={i === w.questions.length - 1} onClick={() => move(i, 1)}>Move down</button>
          <button className="danger" aria-label={`Delete: ${display}`} onClick={() => save(w.questions.filter(x => x.id !== q.id))}>
            <Icon name="trash" size={13}/> Delete
          </button>
        </div>
      </article>})}
    <button className="text-button" onClick={() => {
      const id = newId()
      save([...w.questions, { id, priority: w.questions.length + 1, question: '', why_it_matters: 'Added for client review.',
        related_quote: null, provenance: 'added_by_user' }]); setEditing(id)
    }}><Icon name="plus" size={13}/> Add question</button>
  </section>
}
