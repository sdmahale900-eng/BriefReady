import type { Workspace } from '../types/brief'

const heading = 'Draft: review and confirm with client'
const badge = (p: string) => p === 'added_by_user' ? ' [Added by user]' : ''
export function formatBrief(w: Workspace, markdown: boolean): string {
  const title = (s: string, level: number) => markdown ? '#'.repeat(level) + ' ' + s : s
  const summary = `${w.brief.summary}${badge(w.summaryProvenance ?? 'extracted')}`
  const sections = w.brief.sections.flatMap(s => {
    const lines = s.items.filter(i => i.text.trim().length > 0).map(i => {
      const prefix = i.status === 'missing' && !i.text.toLowerCase().startsWith('to be confirmed')
        ? 'To be confirmed: ' : ''
      const quote = i.provenance === 'extracted' && i.quote ? ` (quote: "${i.quote}")` : ''
      const status = i.status === 'unclear' ? ' [Unclear]' : ''
      return `- ${prefix}${i.text.trim()}${quote}${badge(i.provenance)}${status}`
    })
    return lines.length > 0 ? ['', title(s.title, 2), ...lines] : []
  })
  return [title(heading, 1), summary, ...sections].join('\n')
}
export function formatChecklist(w: Workspace): string {
  const items = w.checklist.filter(i => i.text.trim().length > 0)
  return ['Pre-Kickoff Checklist (Draft)', ...items.map(i => `[${i.checked ? 'x' : ' '}] ${i.text.trim()}${badge(i.provenance)}`)].join('\n')
}
export function formatQuestions(w: Workspace): string {
  const items = w.questions.filter(q => q.question.trim().length > 0)
  if (items.length === 0) return ''
  return ['Thanks for sharing the project details. Could you help us confirm the following?', '',
    ...items.map((q, i) => `${i + 1}. ${q.question.trim()}`), '', 'Thank you!'].join('\n')
}
