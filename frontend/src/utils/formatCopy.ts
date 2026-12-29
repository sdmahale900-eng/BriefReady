import type { Workspace } from '../types/brief'

const heading = 'Draft: review and confirm with client'
const badge = (p: string) => p === 'added_by_user' ? ' [Added by user]' : ''
export function formatBrief(w: Workspace, markdown: boolean): string {
  const title = (s: string, level: number) => markdown ? '#'.repeat(level) + ' ' + s : s
  return [title(heading, 1), w.brief.summary, ...w.brief.sections.flatMap(s => [
    '', title(s.title, 2), ...s.items.map(i => '- ' + (i.status === 'missing' && !i.text.startsWith('To be confirmed')
      ? 'To be confirmed: ' : '') + i.text + badge(i.provenance) + (i.status === 'unclear' ? ' [Unclear]' : '')),
  ])].join('\n')
}
export function formatChecklist(w: Workspace): string {
  return ['Pre-Kickoff Checklist', ...w.checklist.map(i => `[${i.checked ? 'x' : ' '}] ${i.text}${badge(i.provenance)}`)].join('\n')
}
export function formatQuestions(w: Workspace): string {
  return ['Thanks for sharing the project details. Could you help us confirm the following?', '',
    ...w.questions.map((q, i) => `${i + 1}. ${q.question}`), '', 'Thank you!'].join('\n')
}
