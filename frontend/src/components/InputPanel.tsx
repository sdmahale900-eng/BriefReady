import { samples } from '../data/samples'
import { Icon } from './Icons'

export function InputPanel({ text, setText, onAnalyze, onClear, busy }: {
  text: string; setText: (s: string) => void; onAnalyze: () => void; onClear: () => void; busy: boolean
}) {
  return <main className="landing">
    <div className="hero"><div className="eyebrow"><span className="eyebrow-line"/> PROJECT INTAKE</div>
      <h1>From request to ready brief.</h1>
      <p>Turn vague project requests into clear, reviewable briefs.</p></div>
    <section className="input-card">
      <div className="section-heading"><span className="section-icon"><Icon name="document" size={22}/></span>
        <div><div className="overline">STEP 01</div><h2>Start with a client request</h2></div></div>
      <p className="muted intro">Paste the original request below, or explore a sample to see how BriefReady works.</p>
      <div className="field-label">Try a sample <span>·</span> <span className="muted">One click to load</span></div>
      <div className="samples">{samples.map((s, i) => <button key={s.label} className="sample" disabled={busy}
        onClick={() => setText(s.text)}><span className="sample-num">0{i + 1}</span>
        <span><strong>{s.label}</strong><small>{s.description}</small></span><Icon name="arrow" size={16}/></button>)}</div>
      <label className="field-label" htmlFor="request">Client request</label>
      <div className="textarea-wrap"><textarea id="request" value={text} maxLength={8000} disabled={busy}
        onChange={e => setText(e.target.value)} placeholder="Paste the client’s request here. Include the original wording for accurate quotes…"/>
        <div className="counter">{text.length.toLocaleString()} / 8,000</div></div>
      <div className="privacy"><Icon name="shield" size={19}/><p>Remove personal names, contact details, and secrets before pasting. Text is sent to a third-party AI model for analysis and is not stored after your session.</p></div>
      <div className="card-actions"><button className="primary" onClick={onAnalyze} disabled={busy || text.trim().length < 10}>
        <Icon name="spark" size={18}/> Analyse Request <Icon name="arrow" size={17}/></button>
        <button className="quiet" disabled={busy || !text} onClick={onClear}>Clear / Reset</button></div>
    </section>
    <div className="landing-footer"><Icon name="layers" size={17}/> Source-linked findings <span>·</span> Editable drafts <span>·</span> No saved requests</div>
  </main>
}
