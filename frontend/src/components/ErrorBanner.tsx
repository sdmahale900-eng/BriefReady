export function ErrorBanner({ message, retry }: { message: string; retry: () => void }) {
  return <div className="error-banner" role="alert"><span>{message}</span><button className="quiet" onClick={retry}>Try Again</button></div>
}
