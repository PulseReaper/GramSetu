import { useState, type FormEvent } from 'react'
import { CircleHelp, ExternalLink, MessageSquarePlus, Phone, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useSearchParams } from 'react-router'
import { Button, Field, PageHeader, Panel, PanelHeader, RiskBadge } from '../components/ui'
import { useApp } from '../store/AppContext'

const helpArticles = [
  ['Offline field entry', 'Queue, reconnect and verify delivery without duplicate household events.'],
  ['Understanding risk reasons', 'Screening supports referral decisions; it never provides a diagnosis.'],
  ['Managing a water failure', 'Confirm the source, notify linked households and document retesting.'],
  ['Protecting safety reports', 'Use anonymous mode and never include identity details in the description.'],
  ['Language review workflow', 'Mark draft translations for human review before a production release.'],
]

export default function Support() {
  const { data, addSupportTicket, resolveTicket, activeRole } = useApp()
  const [searchParams] = useSearchParams()
  const sourcePage = searchParams.get('page')?.trim() || '/support'
  const [category, setCategory] = useState('Field workflow')
  const [description, setDescription] = useState(() => {
    const question = searchParams.get('question')?.trim()
    return question ? `Help question: ${question}\n\nWhat happened, and what did you expect? ` : ''
  })
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (description.trim().length < 12) { setError('Please provide at least 12 characters.'); return }
    addSupportTicket({ category, description: description.trim(), page: sourcePage })
    setDescription('')
    setError('')
    toast.success('Support ticket added to the queue.')
  }

  return <div className="page">
    <PageHeader eyebrow="HELP & SUPPORT · EVERY ROLE" title="Support desk" description="Search the offline help pack, queue a problem report and track responses. The floating Help button provides screen-specific steps on every page." />
    <div className="support-contact-strip"><a href="tel:+916800000000"><Phone size={17} /><span><strong>Programme helpline</strong><small>+91 68000 00000 · demo number</small></span></a><a href="https://wa.me/916800000000" target="_blank" rel="noreferrer"><MessageSquarePlus size={17} /><span><strong>WhatsApp support</strong><small>Opens a new conversation</small></span><ExternalLink size={14} /></a><a href="tel:112"><CircleHelp size={17} /><span><strong>Emergency 112</strong><small>For immediate danger only</small></span></a></div>
    <div className="module-two-column wide-left">
      <Panel flush><PanelHeader title="Ticket queue" description={`${data.tickets.filter((item) => item.status !== 'Resolved').length} open · automatic page/device details included`} /><div className="ticket-list">{data.tickets.map((ticket) => <article key={ticket.id}><div className="ticket-top"><span>{ticket.id.slice(0, 22)}</span><RiskBadge value={ticket.status} /></div><h3>{ticket.category}</h3><p>{ticket.description}</p><div className="ticket-meta"><span>{ticket.requester}</span><span>{ticket.page}</span><time>{new Date(ticket.createdAt).toLocaleString('en-IN')}</time></div>{ticket.status !== 'Resolved' && (activeRole === 'super_admin' || activeRole === 'district_officer') ? <Button variant="secondary" size="sm" onClick={() => resolveTicket(ticket.id)}>Mark resolved</Button> : null}</article>)}</div></Panel>
      <Panel flush><PanelHeader title="Report a problem" description={navigator.onLine ? 'Will enter the support queue' : 'Offline: queued on this device'} /><form className="padded-form" onSubmit={submit}><Field label="Category"><select value={category} onChange={(event) => setCategory(event.target.value)}><option>Field workflow</option><option>Offline sync</option><option>Incorrect record</option><option>Translation</option><option>Accessibility</option><option>Account access</option></select></Field><Field label="Description" error={error}><textarea rows={5} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What happened, and what did you expect?" /></Field><Field label="Optional screenshot" hint="File name only — the image is NOT stored or uploaded in this demo."><input type="file" accept="image/*" /></Field><Button type="submit">Create support ticket</Button></form></Panel>
    </div>
    <Panel flush><PanelHeader title="Searchable help pack" description="Available offline after the PWA is installed" /><div className="filter-bar"><div className="inline-search grow"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search help articles" aria-label="Search help articles" /></div></div><div className="help-article-list">{helpArticles.filter(([title, detail]) => `${title} ${detail}`.toLowerCase().includes(query.toLowerCase())).map(([title, detail]) => <details key={title}><summary><span><strong>{title}</strong><small>{detail}</small></span></summary><p>{detail} Use the role-specific guided tour from the Help panel, or queue a ticket if the steps do not resolve your issue.</p></details>)}</div></Panel>
  </div>
}
