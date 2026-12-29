import { useState } from 'react'
import { Header } from './components/Header'
import { InputPanel } from './components/InputPanel'
import { OriginalTextPanel, type Highlight } from './components/OriginalTextPanel'
import { AnalysisPanel } from './components/AnalysisPanel'
import { BriefEditor } from './components/BriefEditor'
import { QuestionsPanel } from './components/QuestionsPanel'
import { LoadingState } from './components/LoadingState'
import { ErrorBanner } from './components/ErrorBanner'
import { analyzeRequest } from './services/api'
import { toWorkspace, type Workspace } from './types/brief'

type Tab = 'findings' | 'brief' | 'questions'
export default function App() {
  const [text, setText] = useState('')
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [highlight, setHighlight] = useState<Highlight>(null)
  const [tab, setTab] = useState<Tab>('findings')
  function reset() {
    setText(''); setWorkspace(null); setError(''); setHighlight(null); setTab('findings')
  }
  async function analyze() {
    if (busy || text.trim().length < 10) return
    setBusy(true); setError('')
    try {
      const response = await analyzeRequest(text)
      setWorkspace(toWorkspace(response)); setTab('findings'); setHighlight(null)
      window.scrollTo?.(0, 0)
    } catch (e) { setError(e instanceof Error ? e.message : 'Analysis failed. Please try again.') }
    finally { setBusy(false) }
  }
  const tabs: { key: Tab; label: string; count: number }[] = workspace ? [
    { key: 'findings', label: 'Findings', count: workspace.findings.length },
    { key: 'brief', label: 'Draft Brief & Checklist', count: workspace.brief.sections.reduce((n, s) => n + s.items.length, 0) + workspace.checklist.length },
    { key: 'questions', label: 'Client Questions', count: workspace.questions.length },
  ] : []
  return <><Header onReset={reset} active={!!(text || workspace) && !busy}/>
    {!workspace ? <><InputPanel text={text} setText={s => { setText(s); setError('') }} onAnalyze={analyze} onClear={reset} busy={busy}/>
      {(busy || error) && <div className="feedback">{busy ? <LoadingState/> : <ErrorBanner message={error} retry={analyze}/>}</div>}</> :
      <main className="review-workspace"><div className="review-title"><div className="eyebrow"><span className="eyebrow-line"/> REVIEW WORKSPACE</div>
        <h1>Review your draft</h1><p className="muted">Check the source, refine the brief, and prepare your client questions.</p></div>
        {workspace.analysisMode === 'rule_based' && <div className="fallback-notice" role="status">
          <strong>Rule-based analysis</strong> · The AI provider was unavailable. This draft uses local text rules and may need extra review.
        </div>}
        <div className="workspace-grid"><OriginalTextPanel source={workspace.source} highlight={highlight}
          verified={workspace.verification.verified_quotes_count}/>
          <div className="review-panel"><div className="tabs" role="tablist" aria-label="Review sections">
            {tabs.map(t => <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => { setTab(t.key); setHighlight(null) }}>
              {t.label} <span>{t.count}</span></button>)}</div>
            <div className="tab-content" role="tabpanel">
              {tab === 'findings' && <AnalysisPanel findings={workspace.findings}
                setFindings={findings => setWorkspace({ ...workspace, findings })} highlight={setHighlight}/>}
              {tab === 'brief' && <BriefEditor workspace={workspace} setWorkspace={setWorkspace}/>}
              {tab === 'questions' && <QuestionsPanel workspace={workspace} setWorkspace={setWorkspace}/>}
            </div>
          </div>
        </div>
      </main>}
  </>
}
