import { useState } from 'react'
import type { Finding, Status } from '../types/brief'
import type { Highlight } from './OriginalTextPanel'
import { EditableText, newId, statuses, UserBadge } from './ReviewControls'

const descriptions: Record<Status, string> = {
  confirmed: 'Clearly stated in the original request.',
  unclear: 'Mentioned, with details still open.',
  missing: 'Important decisions that need confirmation.',
}
export function AnalysisPanel({ findings, setFindings, highlight }: {
  findings: Finding[]; setFindings: (f: Finding[]) => void; highlight: (h: Highlight) => void
}) {
  const [editing, setEditing] = useState<string | null>(null)
  function update(id: string, patch: Partial<Finding>, userEdit = true) {
    setFindings(findings.map(f => f.id !== id ? f : { ...f, ...patch,
      ...(userEdit ? { provenance: 'added_by_user' as const, quote: null, quote_span: null } : {}) }))
    if (userEdit) highlight(null)
  }
  function select(f: Finding) { if (f.quote_span) highlight({ span: f.quote_span, status: f.status }) }
  function add() {
    const id = newId()
    setFindings([...findings, { id, category: 'other', statement: '', status: 'missing', quote: null,
      quote_span: null, provenance: 'added_by_user' }])
    setEditing(id)
  }
  return <section><div className="panel-heading"><div><div className="overline">REVIEW</div><h2>Request findings</h2></div>
    <button className="quiet" onClick={add}>+ Add item</button></div>
    {statuses.map(status => <div className="finding-group" key={status}>
      <div className="group-heading"><span className={`status-pill ${status}`}>{status}</span>
        <span className="muted">{descriptions[status]}</span></div>
      {findings.filter(f => f.status === status).length === 0 && <p className="empty">No {status} findings.</p>}
      {findings.filter(f => f.status === status).map(f => <article key={f.id} className={`finding ${status}`}
        onMouseEnter={() => select(f)} onFocus={() => select(f)}>
        <div className="item-meta"><span>{f.category.replaceAll('_', ' ')}</span><UserBadge provenance={f.provenance}/></div>
        {editing === f.id ? <EditableText label="Edit finding" value={f.statement} onChange={statement => update(f.id, { statement })}/>
          : <p>{f.status === 'missing' && f.provenance === 'extracted' ? 'To be confirmed: ' : ''}{f.statement || 'New finding'}</p>}
        {f.reason && f.status === 'unclear' && <p className="muted">{f.reason}</p>}
        {f.quote && <button className="quote-chip" onClick={() => select(f)} onMouseEnter={() => select(f)}>“{f.quote}”</button>}
        <div className="item-actions">
          <button onClick={() => setEditing(editing === f.id ? null : f.id)}>{editing === f.id ? 'Done' : 'Edit'}</button>
          <label>Relabel <select aria-label="Relabel finding" value={f.status}
            onChange={e => update(f.id, { status: e.target.value as Status, reason: undefined })}>
            {statuses.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
          <button className="danger" onClick={() => { setFindings(findings.filter(x => x.id !== f.id)); highlight(null) }}>Delete</button>
        </div>
      </article>)}
    </div>)}
  </section>
}
