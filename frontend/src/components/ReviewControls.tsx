import { useEffect, useRef, useState } from 'react'
import type { Provenance, Status } from '../types/brief'
import { Icon } from './Icons'

export const newId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
export const statuses: Status[] = ['confirmed', 'unclear', 'missing']
export function UserBadge({ provenance }: { provenance: Provenance }) {
  return provenance === 'added_by_user' ? <span className="user-badge">Added by user</span> : null
}
function legacyCopy(text: string): boolean {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  try { return document.execCommand('copy') }
  catch { return false }
  finally { document.body.removeChild(area) }
}
export function CopyButton({ label, content, disabled = false }: { label: string; content: () => string; disabled?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle')
  const timer = useRef<number | null>(null)
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current) }, [])
  async function copy() {
    const text = content()
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text)
      else if (!legacyCopy(text)) throw new Error('Copy unavailable')
      setState('copied')
    } catch { setState('error') }
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 2500)
  }
  return <button className="quiet copy-button" onClick={copy} disabled={disabled} aria-live="polite"><Icon name="copy" size={16}/>
    {state === 'copied' ? 'Copied!' : state === 'error' ? 'Copy failed — retry' : label}</button>
}
export function EditableText({ value, onChange, label, onClose }: {
  value: string; onChange: (s: string) => void; label: string; onClose?: () => void
}) {
  return <textarea className="inline-input" aria-label={label} value={value} autoFocus
    onChange={e => onChange(e.target.value)}
    onKeyDown={e => { if (e.key === 'Escape' && onClose) { e.preventDefault(); onClose() } }}/>
}
