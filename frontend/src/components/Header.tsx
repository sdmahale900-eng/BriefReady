import { Icon } from './Icons'

export function Header({ onReset, active, theme, onToggleTheme }: {
  onReset: () => void
  active: boolean
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}) {
  const isDark = theme === 'dark'
  return (
    <header className="site-header">
      <div className="header-inner">
        <div className="brand">
          <span className="brand-mark">
            <img src="/briefready-logo.png" alt="BriefReady" className="brand-logo"/>
          </span>
          <span className="brand-divider"/>
          <span className="brand-caption">Project workspace</span>
        </div>
        <span className="draft-badge"><span className="dot"/>Draft: review and confirm with client</span>
        <div className="header-actions">
          <button
            type="button"
            className="theme-toggle"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={isDark}
          >
            <Icon name={isDark ? 'sun' : 'moon'} size={16}/>
            <span className="theme-label">{isDark ? 'Light' : 'Dark'}</span>
          </button>
          <button className="quiet reset" onClick={onReset} disabled={!active}>
            <Icon name="reset" size={15}/> Reset
          </button>
        </div>
      </div>
    </header>
  )
}
