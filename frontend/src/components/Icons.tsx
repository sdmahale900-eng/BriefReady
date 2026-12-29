type Name = 'brand' | 'spark' | 'document' | 'shield' | 'arrow' | 'layers' | 'check' | 'reset' | 'copy'
const paths: Record<Name, React.ReactNode> = {
  brand: <><path d="M5 3h10l5 5v13H5z"/><path d="M14 3v6h6M8 13h8M8 17h6"/></>,
  spark: <><path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/></>,
  document: <><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/></>,
  shield: <><path d="M12 2 20 5v6c0 5-3.5 8-8 11-4.5-3-8-6-8-11V5z"/><path d="m8 12 3 3 5-6"/></>,
  arrow: <><path d="M4 12h15m-6-6 6 6-6 6"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></>,
  check: <path d="m4 12 5 5L20 6"/>,
  reset: <><path d="M4 11a8 8 0 1 1 2 7M4 4v7h7"/></>,
  copy: <><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H4v13h4"/></>,
}
export function Icon({ name, size = 20 }: { name: Name; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}
