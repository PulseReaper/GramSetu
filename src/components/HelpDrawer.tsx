import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { Bot, ChevronLeft, ChevronRight, CircleHelp, ExternalLink, Phone, Search, Send, X } from 'lucide-react'
import { useApp } from '../store/AppContext'
import { roleLabels } from '../data/accounts'
import { Button, cx, Field } from './ui'

type HelpTab = 'steps' | 'assistant' | 'tour' | 'faq' | 'report'

const faqs = [
  { roles: ['all'], q: 'What happens when I have no network?', a: 'Your entry is written to the on-device outbox with a UUID. It stays visible locally and is marked for sync. Do not clear browser storage before the queue is delivered.' },
  { roles: ['all'], q: 'Is the risk score a medical diagnosis?', a: 'No. Every score is screening support only. The reasons are shown so an ASHA worker or doctor can review them and make the clinical decision.' },
  { roles: ['asha', 'super_admin', 'district_officer'], q: 'How does a water alert reach a household?', a: 'Each household is linked to one or more source IDs. A failed test publishes WaterTestFailed once per linked household; the subscriber creates in-app and mock SMS alerts.' },
  { roles: ['doctor', 'asha', 'super_admin'], q: 'Does telemedicine need a live video call?', a: 'No. Vitals, attachment names, voice notes and the complaint travel as a store-and-forward packet. The doctor can reply later.' },
  { roles: ['citizen', 'super_admin'], q: 'How do I leave the safety screen quickly?', a: 'Use Quick exit. GramSetu is replaced immediately by a neutral notes screen. Emergency calling still requires your device dialler.' },
]

function answerFor(query: string): { text: string; confident: boolean } {
  const value = query.toLowerCase()
  if (value.includes('water') || value.includes('ପାଣି')) return { text: 'Open Drinking water → Record test. Enter the kit readings and save. If any screening limit fails, every household linked to that source receives an alert and a timeline entry automatically.', confident: true }
  if (value.includes('pregnan') || value.includes('anc') || value.includes('ଗର୍ଭ')) return { text: 'Open Maternal & child health → Register pregnancy. The LMP determines the estimated due date. Risk reasons are shown, and the family contact receives the same demo reminder as the mother.', confident: true }
  if (value.includes('offline') || value.includes('sync') || value.includes('network')) return { text: 'Use the Online button in the header to rehearse offline mode. New work remains in the local outbox. Reconnect and choose Sync now; idempotency keys stop duplicate processing.', confident: true }
  if (value.includes('sos') || value.includes('emergency') || value.includes('safety')) return { text: 'For immediate danger call 112. In Women safety, Silent SOS records a demo alert for the trusted circle and SHG leader. Quick exit replaces the app with a neutral screen.', confident: true }
  if (value.includes('doctor') || value.includes('telemedicine')) return { text: 'Create a case packet in Telemedicine with vitals and attachments. A doctor signs in with doctor@gramsetu.demo and replies from the same case queue; no live video is required.', confident: true }
  return { text: 'I am not confident enough to answer that from the offline help pack. I can create a human support handoff with this page and your question attached.', confident: false }
}

export function HelpDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { activeRole, addSupportTicket, language, data } = useApp()
  const location = useLocation()
  const [tab, setTab] = useState<HelpTab>('steps')
  const [query, setQuery] = useState('')
  const [messages, setMessages] = useState<Array<{ from: 'user' | 'assistant'; text: string }>>([])
  const [faqQuery, setFaqQuery] = useState('')
  const [tourStep, setTourStep] = useState(0)
  const [category, setCategory] = useState('Using this screen')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const drawerRef = useRef<HTMLElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const drawer = drawerRef.current
    const returnFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    const focusableSelector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    const handleKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !drawer) return
      const focusable = Array.from(drawer.querySelectorAll<HTMLElement>(focusableSelector)).filter((item) => item.getClientRects().length > 0)
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) {
        event.preventDefault()
        drawer.focus()
      } else if (event.shiftKey && (document.activeElement === first || document.activeElement === drawer)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === drawer)) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeys)
    document.body.style.overflow = 'hidden'
    const initialFocus = drawer?.querySelector<HTMLElement>(focusableSelector)
    ;(initialFocus ?? drawer)?.focus()
    return () => {
      document.removeEventListener('keydown', handleKeys)
      document.body.style.overflow = previousOverflow
      if (returnFocus?.isConnected) returnFocus.focus()
    }
  }, [open])

  const contextual = useMemo(() => {
    if (location.pathname.includes('water')) return ['Select the registered source used by the households.', 'Enter all six test-kit values; do not estimate missing readings.', 'Save and review the colour, text status, linked alerts and household timelines.']
    if (location.pathname.includes('maternal')) return ['Choose the household and woman, then enter the LMP.', 'Review the transparent risk reasons and estimated due date.', 'Save to create ANC reminders for the mother and family contact.']
    if (location.pathname.includes('household')) return ['Search by head of household, village or record code.', 'Open a household to see members, linked records and the shared timeline.', 'New module events appear here without another manual entry.']
    return ['Choose a task from the role-based navigation.', 'Required fields show an inline error before anything is saved.', 'Watch the outbox counter when offline, then sync after reconnecting.']
  }, [location.pathname])

  if (!open) return null

  const sendMessage = (event?: FormEvent) => {
    event?.preventDefault()
    const clean = query.trim()
    if (!clean) return
    const answer = answerFor(clean)
    setMessages((current) => [...current, { from: 'user', text: clean }, { from: 'assistant', text: answer.text }])
    setQuery('')
  }

  const submitTicket = (event: FormEvent) => {
    event.preventDefault()
    if (description.trim().length < 12) {
      setError('Please add at least 12 characters so the support team can reproduce the issue.')
      return
    }
    addSupportTicket({ category, description: `${description.trim()} · ${navigator.userAgent}`, page: location.pathname })
    setSubmitted(true)
    setError('')
    setDescription('')
  }

  const filteredFaqs = faqs.filter((item) =>
    (item.roles.includes('all') || item.roles.includes(activeRole)) &&
    `${item.q} ${item.a}`.toLowerCase().includes(faqQuery.toLowerCase()),
  )

  return (
    <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <aside ref={drawerRef} className="help-drawer" role="dialog" aria-modal="true" aria-labelledby="help-title" tabIndex={-1}>
        <div className="drawer-header">
          <div><span className="eyebrow">ROLE-AWARE SUPPORT</span><h2 id="help-title">How can we help?</h2><p>{roleLabels[activeRole]} · {location.pathname}</p></div>
          <button className="icon-button" onClick={onClose} aria-label="Close help"><X size={20} /></button>
        </div>
        <div className="help-tabs" role="tablist" aria-label="Help sections">
          {([['steps', 'Steps'], ['assistant', 'Assistant'], ['tour', 'Tour'], ['faq', 'FAQ'], ['report', 'Report']] as Array<[HelpTab, string]>).map(([value, label]) => (
            <button key={value} role="tab" aria-selected={tab === value} className={cx(tab === value && 'active')} onClick={() => setTab(value)}>{label}</button>
          ))}
        </div>
        <div className="drawer-content">
          {tab === 'steps' ? (
            <div>
              <div className="context-card"><CircleHelp size={22} /><div><h3>On this screen</h3><p>Offline help pack · available in {language.toUpperCase()}</p></div></div>
              <ol className="step-list">{contextual.map((step, index) => <li key={step}><span>{index + 1}</span><p>{step}</p></li>)}</ol>
              <div className="help-illustration" aria-label="Illustration of linked household records"><span>Water test</span><i>→</i><span>Domain event</span><i>→</i><span>12 households</span></div>
              <h3 className="help-subtitle">One tap emergency numbers</h3>
              <div className="emergency-grid"><a href="tel:112"><Phone size={16} />112 · Emergency</a><a href="tel:108"><Phone size={16} />108 · Ambulance</a><a href="tel:181"><Phone size={16} />181 · Women</a><a href="tel:1098"><Phone size={16} />1098 · Child</a></div>
            </div>
          ) : null}
          {tab === 'assistant' ? (
            <div className="assistant-panel">
              <div className="assistant-note"><Bot size={18} /><p>Answers use the built-in help docs. Low-confidence questions are handed to a human. No personal health data is sent to an external AI provider.</p></div>
              <div className="chat-log" aria-live="polite">
                {!messages.length ? <div className="chat-empty"><Bot size={28} /><h3>Ask about your work</h3><p>Try “How does a water alert reach a household?”</p></div> : null}
                {messages.map((message, index) => <div key={`${message.from}-${index}`} className={cx('chat-message', message.from)}>{message.text}</div>)}
              </div>
              {messages.length && messages.at(-1)?.text.includes('not confident') ? <Button variant="secondary" size="sm" onClick={() => { addSupportTicket({ category: 'Assistant handoff', description: 'Low-confidence help assistant question. Human follow-up requested.', page: location.pathname }); setTab('report') }}>Create human handoff</Button> : null}
              <form className="chat-input" onSubmit={sendMessage}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Type your question…" aria-label="Help assistant question" /><Button type="submit" aria-label="Send question"><Send size={17} /></Button></form>
            </div>
          ) : null}
          {tab === 'tour' ? (
            <div className="tour-panel">
              <span className="eyebrow">STEP {tourStep + 1} OF 4</span>
              <h3>{['Find your work', 'Enter once', 'Follow the links', 'Sync safely'][tourStep]}</h3>
              <p>{[
                'The navigation only shows services available to your current role. Use Search or Ctrl/⌘ K to find any household.',
                'Complete a module form once. The shared Household Record stores the location codes, member and source links.',
                'Open the household timeline to see the original event and every automatic alert or referral it created.',
                'When the network returns, deliver the queued outbox. Medical conflicts would require review; this demo never silently overwrites a health record.',
              ][tourStep]}</p>
              <div className="tour-progress">{[0, 1, 2, 3].map((step) => <span key={step} className={cx(step <= tourStep && 'done')} />)}</div>
              <div className="tour-actions"><Button variant="secondary" disabled={tourStep === 0} onClick={() => setTourStep((step) => Math.max(0, step - 1))}><ChevronLeft size={16} />Back</Button><Button onClick={() => tourStep === 3 ? setTourStep(0) : setTourStep((step) => step + 1)}>{tourStep === 3 ? 'Replay tour' : 'Next'}<ChevronRight size={16} /></Button></div>
            </div>
          ) : null}
          {tab === 'faq' ? (
            <div>
              <div className="inline-search"><Search size={17} /><input value={faqQuery} onChange={(event) => setFaqQuery(event.target.value)} placeholder="Search FAQs for your role" aria-label="Search frequently asked questions" /></div>
              <div className="faq-list">{filteredFaqs.map((item) => <details key={item.q}><summary>{item.q}</summary><p>{item.a}</p></details>)}</div>
              {!filteredFaqs.length ? <p className="muted">No matching FAQ. Use Report to ask the support desk.</p> : null}
            </div>
          ) : null}
          {tab === 'report' ? (
            submitted ? <div className="success-state"><CircleHelp size={28} /><h3>Ticket queued for the support desk</h3><p>It includes the page and device details. Open Support to track the demo queue.</p><Button variant="secondary" onClick={() => setSubmitted(false)}>Report another problem</Button></div> : (
              <form onSubmit={submitTicket} className="stack-form">
                <Field label="Category"><select value={category} onChange={(event) => setCategory(event.target.value)}><option>Using this screen</option><option>Offline sync</option><option>Incorrect record</option><option>Translation problem</option><option>Accessibility</option><option>Other</option></select></Field>
                <Field label="What happened?" error={error}><textarea rows={5} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Steps, expected result, and what you saw" /></Field>
                <Field label="Optional screenshot" hint="File name only — the image is NOT stored or uploaded in this demo."><input type="file" accept="image/*" /></Field>
                <div className="metadata-note">Page: {location.pathname}<br />Browser and language metadata will be attached.</div>
                <Button type="submit">Queue support ticket</Button>
              </form>
            )
          ) : null}
        </div>
        <div className="drawer-footer"><a href="tel:+916800000000"><Phone size={15} />Call helpline</a><a href="https://wa.me/916800000000" target="_blank" rel="noreferrer">WhatsApp<ExternalLink size={14} /></a><span>{data.tickets.length} tickets</span></div>
      </aside>
    </div>
  )
}
