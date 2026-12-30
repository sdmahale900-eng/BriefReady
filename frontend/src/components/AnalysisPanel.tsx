import { useState } from 'react'
import type { Finding, Status } from '../types/brief'
import { getFindingUrgency } from '../utils/urgency'
import { Icon } from './Icons'
import type { Highlight } from './OriginalTextPanel'
import { EditableText, newId, statuses, UserBadge } from './ReviewControls'

const descriptions: Record<Status, string> = {
  confirmed: 'Clearly stated in the original request with an exact quote.',
  unclear: 'Mentioned, with meaning, quality, or timing still open.',
  missing: 'Important decisions left out — never guessed or invented.',
}
export function AnalysisPanel({ findings, onUpdateFinding, onDeleteFinding, highlight, activeHighlight }: {
  findings: Finding[]
  onUpdateFinding: (id: string, patch: Partial<Finding>, userEdit?: boolean) => void
  onDeleteFinding: (id: string) => void
  highlight: (h: Highlight) => void
  activeHighlight?: Highlight
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const [draftFindings, setDraftFindings] = useState<Finding[]>([])
  const allFindings = [...findings, ...draftFindings]
  function closeEdit(id: string) {
    const target = allFindings.find(f => f.id === id)
    if (target && !target.statement.trim()) {
      if (draftFindings.some(f => f.id === id)) setDraftFindings(draftFindings.filter(f => f.id !== id))
      else onDeleteFinding(id)
    }
    setEditing(null)
  }
  function update(id: string, patch: Partial<Finding>, userEdit = true) {
    const draft = draftFindings.find(f => f.id === id)
    if (draft) {
      const updated = { ...draft, ...patch, provenance: 'added_by_user' as const, quote: null, quote_span: null }
      if (updated.statement.trim()) {
        setDraftFindings(draftFindings.filter(f => f.id !== id))
        onUpdateFinding(id, updated, true)
      } else {
        setDraftFindings(draftFindings.map(f => f.id === id ? updated : f))
      }
      return
    }
    onUpdateFinding(id, patch, userEdit)
    if (userEdit) highlight(null)
  }
  function select(f: Finding, pin = false) {
    if (!f.quote_span) return
    if (pin && activeHighlight?.pinned && activeHighlight.span.start === f.quote_span.start && activeHighlight.span.end === f.quote_span.end) {
      highlight(null)
      return
    }
    highlight({ span: f.quote_span, status: f.status, pinned: pin })
  }
  function add() {
    const id = newId()
    setDraftFindings([...draftFindings, { id, category: 'other', statement: '', status: 'missing', quote: null,
      quote_span: null, provenance: 'added_by_user' }])
    setEditing(id)
  }
  return <section>
    <div className="panel-heading">
      <div><div className="overline">EVIDENCE REVIEW</div><h2>Request findings</h2></div>
      <button className="quiet" onClick={add}><Icon name="plus" size={15}/> Add item</button>
    </div>
    {statuses.map(status => <div className="finding-group" key={status}>
      <div className="group-heading">
        <span className={`status-pill ${status}`}>{status}</span>
        <span className="muted">{descriptions[status]}</span>
      </div>
      {allFindings.filter(f => f.status === status).length === 0 && <p className="empty">No {status} findings.</p>}
      {allFindings.filter(f => f.status === status).map(f => {
        const display = f.statement || 'New finding'
        const urgency = getFindingUrgency(f)
        const textTone = urgency?.level === 'urgent' ? 'text-urgent' : urgency?.level === 'high' ? 'text-high' : ''
        return <article key={f.id} className={`finding ${status} ${urgency?.level === 'urgent' ? 'is-urgent' : ''}`}>
          <div className="item-meta">
            <span>{f.category.replaceAll('_', ' ')}</span>
            {urgency && urgency.level !== 'low' && (
              <span className={`urgency-pill ${urgency.level}`}>
                <Icon name={urgency.level === 'urgent' ? 'alert' : urgency.level === 'high' ? 'clock' : 'help'} size={12}/>
                {urgency.label}
              </span>
            )}
            <UserBadge provenance={f.provenance}/>
          </div>
          {editing === f.id ? <EditableText label="Edit finding" value={f.statement}
            onChange={statement => update(f.id, { statement })} onClose={() => closeEdit(f.id)}/>
            : <p className={textTone}>{f.status === 'missing' && f.provenance === 'extracted' && !display.toLowerCase().startsWith('to be confirmed') ? 'To be confirmed: ' : ''}{display}</p>}
          {f.reason && f.status === 'unclear' && <p className="finding-reason">{f.reason}</p>}
          {f.quote && <button className="quote-chip" onClick={() => select(f, true)} onMouseEnter={() => select(f)} onFocus={() => select(f)}>“{f.quote}”</button>}
          <div className="item-actions">
            <button aria-label={`${editing === f.id ? 'Finish editing' : 'Edit'}: ${display}`}
              onClick={() => editing === f.id ? closeEdit(f.id) : setEditing(f.id)}>
              <Icon name={editing === f.id ? 'check' : 'edit'} size={13}/>{editing === f.id ? 'Done' : 'Edit'}
            </button>
            <label>Relabel <select aria-label={`Relabel finding: ${display}`} value={f.status}
              onChange={e => update(f.id, { status: e.target.value as Status, reason: undefined })}>
              {statuses.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
            <button className="danger" aria-label={`Delete finding: ${display}`}
              onClick={() => {
                if (draftFindings.some(x => x.id === f.id)) setDraftFindings(draftFindings.filter(x => x.id !== f.id))
                else onDeleteFinding(f.id)
                highlight(null)
              }}><Icon name="trash" size={13}/> Delete</button>
          </div>
        </article>})}
    </div>)}
  </section>
}
