import { useState } from 'react'
import type { BriefItem, Workspace } from '../types/brief'
import { formatBrief, formatChecklist } from '../utils/formatCopy'
import { CopyButton, EditableText, newId, UserBadge } from './ReviewControls'

export function BriefEditor({ workspace: w, setWorkspace }: { workspace: Workspace; setWorkspace: (w: Workspace) => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [summaryEditing, setSummaryEditing] = useState(false)
  function updateItem(id: string, patch: Partial<BriefItem>) {
    setWorkspace({ ...w, brief: { ...w.brief, sections: w.brief.sections.map(s => ({ ...s,
      items: s.items.map(i => i.id === id ? { ...i, ...patch, provenance: 'added_by_user', quote: null, quote_span: null } : i) })) } })
  }
  function deleteItem(id: string) {
    setWorkspace({ ...w, brief: { ...w.brief, sections: w.brief.sections.map(s => ({ ...s, items: s.items.filter(i => i.id !== id) })) } })
  }
  function checkUpdate(id: string, patch: { text?: string; checked?: boolean }) {
    setWorkspace({ ...w, checklist: w.checklist.map(i => i.id === id ? { ...i, ...patch, provenance: 'added_by_user' } : i) })
  }
  return <section><div className="panel-heading"><div><div className="overline">EDITABLE OUTPUT</div><h2>Draft brief</h2></div></div>
    <div className="copy-row"><CopyButton label="Copy Brief (Plain Text)" content={() => formatBrief(w, false)}/>
      <CopyButton label="Copy Brief (Markdown)" content={() => formatBrief(w, true)}/></div>
    <div className="editor-block"><div className="panel-heading"><h3>Summary</h3>
      <UserBadge provenance={w.summaryProvenance ?? 'extracted'}/></div>
      {summaryEditing ? <EditableText label="Edit summary" value={w.brief.summary}
        onChange={summary => setWorkspace({ ...w, brief: { ...w.brief, summary }, summaryProvenance: 'added_by_user' })}/>
        : <p>{w.brief.summary}</p>}
      <button className="text-button" onClick={() => setSummaryEditing(!summaryEditing)}>{summaryEditing ? 'Done' : 'Edit summary'}</button></div>
    {w.brief.sections.map(s => <div className="editor-block" key={s.id}><h3>{s.title}</h3>
      {s.items.map(i => <div className="edit-line" key={i.id}><div className="item-meta">
        <span className={`status-pill ${i.status}`}>{i.status}</span><UserBadge provenance={i.provenance}/></div>
        {editing === i.id ? <EditableText label="Edit brief line" value={i.text}
          onChange={text => updateItem(i.id, { text, status: 'confirmed' })}/> : <p>{i.text}</p>}
        <div className="item-actions"><button onClick={() => setEditing(editing === i.id ? null : i.id)}>
          {editing === i.id ? 'Done' : i.status === 'missing' ? 'Fill in answer' : 'Edit'}</button>
          <button className="danger" onClick={() => deleteItem(i.id)}>Delete</button></div></div>)}
      <button className="text-button" onClick={() => {
        const id = newId()
        setWorkspace({ ...w, brief: { ...w.brief, sections: w.brief.sections.map(x => x.id === s.id ? { ...x,
          items: [...x.items, { id, text: '', status: 'confirmed', quote: null, quote_span: null, provenance: 'added_by_user' }] } : x) } })
        setEditing(id)
      }}>+ Add line</button></div>)}
    <div className="editor-block"><div className="panel-heading"><h3>Pre-Kickoff Checklist</h3>
      <CopyButton label="Copy Checklist" content={() => formatChecklist(w)}/></div>
      {w.checklist.map(i => <div className="edit-line" key={i.id}><div className="check-line">
        <input type="checkbox" aria-label={i.text || 'Checklist item'} checked={i.checked}
          onChange={e => checkUpdate(i.id, { checked: e.target.checked })}/>
        {editing === i.id ? <EditableText label="Edit checklist item" value={i.text} onChange={text => checkUpdate(i.id, { text })}/>
          : <span>{i.text}</span>}</div><UserBadge provenance={i.provenance}/>
        <div className="item-actions"><button onClick={() => setEditing(editing === i.id ? null : i.id)}>{editing === i.id ? 'Done' : 'Edit'}</button>
          <button className="danger" onClick={() => setWorkspace({ ...w, checklist: w.checklist.filter(x => x.id !== i.id) })}>Delete</button></div></div>)}
      <button className="text-button" onClick={() => {
        const id = newId()
        setWorkspace({ ...w, checklist: [...w.checklist, { id, text: '', checked: false, linked_status: 'missing', provenance: 'added_by_user' }] })
        setEditing(id)
      }}>+ Add checklist item</button></div>
  </section>
}
