export interface PiiWarning {
  kind: 'email' | 'phone' | 'secret'
  label: string
}

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/
const PHONE_RE = /(?<!\w)(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,4}[\s.-])\d{3,4}[\s.-]\d{3,4}(?!\w)/
const SECRET_RE = /\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|Bearer\s+[A-Za-z0-9._-]{20,})\b/

export function detectPiiWarnings(text: string): PiiWarning[] {
  const warnings: PiiWarning[] = []
  if (EMAIL_RE.test(text)) warnings.push({ kind: 'email', label: 'email address' })
  if (PHONE_RE.test(text)) warnings.push({ kind: 'phone', label: 'phone number' })
  if (SECRET_RE.test(text)) warnings.push({ kind: 'secret', label: 'possible API key or token' })
  return warnings
}
