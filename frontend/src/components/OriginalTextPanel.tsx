import { useEffect, useRef } from 'react'
import type { Span, Status } from '../types/brief'
export type Highlight = { span: Span; status: Status } | null
export function OriginalTextPanel({ source, highlight, verified }: { source: string; highlight: Highlight; verified: number }) {
  const mark = useRef<HTMLElement>(null)
  useEffect(() => { if (highlight) mark.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }) }, [highlight])
  const chars = Array.from(source)
  const start = highlight?.span.start ?? 0, end = highlight?.span.end ?? 0
  return <aside className="source-panel"><div className="overline">SOURCE OF TRUTH</div>
    <h2>Original Request (Unchanged)</h2><p className="muted">Read-only client text</p>
    <div className="verified">✓ {verified} quotes verified</div>
    <div className="source-text">{highlight && end > start ? <>
      {chars.slice(0, start).join('')}<mark ref={mark} className={highlight.status}>{chars.slice(start, end).join('')}</mark>
      {chars.slice(end).join('')}</> : source}</div>
    <p className="source-hint">Select a source quote in Findings to locate it here.</p>
  </aside>
}
