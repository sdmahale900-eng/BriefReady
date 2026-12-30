import { useEffect, useState } from 'react'

export function LoadingState() {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setStep(s => Math.min(s + 1, 2)), 4500)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <div className="loading tab-animate" role="status">
      <strong>Preparing your draft brief</strong>
      <div className="loading-bar" aria-hidden="true"/>
      <div className="steps">
        {['Reading request', 'Verifying exact quotes', 'Building draft & questions'].map((s, i) => (
          <span className={i <= step ? 'current' : ''} key={s}>{i < step ? '✓' : i + 1} · {s}</span>
        ))}
      </div>
      <small>Progress is estimated while the analysis runs.</small>
    </div>
  )
}
