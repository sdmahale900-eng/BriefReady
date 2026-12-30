import { describe, expect, it, vi, afterEach } from 'vitest'
import { analyzeInBrowser } from './browserRules'
import { analyzeRequest } from './api'

afterEach(() => vi.unstubAllGlobals())
describe('connection fallback', () => {
  it('preserves exact Unicode source spans and open decisions', () => {
    const source = '🚀 Build a modern website quickly. The budget is $500.'
    const result = analyzeInBrowser(source)
    expect(result.analysis_mode).toBe('rule_based')
    expect(result.analysis.unclear.length).toBeGreaterThan(0)
    expect(result.analysis.missing.some(x => x.category === 'budget')).toBe(false)
    for (const item of [...result.analysis.confirmed, ...result.analysis.unclear]) {
      const span = item.quote_span!
      expect(Array.from(source).slice(span.start, span.end).join('')).toBe(item.quote)
    }
  })
  it('uses local rules on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const result = await analyzeRequest('Build a website with a contact page.')
    expect(result.analysis_mode).toBe('rule_based')
    expect(result.analysis.confirmed.length).toBeGreaterThan(0)
  })
  it('preserves rate-limit errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429,
      json: async () => ({ detail: 'Too many requests' }) }))
    await expect(analyzeRequest('Build a website.')).rejects.toThrow('Too many requests')
  })
})
