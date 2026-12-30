export type Status = 'confirmed' | 'unclear' | 'missing'
export type Provenance = 'extracted' | 'added_by_user'
export interface Span { start: number; end: number }
export interface Finding {
  id: string; category: string; statement: string; status: Status
  quote: string | null; quote_span: Span | null; reason?: string
  provenance: Provenance; value?: 'To be confirmed'
}
export interface BriefItem {
  id: string; text: string; status: Status; quote: string | null
  quote_span: Span | null; provenance: Provenance; findingId?: string
}
export interface BriefSection { id: string; title: string; items: BriefItem[] }
export interface ChecklistItem {
  id: string; text: string; checked: boolean; linked_status: Status; provenance: Provenance; findingId?: string
}
export interface ClientQuestion {
  id: string; priority: number; question: string; why_it_matters: string
  related_quote: string | null; provenance: Provenance
}
type ApiFinding = {
  id: string; category: string; statement: string; quote?: string; quote_span?: Span
  reason?: string; value?: 'To be confirmed'; provenance: 'extracted'
}
export interface AnalysisResponse {
  analysis_mode?: 'ai' | 'rule_based'
  request_text: string
  analysis: { confirmed: ApiFinding[]; unclear: ApiFinding[]; missing: ApiFinding[] }
  brief: { summary: string; sections: BriefSection[] }
  checklist: ChecklistItem[]
  questions: ClientQuestion[]
  verification_meta: {
    verified_quotes_count: number; rejected_unverified_claims_count: number; rule_flagged_vague_terms: string[]
  }
}
export interface Workspace {
  analysisMode?: 'ai' | 'rule_based'
  source: string; findings: Finding[]; brief: AnalysisResponse['brief']
  summaryProvenance?: Provenance
  checklist: ChecklistItem[]; questions: ClientQuestion[]
  verification: AnalysisResponse['verification_meta']
}
export function toWorkspace(data: AnalysisResponse): Workspace {
  const findings = (['confirmed', 'unclear', 'missing'] as const).flatMap(status =>
    data.analysis[status].map(item => ({ ...item, status, quote: item.quote ?? null, quote_span: item.quote_span ?? null })))
  const spanToFinding = new Map<string, string>()
  const missingToFinding = new Map<string, string>()
  for (const f of findings) {
    if (f.quote_span) spanToFinding.set(`${f.quote_span.start}:${f.quote_span.end}`, f.id)
    else if (f.status === 'missing') {
      if (f.category !== 'other') missingToFinding.set(f.category, f.id)
      missingToFinding.set(f.statement.trim().toLowerCase(), f.id)
    }
  }
  const sections = data.brief.sections.map(s => ({
    ...s,
    items: s.items.map(i => {
      let findingId: string | undefined
      if (i.quote_span) findingId = spanToFinding.get(`${i.quote_span.start}:${i.quote_span.end}`)
      else if (i.status === 'missing') {
        const raw = i.text.replace(/^To be confirmed:\s*/i, '').trim().toLowerCase()
        findingId = missingToFinding.get(raw.replaceAll(' ', '_')) ?? missingToFinding.get(raw)
      }
      return findingId ? { ...i, findingId } : i
    }),
  }))
  return {
    analysisMode: data.analysis_mode ?? 'ai',
    source: data.request_text,
    findings,
    brief: { ...data.brief, sections },
    checklist: data.checklist,
    questions: data.questions,
    verification: data.verification_meta,
  }
}
