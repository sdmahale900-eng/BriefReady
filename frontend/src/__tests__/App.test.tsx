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
    await user.click(screen.getByRole('button', { name: '“website”' }))
    expect(document.querySelector('mark')).toBeNull()
  })
  it('marks edits as user additions and removes their source quote', async () => {
    const { user } = await review()
    const card = screen.getByRole('button', { name: '“website”' }).closest('article')!
    await user.click(within(card).getByRole('button', { name: /^Edit/ }))
    await user.type(screen.getByLabelText('Edit finding'), ' redesign')
    expect(within(card).getByText('Added by user')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: '“website”' })).not.toBeInTheDocument()
  })
  it('shows quotes in brief editor, preserves status on edit, and supports summary badge on copy', async () => {
    const { user } = await review()
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    await user.click(screen.getByRole('tab', { name: /Draft Brief/ }))
    expect(screen.getByRole('button', { name: '“website”' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit summary' }))
    await user.type(screen.getByLabelText('Edit summary'), ' updated')
    await user.click(screen.getByRole('button', { name: /Copy Brief \(Plain Text\)/ }))
    expect(write).toHaveBeenCalledWith(expect.stringContaining('website updated [Added by user]'))
    expect(write).toHaveBeenCalledWith(expect.stringContaining('(quote: "website")'))
  })
  it('does not mark checklist item as user-added just for checking it', async () => {
    const { user } = await review()
    await user.click(screen.getByRole('tab', { name: /Draft Brief/ }))
    const checkbox = screen.getByRole('checkbox', { name: 'Confirm website' })
    await user.click(checkbox)
    expect(checkbox).toBeChecked()
    expect(checkbox.closest('.edit-line')!).not.toHaveTextContent('Added by user')
  })
  it('warns on possible PII before analysis', async () => {
    const user = userEvent.setup()
    render(<App/>)
    await user.type(screen.getByLabelText('Client request'), 'Contact me at alice@example.com for the site.')
    expect(screen.getByRole('alert')).toHaveTextContent('email address')
  })
  it('syncs finding edit into brief editor and asks confirmation before resetting dirty workspace', async () => {
    const { user } = await review()
    const card = screen.getByRole('button', { name: '“website”' }).closest('article')!
    await user.click(within(card).getByRole('button', { name: /^Edit/ }))
    await user.type(screen.getByLabelText('Edit finding'), ' redesign')
    await user.click(screen.getByRole('tab', { name: /Draft Brief/ }))
    expect(screen.getByText('website redesign')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '“website”' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Reset$/ }))
    expect(screen.getByRole('alertdialog', { name: 'Confirm reset' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('website redesign')).toBeInTheDocument()
  })
  it('toggles between light and dark themes and updates html data-theme', async () => {
    const user = userEvent.setup()
    document.documentElement.setAttribute('data-theme', 'light')
    render(<App/>)
    const toggle = screen.getByRole('button', { name: /Switch to dark mode/i })
    await user.click(toggle)
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(screen.getByRole('button', { name: /Switch to light mode/i })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: /Switch to light mode/i }))
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })
  it('renders logo in header and BriefReady title in hero section', () => {
    render(<App/>)
    const header = document.querySelector('header')!
    const brand = within(header).getByRole('link', { name: 'BriefReady service' })
    expect(brand.querySelector('img')).toHaveAttribute('src', '/briefready-logo.png')
    expect(within(header).getByText('BriefReady')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'sdmahale900@gmail.com' })).toHaveAttribute('href', 'mailto:sdmahale900@gmail.com')
    const hero = document.querySelector('.hero')!
    expect(within(hero as HTMLElement).getByRole('heading', { level: 1, name: 'BriefReady' })).toBeInTheDocument()
  })
  it('switches intake tabs and loads a sample back into the paste tab', async () => {
    const user = userEvent.setup()
    render(<App/>)
    await user.click(screen.getByRole('tab', { name: 'How It Works & Labels' }))
    expect(screen.getByText('How BriefReady reads a request')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Sample Requests' }))
    await user.click(screen.getByRole('button', { name: /Short & Vague/ }))
    expect(screen.getByLabelText('Client request')).toHaveValue(source)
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
