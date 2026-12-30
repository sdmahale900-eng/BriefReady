import type { AnalysisResponse } from '../types/brief'
import { analyzeInBrowser } from './browserRules'

export async function analyzeRequest(text: string): Promise<AnalysisResponse> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 110000)
  try {
    // Same-origin on Vercel; Vite proxies this path during local development.
    const response = await fetch('/api/analyze', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_text: text }), signal: controller.signal,
    })
    if ([502, 503, 504].includes(response.status)) return analyzeInBrowser(text)
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { detail?: string }
      throw new Error(body.detail || `Analysis failed (HTTP ${response.status}). Please try again.`)
    }
    let data: Partial<AnalysisResponse>
    try { data = await response.json() as Partial<AnalysisResponse> }
    catch (error) {
      if (error instanceof SyntaxError) return analyzeInBrowser(text)
      throw error
    }
    if (!data || typeof data.request_text !== 'string' || !data.analysis || !data.brief || !data.verification_meta) {
      return analyzeInBrowser(text)
    }
    return data as AnalysisResponse
  } catch (error) {
    // Keep rate limits and validation errors visible. Network failures can still
    // produce a transparent, local draft without sending the text elsewhere.
    if (error instanceof TypeError || (error instanceof Error && error.name === 'AbortError')) {
      return analyzeInBrowser(text)
    }
    throw error
  } finally { window.clearTimeout(timer) }
}
