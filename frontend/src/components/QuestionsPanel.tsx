import { useState } from 'react'
import type { ClientQuestion } from '../types/brief'
import { formatQuestions } from '../utils/formatCopy'
import type { Workspace } from '../types/brief'
import { CopyButton, EditableText, newId, UserBadge } from './ReviewControls'

export function QuestionsPanel({ workspace: w, setWorkspace }: { workspace: Workspace; setWorkspace: (w: Workspace) => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  function save(questions: ClientQuestion[]) {
    setWorkspace({ ...w, questions: questions.map((q, i) => ({ ...q, priority: i + 1 })) })
  }
  function move(index: number, delta: number) {
    const questions = [...w.questions]
    const [q] = questions.splice(index, 1)
    questions.splice(index + delta, 0, { ...q, provenance: 'added_by_user', related_quote: null })
    save(questions)
  }
  return <section><div className="panel-heading"><div><div className="overline">CLIENT FOLLOW-UP</div><h2>Client questions</h2></div></div>
    <p className="muted">Review the order and wording before sharing these questions.</p>
    <div className="copy-row"><CopyButton label="Copy Questions for Client" content={() => formatQuestions(w)}/></div>
    {w.questions.map((q, i) => <article className="editor-block" key={q.id}>
      <div className="item-meta"><span className="question-number">{String(i + 1).padStart(2, '0')}</span><UserBadge provenance={q.provenance}/></div>
      {editing === q.id ? <EditableText label="Edit question" value={q.question} onChange={question =>
        save(w.questions.map(x => x.id === q.id ? { ...x, question, provenance: 'added_by_user', related_quote: null } : x))}/>
        : <p className="question-text">{q.question}</p>}
      <p className="muted"><strong>Why this matters</strong> · {q.why_it_matters}</p>
      <div className="item-actions"><button onClick={() => setEditing(editing === q.id ? null : q.id)}>{editing === q.id ? 'Done' : 'Edit'}</button>
        <button disabled={i === 0} onClick={() => move(i, -1)}>Move up</button>
        <button disabled={i === w.questions.length - 1} onClick={() => move(i, 1)}>Move down</button>
        <button className="danger" onClick={() => save(w.questions.filter(x => x.id !== q.id))}>Delete</button></div>
    </article>)}
    <button className="text-button" onClick={() => {
      const id = newId()
      save([...w.questions, { id, priority: w.questions.length + 1, question: '', why_it_matters: 'Added for client review.',
        related_quote: null, provenance: 'added_by_user' }]); setEditing(id)
    }}>+ Add question</button>
  </section>
}
