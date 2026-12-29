import { Icon } from './Icons'
export function Header({ onReset, active }: { onReset: () => void; active: boolean }) {
  return <header className="site-header"><div className="header-inner">
    <div className="brand"><span className="brand-mark"><Icon name="brand" size={24}/></span>
      <span>BriefReady</span><span className="brand-divider"/><span className="brand-caption">Project workspace</span></div>
    <div className="header-actions"><span className="draft-badge"><span className="dot"/>Draft: review and confirm with client</span>
      <button className="quiet reset" onClick={onReset} disabled={!active}><Icon name="reset" size={16}/> Reset</button></div>
  </div></header>
}
