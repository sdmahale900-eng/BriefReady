import { Footer } from './components/Footer'
import { useEffect, useState } from 'react'
import { Header } from './components/Header'
import { InputPanel } from './components/InputPanel'
import { OriginalTextPanel, type Highlight } from './components/OriginalTextPanel'
import { AnalysisPanel } from './components/AnalysisPanel'
import { BriefEditor } from './components/BriefEditor'
import { QuestionsPanel } from './components/QuestionsPanel'
import { LoadingState } from './components/LoadingState'
import { ErrorBanner } from './components/ErrorBanner'
import { Icon } from './components/Icons'
import { analyzeRequest } from './services/api'
import { toWorkspace, type Finding, type Workspace } from './types/brief'
import { getFindingUrgency } from './utils/urgency'

type Tab = 'findings' | 'brief' | 'questions'
type Theme = 'light' | 'dark'

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light'
  try {
    const saved = window.localStorage.getItem('briefready-theme')
    if (saved === 'dark' || saved === 'light') return saved
  } catch {}
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [text, setText] = useState('')
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [dirty, setDirty] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [highlight, setHighlight] = useState<Highlight>(null)
  const [tab, setTab] = useState<Tab>('findings')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try { window.localStorage.setItem('briefready-theme', theme) } catch {}
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#070b17' : '#eef2ff')
  }, [theme])

  function toggleTheme() {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark')
  }

  function performReset() {
    setText(''); setWorkspace(null); setDirty(false); setConfirmReset(false)
    setError(''); setHighlight(null); setTab('findings')
  }
  function requestReset() {
    if (dirty && workspace) {
      setConfirmReset(true)
      return
    }
    performReset()
  }
  function updateWorkspace(next: Workspace) {
    setWorkspace(next)
    setDirty(true)
    setConfirmReset(false)
  }
  function updateFinding(id: string, patch: Partial<Finding>, userEdit = true) {
    if (!workspace) return
    const exists = workspace.findings.some(f => f.id === id)
    const findings = exists
      ? workspace.findings.map(f => f.id !== id ? f : {
          ...f, ...patch,
          ...(userEdit ? { provenance: 'added_by_user' as const, quote: null, quote_span: null } : {}),
        })
      : [...workspace.findings, {
          id, category: patch.category ?? 'other', statement: patch.statement ?? '',
          status: patch.status ?? 'missing', quote: null, quote_span: null, provenance: 'added_by_user' as const,
        }]
    // Sync linked brief items so edits/relabels stay consistent across tabs.
    const sections = workspace.brief.sections.map(s => ({
      ...s,
      items: s.items.map(item => {
        if (item.findingId !== id) return item
        const updated = findings.find(f => f.id === id)
        if (!updated) return item
        return {
          ...item,
          text: patch.statement !== undefined ? updated.statement : item.text,
          status: updated.status,
          ...(userEdit ? { provenance: 'added_by_user' as const, quote: null, quote_span: null } : {}),
        }
      }),
    }))
    updateWorkspace({ ...workspace, findings, brief: { ...workspace.brief, sections } })
  }
  function deleteFinding(id: string) {
    if (!workspace) return
    const findings = workspace.findings.filter(f => f.id !== id)
    const sections = workspace.brief.sections.map(s => ({
      ...s,
      items: s.items.filter(item => item.findingId !== id || item.provenance === 'added_by_user'),
    }))
    updateWorkspace({ ...workspace, findings, brief: { ...workspace.brief, sections } })
  }
  async function analyze() {
    if (busy || text.trim().length < 10) return
    setBusy(true); setError(''); setConfirmReset(false)
    try {
      const response = await analyzeRequest(text)
      setWorkspace(toWorkspace(response)); setDirty(false); setTab('findings'); setHighlight(null)
      window.scrollTo?.(0, 0)
    } catch (e) { setError(e instanceof Error ? e.message : 'Analysis failed. Please try again.') }
    finally { setBusy(false) }
  }
  const activeVerifiedCount = workspace
    ? workspace.findings.filter(f => f.provenance === 'extracted' && f.quote_span !== null).length
    : 0
  const confirmedCount = workspace ? workspace.findings.filter(f => f.status === 'confirmed').length : 0
  const unclearCount = workspace ? workspace.findings.filter(f => f.status === 'unclear').length : 0
  const missingCount = workspace ? workspace.findings.filter(f => f.status === 'missing').length : 0
  const urgentCount = workspace
    ? workspace.findings.filter(f => {
        const u = getFindingUrgency(f)
        return u?.level === 'urgent' || u?.level === 'high'
      }).length
    : 0

  const tabs: { key: Tab; label: string; count: number }[] = workspace ? [
    { key: 'findings', label: 'Findings', count: workspace.findings.length },
    { key: 'brief', label: 'Draft Brief & Checklist', count: workspace.brief.sections.reduce((n, s) => n + s.items.length, 0) + workspace.checklist.length },
    { key: 'questions', label: 'Client Questions', count: workspace.questions.length },
  ] : []

  return (
    <>
      <div className="app-bg" aria-hidden="true">
        <span className="orb orb-1"/>
        <span className="orb orb-2"/>
        <span className="orb orb-3"/>
      </div>
      <Header onReset={requestReset} active={!!(text || workspace) && !busy} theme={theme} onToggleTheme={toggleTheme}/>
      {confirmReset && (
        <div className="confirm-bar" role="alertdialog" aria-label="Confirm reset">
          <span>Discard all unsaved edits and clear the workspace?</span>
          <div className="confirm-actions">
            <button className="quiet" onClick={() => setConfirmReset(false)}>Cancel</button>
            <button className="primary danger-solid" onClick={performReset}>Discard &amp; Reset</button>
          </div>
        </div>
      )}
      {!workspace ? (
        <>
          <InputPanel text={text} setText={s => { setText(s); setError('') }} onAnalyze={analyze} onClear={performReset} busy={busy}/>
          {(busy || error) && (
            <div className="feedback">{busy ? <LoadingState/> : <ErrorBanner message={error} retry={analyze}/>}</div>
          )}
        </>
      ) : (
        <main className="review-workspace workspace-enter">
          <div className="review-title">
            <div className="eyebrow"><span className="eyebrow-dot"/> REVIEW WORKSPACE</div>
            <h1>Review your draft</h1>
            <p>Check every source quote, spot urgent open decisions, refine the brief, and copy client-ready questions.</p>
          </div>

          <section className="summary-strip" aria-label="Analysis summary">
            <div className="metric-card confirmed"><strong>{confirmedCount}</strong><span>Confirmed</span></div>
            <div className="metric-card unclear"><strong>{unclearCount}</strong><span>Unclear</span></div>
            <div className="metric-card missing"><strong>{missingCount}</strong><span>Missing</span></div>
            <div className="metric-card urgent"><strong>{urgentCount}</strong><span>Urgent / High Impact</span></div>
          </section>

          {workspace.analysisMode === 'rule_based' && (
            <div className="fallback-notice" role="status">
              <Icon name="alert" size={18}/>
              <span><strong>Rule-based analysis</strong> · The AI service or connection was unavailable. This draft uses local text rules and may need extra review.</span>
              <button className="quiet" onClick={analyze} disabled={busy}>Retry with AI</button>
            </div>
          )}

          <div className="workspace-grid">
            <OriginalTextPanel
              source={workspace.source}
              highlight={highlight}
              verified={activeVerifiedCount}
              rejected={workspace.verification.rejected_unverified_claims_count}
              onClearHighlight={() => setHighlight(null)}
            />
            <div className="review-panel">
              <div className="tabs-wrap">
                <div className="tabs" role="tablist" aria-label="Review sections">
                  {tabs.map((t, idx) => (
                    <button
                      key={t.key}
                      id={`tab-${t.key}`}
                      role="tab"
                      aria-selected={tab === t.key}
                      aria-controls={`panel-${t.key}`}
                      tabIndex={tab === t.key ? 0 : -1}
                      onClick={() => { setTab(t.key); setHighlight(null) }}
                      onKeyDown={e => {
                        if (e.key === 'ArrowRight') { const next = tabs[(idx + 1) % tabs.length].key; setTab(next); setHighlight(null); document.getElementById(`tab-${next}`)?.focus() }
                        else if (e.key === 'ArrowLeft') { const prev = tabs[(idx - 1 + tabs.length) % tabs.length].key; setTab(prev); setHighlight(null); document.getElementById(`tab-${prev}`)?.focus() }
                        else if (e.key === 'Home') { const first = tabs[0].key; setTab(first); setHighlight(null); document.getElementById(`tab-${first}`)?.focus() }
                        else if (e.key === 'End') { const last = tabs[tabs.length - 1].key; setTab(last); setHighlight(null); document.getElementById(`tab-${last}`)?.focus() }
                      }}
                    >
                      {t.label} <span className="tab-count">{t.count}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div
                className="tab-content tab-animate"
                key={tab}
                id={`panel-${tab}`}
                role="tabpanel"
                aria-labelledby={`tab-${tab}`}
              >
                {tab === 'findings' && (
                  <AnalysisPanel
                    findings={workspace.findings}
                    onUpdateFinding={updateFinding}
                    onDeleteFinding={deleteFinding}
                    highlight={setHighlight}
                    activeHighlight={highlight}
                  />
                )}
                {tab === 'brief' && (
                  <BriefEditor
                    workspace={workspace}
                    setWorkspace={updateWorkspace}
                    highlight={setHighlight}
                    activeHighlight={highlight}
                  />
                )}
                {tab === 'questions' && (
                  <QuestionsPanel
                    workspace={workspace}
                    setWorkspace={updateWorkspace}
                    highlight={setHighlight}
                    activeHighlight={highlight}
                  />
                )}
              </div>
            </div>
          </div>
        </main>
      )}
      <Footer/>
    </>
  )
}
