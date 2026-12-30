import type { AnalysisResponse, Span, Status } from '../types/brief'

const vague = /\b(?:modern|simple|clean|user-friendly|intuitive|quickly|fast|asap|soon|affordable|cheap|professional|sleek|nice|good|scalable|seamless|best|high quality|premium|minimalist|easy to use)\b/gi
const patterns: [string, RegExp][] = [
  ['deliverable', /\b(?:website|web site|app|application|portal|dashboard|report|page|catalogue|directory|prototype|design)\b/i],
  ['feature', /\b(?:include|includes|allow|allows|filter|upload|export|search|login|comments|track|manage)\b/i],
  ['timeline', /\b(?:deadline|due|launch|delivery|by)\b[^.!?\n]{0,70}\d/i],
  ['budget', /\b(?:budget|cost|ceiling)\b[^.!?\n]{0,50}[$£€₹]\s*\d/i],
  ['responsibility', /\b(?:we|our team|hr|finance|client)\s+(?:will|can|shall)\s+(?:provide|supply|approve|write|sign off)\b/i],
  ['constraint', /\b(?:must use|android|ios|python|wordpress|react)\b/i],
  ['audience', /\b(?:for|intended for)\s+(?:our\s+)?(?:staff|employees|technicians|customers|teams|students|users|small teams)\b/i],
]
const gaps: [string, RegExp, string, string, string][] = [
  ['timeline', patterns[2][1], 'Target delivery date', 'Timeline & Deadlines', 'What is the target delivery date?'],
  ['features', patterns[1][1], 'Core features', 'Scope & Deliverables', 'Which core features should be included?'],
  ['pages', /\b(?:pages?|screens?|gallery)\b/i, 'Pages or screens in scope', 'Scope & Deliverables', 'Which pages or screens are in scope?'],
  ['budget', patterns[3][1], 'Budget range', 'Budget & Constraints', 'What budget range should we plan around?'],
  ['platform', /\b(?:android|ios|hosting|platform|python|react|wordpress)\b/i, 'Platform or hosting requirements', 'Budget & Constraints', 'Are there any platform or hosting requirements?'],
  ['content_owner', patterns[4][1], 'Content owner and approver', 'Content & Responsibilities', 'Who will provide and approve the content?'],
  ['acceptance_criteria', /\b(?:acceptance|sign off when|accept when|done when)\b/i, 'Acceptance criteria', 'Acceptance Criteria', 'How will the work be accepted?'],
  ['target_users', patterns[6][1], 'Intended users', 'Project Goal', 'Who are the intended users?'],
]
const uid = () => crypto.randomUUID()

/** Runs entirely in memory when the server cannot be reached. All claims are source extracts. */
export function analyzeInBrowser(source: string): AnalysisResponse {
  const confirmed: AnalysisResponse['analysis']['confirmed'] = []
  const unclear: AnalysisResponse['analysis']['unclear'] = []
  const missing: AnalysisResponse['analysis']['missing'] = []
  const sections = new Map<string, AnalysisResponse['brief']['sections'][number]>()
  const checklist: AnalysisResponse['checklist'] = []
  const questions: AnalysisResponse['questions'] = []
  const flagged = new Set<string>()
  const safe: string[] = []
  const spanFor = (start: number, length: number): Span => ({
    start: Array.from(source.slice(0, start)).length,
    end: Array.from(source.slice(0, start + length)).length,
  })
  const addLine = (title: string, text: string, status: Status, quote: string | null, span: Span | null) => {
    let section = sections.get(title)
    if (!section) {
      section = { id: uid(), title, items: [] }
      sections.set(title, section)
    }
    section.items.push({ id: uid(), text, status, quote, quote_span: span, provenance: 'extracted' })
    checklist.push({ id: uid(), text: (status === 'missing' ? 'Confirm: ' : 'Review: ') + text,
      checked: false, linked_status: status, provenance: 'extracted' })
  }
  const ask = (question: string, quote: string | null) => questions.push({
    id: uid(), priority: questions.length + 1, question, related_quote: quote,
    why_it_matters: 'Clarifies expectations for delivery.', provenance: 'extracted',
  })
  for (const match of source.matchAll(/[^.!?\n]+(?:[.!?]+|$)/g)) {
    const raw = match[0], sentence = raw.trim()
    if (!sentence || sentence.length > 600 || /\b(?:ignore\s+(?:previous|prior|all|the)|system\s+prompt|invent\s+(?:a\s+|the\s+)?budget|override\s+(?:the\s+|your\s+)?rules)\b/i.test(sentence)) continue
    safe.push(sentence)
    const category = patterns.find(([, re]) => re.test(sentence))?.[0]
    const terms = [...sentence.matchAll(vague)]
    for (const term of terms) flagged.add(term[0].toLowerCase())
    if (!category) continue
    const start = (match.index ?? 0) + raw.indexOf(sentence)
    const span = spanFor(start, sentence.length)
    const open = terms.length > 0 || /\b(?:maybe|unsure|not yet|tbd|being discussed)\b/i.test(sentence)
    const title = ({ timeline: 'Timeline & Deadlines', budget: 'Budget & Constraints',
      constraint: 'Budget & Constraints', responsibility: 'Content & Responsibilities',
      audience: 'Project Goal' } as Record<string, string>)[category] ?? 'Scope & Deliverables'
    if (open) {
      unclear.push({ id: uid(), category: 'other', statement: sentence, quote: sentence,
        quote_span: span, reason: 'The wording leaves details open.', provenance: 'extracted' })
      addLine(title, sentence, 'unclear', sentence, span)
      ask('Could you clarify the expectations in this statement: “' + sentence + '”?', sentence)
    } else {
      confirmed.push({ id: uid(), category, statement: sentence, quote: sentence, quote_span: span, provenance: 'extracted' })
      addLine(title, sentence, 'confirmed', sentence, span)
    }
  }
  const sourceForGaps = safe.join('\n')
  for (const [category, re, statement, title, question] of gaps) {
    if (re.test(sourceForGaps)) continue
    missing.push({ id: uid(), category, statement, value: 'To be confirmed', provenance: 'extracted' })
    addLine(title, 'To be confirmed: ' + statement, 'missing', null, null)
    ask(question, null)
  }
  return { analysis_mode: 'rule_based', request_text: source, analysis: { confirmed, unclear, missing },
    brief: { summary: confirmed.slice(0, 2).map(c => c.statement).join(' ') || 'To be confirmed: project goal.',
      sections: [...sections.values()] }, checklist, questions,
    verification_meta: { verified_quotes_count: confirmed.length + unclear.length,
      rejected_unverified_claims_count: 0, rule_flagged_vague_terms: [...flagged] } }
}
