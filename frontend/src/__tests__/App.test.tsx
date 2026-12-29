import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import type { AnalysisResponse } from '../types/brief'

const source = 'Build a modern website quickly.'
const response: AnalysisResponse = {
  request_text: source,
  analysis: {
    confirmed: [{ id: 'c', category: 'deliverable', statement: 'website', quote: 'website',
      quote_span: { start: 15, end: 22 }, provenance: 'extracted' }],
    unclear: [{ id: 'u', category: 'style', statement: 'modern', quote: 'modern',
      quote_span: { start: 8, end: 14 }, reason: 'Style is open.', provenance: 'extracted' }],
    missing: [{ id: 'm', category: 'budget', statement: 'Budget', value: 'To be confirmed', provenance: 'extracted' }],
  },
  brief: { summary: 'website', sections: [{ id: 's', title: 'Scope & Deliverables', items: [{
    id: 'b', text: 'website', status: 'confirmed', quote: 'website', quote_span: { start: 15, end: 22 }, provenance: 'extracted',
  }] }] },
  checklist: [{ id: 'k', text: 'Confirm website', checked: false, linked_status: 'confirmed', provenance: 'extracted' }],
  questions: [{ id: 'q', priority: 1, question: 'What budget should we plan around?', why_it_matters: 'Sets scope.',
    related_quote: null, provenance: 'extracted' }],
  verification_meta: { verified_quotes_count: 2, rejected_unverified_claims_count: 0, rule_flagged_vague_terms: ['modern'] },
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

async function review() {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => response })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<App/>)
  await user.click(screen.getByRole('button', { name: /Short & Vague/ }))
  expect(screen.getByLabelText('Client request')).toHaveValue(source)
  await user.click(screen.getByRole('button', { name: /Analyse Request/ }))
  await screen.findByText('Request findings')
  return { user, fetchMock }
}

describe('review workspace', () => {
  it('loads a sample, analyses it, and highlights exact source quotes', async () => {
    const { user, fetchMock } = await review()
    expect(fetchMock).toHaveBeenCalledWith('/api/analyze', expect.objectContaining({
      body: JSON.stringify({ request_text: source }),
    }))
    expect(screen.getByText('confirmed', { selector: '.status-pill' })).toBeInTheDocument()
    expect(screen.getByText('unclear', { selector: '.status-pill' })).toBeInTheDocument()
    expect(screen.getByText('missing', { selector: '.status-pill' })).toBeInTheDocument()
    await user.hover(screen.getByRole('button', { name: '“modern”' }))
    expect(document.querySelector('mark')).toHaveTextContent('modern')
    await user.click(screen.getByRole('button', { name: '“website”' }))
    expect(document.querySelector('mark')).toHaveTextContent('website')
  })
  it('marks edits as user additions and removes their source quote', async () => {
    const { user } = await review()
    const card = screen.getByRole('button', { name: '“website”' }).closest('article')!
    await user.click(within(card).getByRole('button', { name: 'Edit' }))
    await user.type(screen.getByLabelText('Edit finding'), ' redesign')
    expect(within(card).getByText('Added by user')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: '“website”' })).not.toBeInTheDocument()
  })
  it('copies the brief and client questions', async () => {
    const { user } = await review()
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    await user.click(screen.getByRole('tab', { name: /Draft Brief/ }))
    await user.click(screen.getByRole('button', { name: /Copy Brief \(Plain Text\)/ }))
    expect(write).toHaveBeenCalledWith(expect.stringContaining('Draft: review and confirm with client'))
    await user.click(screen.getByRole('tab', { name: /Client Questions/ }))
    await user.click(screen.getByRole('button', { name: 'Copy Questions for Client' }))
    expect(write).toHaveBeenCalledWith(expect.stringContaining('1. What budget should we plan around?'))
  })
})
