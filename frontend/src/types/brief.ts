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
  quote_span: Span | null; provenance: Provenance
}
export interface BriefSection { id: string; title: string; items: BriefItem[] }
export interface ChecklistItem {
  id: string; text: string; checked: boolean; linked_status: Status; provenance: Provenance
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
  return { analysisMode: data.analysis_mode ?? 'ai', source: data.request_text, findings, brief: data.brief, checklist: data.checklist,
    questions: data.questions, verification: data.verification_meta }
}
