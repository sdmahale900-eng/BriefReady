import { useState } from 'react'
import type { BriefItem, Status, Workspace } from '../types/brief'
import { formatBrief, formatChecklist } from '../utils/formatCopy'
import { isUrgentText } from '../utils/urgency'
import { Icon } from './Icons'
import type { Highlight } from './OriginalTextPanel'
import { CopyButton, EditableText, newId, statuses, UserBadge } from './ReviewControls'

function downloadMarkdown(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function BriefEditor({ workspace: w, setWorkspace, highlight, activeHighlight }: {
  workspace: Workspace; setWorkspace: (w: Workspace) => void; highlight?: (h: Highlight) => void; activeHighlight?: Highlight
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const [summaryEditing, setSummaryEditing] = useState(false)
  function toggleHighlight(span: NonNullable<BriefItem['quote_span']>, status: Status) {
    if (activeHighlight?.pinned && activeHighlight.span.start === span.start && activeHighlight.span.end === span.end) highlight?.(null)
    else highlight?.({ span, status, pinned: true })
  }
  function updateItem(id: string, patch: Partial<BriefItem>) {
    setWorkspace({ ...w, brief: { ...w.brief, sections: w.brief.sections.map(s => ({ ...s,
      items: s.items.map(i => i.id === id ? { ...i, ...patch, provenance: 'added_by_user', quote: null, quote_span: null } : i) })) } })
    highlight?.(null)
  }
  function deleteItem(id: string) {
    setWorkspace({ ...w, brief: { ...w.brief, sections: w.brief.sections.map(s => ({ ...s, items: s.items.filter(i => i.id !== id) })) } })
    highlight?.(null)
  }
  function closeBriefEdit(id: string) {
    const item = w.brief.sections.flatMap(s => s.items).find(i => i.id === id)
    if (item && !item.text.trim()) deleteItem(id)
    setEditing(null)
  }
  function checkUpdate(id: string, patch: { text?: string; checked?: boolean }, markUser = false) {
    setWorkspace({ ...w, checklist: w.checklist.map(i => i.id === id
      ? { ...i, ...patch, ...(markUser ? { provenance: 'added_by_user' as const } : {}) } : i) })
  }
  function closeCheckEdit(id: string) {
    const item = w.checklist.find(i => i.id === id)
    if (item && !item.text.trim()) setWorkspace({ ...w, checklist: w.checklist.filter(x => x.id !== id) })
    setEditing(null)
  }
  return <section>
    <div className="panel-heading"><div><div className="overline">EDITABLE OUTPUT</div><h2>Draft brief &amp; checklist</h2></div></div>
    <div className="copy-row">
      <CopyButton label="Copy Brief (Plain Text)" content={() => formatBrief(w, false)}/>
      <CopyButton label="Copy Brief (Markdown)" content={() => formatBrief(w, true)}/>
      <button className="quiet copy-button" onClick={() => downloadMarkdown('briefready-draft.md', formatBrief(w, true))}>
        <Icon name="download" size={15}/> Download (.md)
      </button>
    </div>
    <div className="editor-block">
      <div className="panel-heading"><h3>Summary</h3><UserBadge provenance={w.summaryProvenance ?? 'extracted'}/></div>
      {summaryEditing ? <EditableText label="Edit summary" value={w.brief.summary}
        onChange={summary => setWorkspace({ ...w, brief: { ...w.brief, summary }, summaryProvenance: 'added_by_user' })}
        onClose={() => setSummaryEditing(false)}/>
        : <p>{w.brief.summary}</p>}
      <button className="text-button" onClick={() => setSummaryEditing(!summaryEditing)}>
        <Icon name={summaryEditing ? 'check' : 'edit'} size={13}/>{summaryEditing ? 'Done' : 'Edit summary'}
      </button>
    </div>
    {w.brief.sections.map(s => <div className="editor-block" key={s.id}><h3>{s.title}</h3>
      {s.items.length === 0 && <p className="empty">No items in this section.</p>}
      {s.items.map(i => {
        const display = i.text || 'New brief line'
        const urgent = i.status !== 'confirmed' && isUrgentText(display)
        const textTone = urgent ? 'text-urgent' : i.status === 'missing' ? 'text-high' : ''
        return <div className="edit-line" key={i.id}>
          <div className="item-meta">
            <span className={`status-pill ${i.status}`}>{i.status}</span>
            {urgent && <span className="urgency-pill urgent"><Icon name="alert" size={12}/> Urgent</span>}
            <UserBadge provenance={i.provenance}/>
          </div>
          {editing === i.id ? <EditableText label="Edit brief line" value={i.text}
            onChange={text => updateItem(i.id, { text })} onClose={() => closeBriefEdit(i.id)}/>
            : <p className={textTone}>{display}</p>}
          {i.quote && i.quote_span && <button className="quote-chip"
            onClick={() => toggleHighlight(i.quote_span!, i.status)}
            onMouseEnter={() => highlight?.({ span: i.quote_span!, status: i.status })}>“{i.quote}”</button>}
          <div className="item-actions">
            <button aria-label={`${editing === i.id ? 'Finish editing' : 'Edit'}: ${display}`}
              onClick={() => editing === i.id ? closeBriefEdit(i.id) : setEditing(i.id)}>
              <Icon name={editing === i.id ? 'check' : 'edit'} size={13}/>
              {editing === i.id ? 'Done' : i.status === 'missing' ? 'Fill in answer' : 'Edit'}
            </button>
            <label>Status <select aria-label={`Status for brief line: ${display}`} value={i.status}
              onChange={e => updateItem(i.id, { status: e.target.value as Status })}>
              {statuses.map(st => <option key={st} value={st}>{st}</option>)}</select></label>
            <button className="danger" aria-label={`Delete brief line: ${display}`} onClick={() => deleteItem(i.id)}>
              <Icon name="trash" size={13}/> Delete
            </button>
          </div>
        </div>})}
      <button className="text-button" onClick={() => {
        const id = newId()
        setWorkspace({ ...w, brief: { ...w.brief, sections: w.brief.sections.map(x => x.id === s.id ? { ...x,
          items: [...x.items, { id, text: '', status: 'confirmed', quote: null, quote_span: null, provenance: 'added_by_user' }] } : x) } })
        setEditing(id)
      }}><Icon name="plus" size={13}/> Add line</button>
    </div>)}
    <div className="editor-block">
      <div className="panel-heading"><h3>Pre-Kickoff Checklist</h3>
        <CopyButton label="Copy Checklist" content={() => formatChecklist(w)} disabled={w.checklist.every(i => !i.text.trim())}/>
      </div>
      {w.checklist.length === 0 && <p className="empty">No checklist items.</p>}
      {w.checklist.map(i => <div className="edit-line" key={i.id}>
        <div className="check-line">
          <input type="checkbox" aria-label={i.text || 'Checklist item'} checked={i.checked}
            onChange={e => checkUpdate(i.id, { checked: e.target.checked }, false)}/>
          {editing === i.id ? <EditableText label="Edit checklist item" value={i.text}
            onChange={text => checkUpdate(i.id, { text }, true)} onClose={() => closeCheckEdit(i.id)}/>
            : <span className={i.checked ? 'is-checked' : ''}>{i.text || 'New checklist item'}</span>}
        </div>
        <div className="item-meta"><UserBadge provenance={i.provenance}/></div>
        <div className="item-actions">
          <button aria-label={`${editing === i.id ? 'Finish editing' : 'Edit'} checklist item: ${i.text || 'New checklist item'}`}
            onClick={() => editing === i.id ? closeCheckEdit(i.id) : setEditing(i.id)}>
            <Icon name={editing === i.id ? 'check' : 'edit'} size={13}/>{editing === i.id ? 'Done' : 'Edit'}
          </button>
          <button className="danger" aria-label={`Delete checklist item: ${i.text || 'New checklist item'}`}
            onClick={() => setWorkspace({ ...w, checklist: w.checklist.filter(x => x.id !== i.id) })}>
            <Icon name="trash" size={13}/> Delete
          </button>
        </div>
      </div>)}
      <button className="text-button" onClick={() => {
        const id = newId()
        setWorkspace({ ...w, checklist: [...w.checklist, { id, text: '', checked: false, linked_status: 'missing', provenance: 'added_by_user' }] })
        setEditing(id)
      }}><Icon name="plus" size={13}/> Add checklist item</button>
    </div>
  </section>
}
