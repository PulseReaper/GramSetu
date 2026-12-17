import { useRef, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight, CircleHelp, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useSearchParams } from 'react-router'
import { Button, EmptyState, Field, PageHeader, Panel, PanelHeader, RiskBadge } from '../components/ui'
import { errorMessage } from '../lib/api'
import { useSession } from '../modules/auth/session'
import { useCreateSupportTicket, useResolveSupportTicket, useSupportTickets } from '../modules/support/hooks'

const helpArticles = [
  ['Offline field entry', 'Queue, reconnect and verify delivery without duplicate household events.'],
  ['Understanding risk reasons', 'Screening supports referral decisions; it never provides a diagnosis.'],
  ['Managing a water failure', 'Confirm the source, notify linked households and document retesting.'],
  ['Protecting safety reports', 'Use anonymous mode and never include identity details in the description.'],
  ['Language review workflow', 'Mark draft translations for human review before a production release.'],
]

const statusLabels = {
  open: 'Open',
  assigned: 'Assigned',
  resolved: 'Resolved',
} as const

export default function Support() {
  const { user } = useSession()
  const [searchParams] = useSearchParams()
  const sourcePage = searchParams.get('page')?.trim() || '/support'
  const [category, setCategory] = useState('Field workflow')
  const [description, setDescription] = useState(() => {
    const question = searchParams.get('question')?.trim()
    return question ? `Help question: ${question}\n\nWhat happened, and what did you expect? ` : ''
  })
  const [query, setQuery] = useState('')
  const [formError, setFormError] = useState('')
  const [resolutionError, setResolutionError] = useState('')
  const [cursors, setCursors] = useState<string[]>([])
  const pendingSubmission = useRef<{ fingerprint: string; idempotencyKey: string } | null>(null)
  const createTicket = useCreateSupportTicket()
  const resolveTicket = useResolveSupportTicket()
  const tickets = useSupportTickets({ limit: 10, cursor: cursors.at(-1) })
  const items = tickets.data?.items ?? []
  const canResolve = user?.role === 'super_admin' || user?.role === 'district_officer'
  const filteredArticles = helpArticles.filter(([title, detail]) => `${title} ${detail}`.toLowerCase().includes(query.toLowerCase()))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmedDescription = description.trim()
    if (trimmedDescription.length < 12) {
      setFormError('Please provide at least 12 characters.')
      return
    }

    const fingerprint = JSON.stringify([category, trimmedDescription, sourcePage])
    if (pendingSubmission.current?.fingerprint !== fingerprint) {
      pendingSubmission.current = { fingerprint, idempotencyKey: crypto.randomUUID() }
    }
    setFormError('')
    try {
      const result = await createTicket.mutateAsync({
        category,
        description: trimmedDescription,
        page: sourcePage,
        idempotencyKey: pendingSubmission.current.idempotencyKey,
      })
      pendingSubmission.current = null
      setDescription('')
      setCursors([])
      if ('queued' in result) {
        toast.info('Support ticket queued on this device. It is not server-saved yet; reconnect and synchronize.')
      } else {
        toast.success('Support ticket saved.')
      }
    } catch (cause) {
      setFormError(errorMessage(cause))
    }
  }

  const resolve = async (id: string) => {
    setResolutionError('')
    try {
      await resolveTicket.mutateAsync(id)
      toast.success('Support ticket marked resolved.')
    } catch (cause) {
      setResolutionError(errorMessage(cause))
    }
  }

  return <div className="page">
    <PageHeader eyebrow="HELP & SUPPORT · EVERY ROLE" title="Support desk" description="Search the offline help pack, save a problem report and track its status. The floating Help button provides screen-specific steps on every page." />
    <div className="support-contact-strip"><a href="tel:112"><CircleHelp size={17} /><span><strong>Emergency 112</strong><small>For immediate danger only · not a programme support number</small></span></a></div>
    <div className="module-two-column wide-left">
      <Panel flush>
        <PanelHeader title={canResolve ? 'Ticket queue' : 'My tickets'} description={`${items.filter((item) => item.status !== 'resolved').length} open on this page · saved ticket history`} />
        {tickets.isLoading ? <div className="page-loader" aria-label="Loading support tickets"><span /><span /><span /></div> : null}
        {tickets.error ? <EmptyState title="Tickets could not be loaded" description={errorMessage(tickets.error)} actionLabel="Retry" onAction={() => tickets.refetch()} /> : null}
        {!tickets.isLoading && !tickets.error && !items.length ? <EmptyState title="No support tickets" description={canResolve ? 'There are no tickets in your authorized scope on this page.' : 'Submit the problem report form when you need help. Your saved tickets will appear here.'} /> : null}
        {!tickets.error && items.length ? <div className="ticket-list">{items.map((ticket) => <article key={ticket.id}>
          <div className="ticket-top"><span>{ticket.id.slice(0, 22)}</span><RiskBadge value={statusLabels[ticket.status]} /></div>
          <h3>{ticket.category}</h3>
          <p>{ticket.description}</p>
          <div className="ticket-meta">
            <span>{ticket.requester ? `${ticket.requester.name}${ticket.requester.email ? ` · ${ticket.requester.email}` : ''}` : 'Submitted by you'}</span>
            <span>{ticket.page ?? 'No source page'}</span>
            <time>{new Date(ticket.createdAt).toLocaleString('en-IN')}</time>
          </div>
          {ticket.status !== 'resolved' && canResolve ? <Button variant="secondary" size="sm" loading={resolveTicket.isPending && resolveTicket.variables === ticket.id} disabled={resolveTicket.isPending} onClick={() => resolve(ticket.id)}>Mark resolved</Button> : null}
        </article>)}</div> : null}
        {resolutionError ? <div className="form-error-banner">{resolutionError}</div> : null}
        <div className="pagination"><span>{items.length} tickets on this page</span><div><Button variant="secondary" size="sm" disabled={!cursors.length || tickets.isFetching} onClick={() => setCursors((value) => value.slice(0, -1))}><ChevronLeft size={15} />Previous</Button><span>Page {cursors.length + 1}</span><Button variant="secondary" size="sm" disabled={!tickets.data?.nextCursor || tickets.isFetching} onClick={() => { if (tickets.data?.nextCursor) setCursors((value) => [...value, tickets.data!.nextCursor!]) }}>Next<ChevronRight size={15} /></Button></div></div>
      </Panel>
      <Panel flush>
        <PanelHeader title="Report a problem" description="Saved to the persistent support queue; retrying the same submission will not create a duplicate." />
        <form className="padded-form" onSubmit={submit}>
          <Field label="Category"><select value={category} onChange={(event) => setCategory(event.target.value)}><option>Field workflow</option><option>Offline sync</option><option>Incorrect record</option><option>Translation</option><option>Accessibility</option><option>Account access</option></select></Field>
          <Field label="Description" error={formError} hint="Screenshots are not yet accepted. Include any relevant error text in your description."><textarea rows={5} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What happened, and what did you expect?" minLength={12} maxLength={5000} required /></Field>
          <Button type="submit" loading={createTicket.isPending}>Create support ticket</Button>
        </form>
      </Panel>
    </div>
    <Panel flush><PanelHeader title="Searchable help pack" description="Available offline after the PWA is installed" /><div className="filter-bar"><div className="inline-search grow"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search help articles" aria-label="Search help articles" /></div></div><div className="help-article-list">{filteredArticles.map(([title, detail]) => <details key={title}><summary><span><strong>{title}</strong><small>{detail}</small></span></summary><p>{detail} Use the role-specific guided tour from the Help panel, or queue a ticket if the steps do not resolve your issue.</p></details>)}{!filteredArticles.length ? <EmptyState title="No matching help articles" description="Try a broader search or submit a support ticket with the details of your problem." /> : null}</div></Panel>
  </div>
}
