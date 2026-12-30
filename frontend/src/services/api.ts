import type { AnalysisResponse } from '../types/brief'

export async function analyzeRequest(text: string): Promise<AnalysisResponse> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 80000)
  try {
    const base = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
    const response = await fetch(base + '/api/analyze', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_text: text }), signal: controller.signal,
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { detail?: string }
      throw new Error(body.detail || `Analysis failed (HTTP ${response.status}). Please try again.`)
    }
    const data = await response.json() as Partial<AnalysisResponse>
    if (!data || typeof data.request_text !== 'string' || !data.analysis || !data.brief || !data.verification_meta) {
      throw new Error('Received an invalid response from the analysis service. Please try again.')
    }
    return data as AnalysisResponse
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw new Error('Analysis timed out. Please try again.')
    if (error instanceof TypeError) throw new Error('Cannot reach the analysis service. Check the connection and try again.')
    throw error
  } finally { window.clearTimeout(timer) }
}
