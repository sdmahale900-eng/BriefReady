import { useState } from 'react'
import type { Provenance, Status } from '../types/brief'
import { Icon } from './Icons'

export const newId = () => crypto.randomUUID()
export const statuses: Status[] = ['confirmed', 'unclear', 'missing']
export function UserBadge({ provenance }: { provenance: Provenance }) {
  return provenance === 'added_by_user' ? <span className="user-badge">Added by user</span> : null
}
export function CopyButton({ label, content }: { label: string; content: () => string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle')
  async function copy() {
    try { await navigator.clipboard.writeText(content()); setState('copied') }
    catch { setState('error') }
    window.setTimeout(() => setState('idle'), 2500)
  }
  return <button className="quiet copy-button" onClick={copy}><Icon name="copy" size={16}/>
    {state === 'copied' ? 'Copied!' : state === 'error' ? 'Copy failed — retry' : label}</button>
}
export function EditableText({ value, onChange, label }: { value: string; onChange: (s: string) => void; label: string }) {
  return <textarea className="inline-input" aria-label={label} value={value} onChange={e => onChange(e.target.value)}/>
}
