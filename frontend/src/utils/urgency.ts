import type { ClientQuestion, Finding } from '../types/brief'

export type UrgencyLevel = 'urgent' | 'high' | 'medium' | 'low'

export interface UrgencyInfo {
  level: UrgencyLevel
  label: string
}

const URGENT_TERMS = /\b(?:asap|urgent|urgently|immediately|quickly|fast|soon|rush|emergency|today|tomorrow|yesterday)\b/i
const HIGH_CATEGORIES = new Set(['timeline', 'budget', 'deadline', 'features', 'pages'])

export function getFindingUrgency(f: Finding): UrgencyInfo | null {
  if (f.status === 'confirmed') return null
  const text = `${f.statement} ${f.quote ?? ''}`
  if (URGENT_TERMS.test(text)) {
    return { level: 'urgent', label: 'Urgent' }
  }
  if (f.status === 'missing' && HIGH_CATEGORIES.has(f.category)) {
    return { level: 'high', label: 'High impact' }
  }
  if (f.status === 'unclear') {
    return { level: 'medium', label: 'Needs clarity' }
  }
  return { level: 'low', label: 'Confirm' }
}

export function getQuestionUrgency(q: ClientQuestion): UrgencyInfo {
  const text = `${q.question} ${q.related_quote ?? ''}`
  if (URGENT_TERMS.test(text) || /target delivery date|deadline/i.test(q.question)) {
    return { level: 'urgent', label: 'Urgent' }
  }
  if (q.priority <= 3 || /budget|core features|pages or screens/i.test(q.question)) {
    return { level: 'high', label: 'High impact' }
  }
  if (q.related_quote) {
    return { level: 'medium', label: 'Needs clarity' }
  }
  return { level: 'low', label: 'Standard' }
}

export function isUrgentText(text: string): boolean {
  return URGENT_TERMS.test(text)
}
