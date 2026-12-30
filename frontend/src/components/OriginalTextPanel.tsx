import { useEffect, useRef } from 'react'
import type { Span, Status } from '../types/brief'
export type Highlight = { span: Span; status: Status; pinned?: boolean } | null
export function OriginalTextPanel({ source, highlight, verified, rejected = 0, onClearHighlight }: {
  source: string; highlight: Highlight; verified: number; rejected?: number; onClearHighlight?: () => void
}) {
  const mark = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!highlight) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    mark.current?.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' })
  }, [highlight])
  const chars = Array.from(source)
  const rawStart = highlight?.span.start ?? 0, rawEnd = highlight?.span.end ?? 0
  const start = Math.max(0, Math.min(rawStart, chars.length))
  const end = Math.max(start, Math.min(rawEnd, chars.length))
  return <aside className="source-panel"><div className="overline">SOURCE OF TRUTH</div>
    <h2>Original Request (Unchanged)</h2><p className="muted">Read-only client text</p>
    <div className="verify-badges">
      <div className="verified">✓ {verified} quotes verified</div>
      {rejected > 0 && <div className="blocked-claims">{rejected} unverified {rejected === 1 ? 'claim' : 'claims'} blocked</div>}
    </div>
    <div className="source-text">{highlight && end > start ? <>
      {chars.slice(0, start).join('')}<mark ref={mark} className={highlight.status}>{chars.slice(start, end).join('')}</mark>
      {chars.slice(end).join('')}</> : source}</div>
    <div className="source-hint-row">
      <p className="source-hint">Select a source quote to locate it here.</p>
      {highlight && onClearHighlight && <button className="text-button" onClick={onClearHighlight}>Clear highlight</button>}
    </div>
  </aside>
}
