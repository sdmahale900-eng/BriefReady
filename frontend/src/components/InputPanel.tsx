import { useMemo, useState } from 'react'
import { samples } from '../data/samples'
import { detectPiiWarnings } from '../utils/piiCheck'
import { Icon } from './Icons'
import { ScrollReveal } from './ScrollReveal'

type IntakeTab = 'paste' | 'samples' | 'guide'

const WORKFLOW_STEPS = [
  { n: '1', title: 'Paste', desc: 'Original request stays visible and unchanged.' },
  { n: '2', title: 'Extract', desc: 'Pulls deliverables, features, dates & responsibilities.' },
  { n: '3', title: 'Classify', desc: 'Labels Confirmed, Unclear, and Missing.' },
  { n: '4', title: 'Draft', desc: 'Builds an editable brief with open fields marked.' },
  { n: '5', title: 'Ask', desc: 'Orders client questions by delivery impact.' },
  { n: '6', title: 'Review', desc: 'You edit, verify, and copy before sending.' },
]

export function InputPanel({ text, setText, onAnalyze, onClear, busy }: {
  text: string; setText: (s: string) => void; onAnalyze: () => void; onClear: () => void; busy: boolean
}) {
  const [intakeTab, setIntakeTab] = useState<IntakeTab>('paste')
  const warnings = useMemo(() => detectPiiWarnings(text), [text])
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0
  const nearLimit = text.length >= 7200

  function loadSample(sampleText: string) {
    setText(sampleText)
    setIntakeTab('paste')
  }

  const tabs: { key: IntakeTab; label: string }[] = [
    { key: 'paste', label: 'Paste Request' },
    { key: 'samples', label: 'Sample Requests' },
    { key: 'guide', label: 'How It Works & Labels' },
  ]

  return (
    <main className="landing">
      <section className="hero">
        <div className="eyebrow"><span className="eyebrow-dot"/> PROJECT INTAKE ASSISTANT</div>
        <h1 className="hero-brand">BriefReady</h1>
        <p className="hero-title">From vague request to ready brief.</p>
        <p className="hero-subtitle">
          An assumption is never presented as a fact. Extract exact client quotes, flag ambiguous or urgent wording, and prepare crisp questions in one pass.
        </p>
        <div className="hero-chips">
          <span className="hero-chip"><Icon name="check" size={14}/> Exact source quotes</span>
          <span className="hero-chip"><Icon name="clock" size={14}/> Urgency-coded gaps</span>
          <span className="hero-chip"><Icon name="shield" size={14}/> No saved requests</span>
          <span className="hero-chip"><Icon name="edit" size={14}/> Fully editable draft</span>
        </div>
      </section>

      <div className="tabs-wrap">
        <div className="tabs" role="tablist" aria-label="Intake options">
          {tabs.map((t, idx) => (
            <button
              key={t.key}
              id={`intake-tab-${t.key}`}
              role="tab"
              aria-selected={intakeTab === t.key}
              aria-controls={`intake-panel-${t.key}`}
              tabIndex={intakeTab === t.key ? 0 : -1}
              onClick={() => setIntakeTab(t.key)}
              onKeyDown={e => {
                if (e.key === 'ArrowRight') {
                  const next = tabs[(idx + 1) % tabs.length].key
                  setIntakeTab(next)
                  document.getElementById(`intake-tab-${next}`)?.focus()
                } else if (e.key === 'ArrowLeft') {
                  const prev = tabs[(idx - 1 + tabs.length) % tabs.length].key
                  setIntakeTab(prev)
                  document.getElementById(`intake-tab-${prev}`)?.focus()
                }
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <ScrollReveal>
        <section
          className="input-card tab-animate"
          key={intakeTab}
          id={`intake-panel-${intakeTab}`}
          role="tabpanel"
          aria-labelledby={`intake-tab-${intakeTab}`}
        >
          {intakeTab === 'paste' && (
            <>
              <div className="section-heading">
                <span className="section-icon"><Icon name="document" size={22}/></span>
                <div className="overline">STEP 01</div>
                <h2>Start with a client request</h2>
              </div>
              <p className="intro">Paste an email, chat message, or inquiry below — or load a sample in one click.</p>

              <div className="field-label">Quick samples</div>
              <div className="samples">
                {samples.map((s, i) => (
                  <button key={s.label} className="sample" disabled={busy} onClick={() => setText(s.text)}>
                    <span className="sample-num">0{i + 1}</span>
                    <strong>{s.label}</strong>
                    <small>{s.description}</small>
                  </button>
                ))}
              </div>

              <label className="field-label" htmlFor="request">Client request</label>
              <div className="textarea-wrap">
                <textarea
                  id="request"
                  value={text}
                  maxLength={8000}
                  disabled={busy}
                  onChange={e => setText(e.target.value)}
                  onKeyDown={e => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !busy && text.trim().length >= 10) {
                      e.preventDefault()
                      onAnalyze()
                    }
                  }}
                  placeholder="Paste the client’s exact request here. Original wording is preserved for quote verification…"
                />
                <div className="textarea-footer">
                  <span>{wordCount} {wordCount === 1 ? 'word' : 'words'} · Press <strong className="mono">Ctrl+Enter</strong> to analyse</span>
                  <span className={`counter ${nearLimit ? 'near-limit' : ''}`}>{text.length.toLocaleString()} / 8,000</span>
                </div>
              </div>

              <div className="privacy">
                <Icon name="shield" size={18}/>
                <p>Remove personal names, contact details, and secrets before pasting. Text is sent to a third-party AI model for analysis and is not stored after your session.</p>
              </div>

              {warnings.length > 0 && (
                <div className="pii-warning" role="alert">
                  <Icon name="alert" size={18}/>
                  <span><strong>Privacy check:</strong> This text appears to include {warnings.map(w => w.label).join(', ')}. Consider removing sensitive details before analysing.</span>
                </div>
              )}

              <div className="card-actions">
                <button className="primary" onClick={onAnalyze} disabled={busy || text.trim().length < 10}>
                  <Icon name="spark" size={18}/> Analyse Request <Icon name="arrow" size={17}/>
                </button>
                <button className="quiet" disabled={busy || !text} onClick={onClear}>Clear / Reset</button>
              </div>
            </>
          )}

          {intakeTab === 'samples' && (
            <>
              <div className="section-heading">
                <span className="section-icon"><Icon name="layers" size={22}/></span>
                <div className="overline">EXPLORE EXAMPLES</div>
                <h2>Try a synthetic client request</h2>
              </div>
              <p className="intro">Pick any example below to preview how BriefReady distinguishes stated facts from vague or missing decisions.</p>
              <div className="samples samples-expanded">
                {samples.map((s, i) => (
                  <button key={s.label} className="sample" disabled={busy} onClick={() => loadSample(s.text)}>
                    <span className="sample-num">0{i + 1}</span>
                    <strong>{s.label}</strong>
                    <small>{s.description}</small>
                    <span className="sample-preview">“{s.text}”</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {intakeTab === 'guide' && (
            <>
              <div className="section-heading">
                <span className="section-icon"><Icon name="book" size={22}/></span>
                <div className="overline">LABEL &amp; URGENCY GUIDE</div>
                <h2>How BriefReady reads a request</h2>
              </div>
              <p className="intro">Every extracted item uses three plain labels instead of an opaque confidence score, plus urgency tags so you know what to clarify first.</p>

              <div className="guide-grid">
                <div className="guide-tile">
                  <span className="status-pill confirmed">confirmed</span>
                  <p>Explicitly stated and backed by an exact quote from the original request. Safe to enter the draft brief.</p>
                </div>
                <div className="guide-tile">
                  <span className="status-pill unclear">unclear</span>
                  <p>Mentioned, but vague or open-ended (e.g. “modern”, “ASAP”). Quoted verbatim with a neutral explanation.</p>
                </div>
                <div className="guide-tile">
                  <span className="status-pill missing">missing</span>
                  <p>An important decision left out (budget, deadline, scope, owner). Never guessed — always “To be confirmed”.</p>
                </div>
              </div>

              <div className="hero-chips">
                <span className="urgency-pill urgent"><Icon name="alert" size={13}/> Urgent — ASAP / timeline risk</span>
                <span className="urgency-pill high"><Icon name="clock" size={13}/> High impact — budget / core scope</span>
                <span className="urgency-pill medium"><Icon name="help" size={13}/> Needs clarity — ambiguous wording</span>
                <span className="user-badge">Added by user — your edits</span>
              </div>

              <div className="steps-grid">
                {WORKFLOW_STEPS.map(step => (
                  <div className="step-card" key={step.n}>
                    <span className="step-num">{step.n}</span>
                    <strong>{step.title}</strong>
                    <small>{step.desc}</small>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </ScrollReveal>

      <div className="landing-footer">
        <Icon name="layers" size={15}/> Source-linked findings <span>·</span> Editable drafts <span>·</span> Dark &amp; light theme <span>·</span> No saved requests
      </div>
    </main>
  )
}
