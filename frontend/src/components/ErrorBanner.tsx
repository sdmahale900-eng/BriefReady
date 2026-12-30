import { Icon } from './Icons'

export function ErrorBanner({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="error-banner tab-animate" role="alert">
      <Icon name="alert" size={18}/>
      <span>{message}</span>
      <button className="quiet" onClick={retry}>Try Again</button>
    </div>
  )
}
