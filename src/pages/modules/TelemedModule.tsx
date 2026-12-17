import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Send, Stethoscope } from 'lucide-react'
import { toast } from 'sonner'
import type { TelemedicineCaseDto } from '@contracts/api'
import { Button, EmptyState, Field, PageHeader, Panel, PanelHeader, RiskBadge } from '../../components/ui'
import { errorMessage } from '../../lib/api'
import { useHousehold, useHouseholds } from '../../modules/households/api'
import { useSession } from '../../modules/auth/session'
import {
  useCreateTelemedicineCase,
  useReplyTelemedicineCase,
  useTelemedicineCases,
} from '../../modules/telemedicine/api'
import { useApp } from '../../store/AppContext'

const statusLabels = {
  awaiting_doctor: 'Awaiting doctor',
  advice_received: 'Advice received',
  closed: 'Closed',
} as const

const defaultVitals = 'Temp 98.6°F · BP 120/80 · SpO₂ 98%'

export function TelemedModule() {
  const { user } = useSession()
  const { effectiveOnline } = useApp()
  const [cursors, setCursors] = useState<string[]>([])
  const cases = useTelemedicineCases({ limit: 20, cursor: cursors.at(-1) })
  const replyMutation = useReplyTelemedicineCase()
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})
  const replySubmissions = useRef<Record<string, { fingerprint: string; idempotencyKey: string }>>({})
  const [replyError, setReplyError] = useState<{ caseId: string; message: string } | null>(null)
  const items = cases.data?.items ?? []
  const canCreate = user?.role === 'asha' || user?.role === 'super_admin'
  const canReply = user?.role === 'doctor'
  const canOpenHousehold = user?.role === 'asha' || user?.role === 'super_admin'
  const awaiting = items.filter((item) => item.status === 'awaiting_doctor').length

  const sendReply = async (event: FormEvent, item: TelemedicineCaseDto) => {
    event.preventDefault()
    const body = (replyDrafts[item.id] ?? '').trim()
    if (body.length < 6) return
    const previous = replySubmissions.current[item.id]
    if (!previous || previous.fingerprint !== body) {
      replySubmissions.current[item.id] = { fingerprint: body, idempotencyKey: crypto.randomUUID() }
    }
    setReplyError(null)
    try {
      await replyMutation.mutateAsync({
        caseId: item.id,
        body,
        idempotencyKey: replySubmissions.current[item.id].idempotencyKey,
      })
      delete replySubmissions.current[item.id]
      setReplyDrafts((current) => ({ ...current, [item.id]: '' }))
      toast.success('Doctor advice saved and added to the household timeline.')
    } catch (cause) {
      setReplyError({ caseId: item.id, message: errorMessage(cause) })
    }
  }

  return <div className="page">
    <PageHeader eyebrow="MODULE 03 · STORE-AND-FORWARD" title="Telemedicine case packets" description="Symptoms and vitals are saved as one authorized case packet. A facility doctor replies asynchronously; no live video call or continuous connection is required." />
    <div className="module-two-column wide-left">
      <Panel flush>
        <PanelHeader title="Doctor consultation queue" description={`${awaiting} awaiting review on this page · ${canReply ? 'Doctor reply enabled' : 'Read-only case tracking'} · refreshes every 10 seconds`} />
        {cases.isLoading ? <div className="page-loader" aria-label="Loading telemedicine cases"><span /><span /><span /></div> : null}
        {cases.error ? <EmptyState title="Case queue could not be loaded" description={errorMessage(cases.error)} actionLabel="Retry" onAction={() => void cases.refetch()} /> : null}
        {!cases.isLoading && !cases.error && !items.length ? <EmptyState title="No case packets in your scope" description={canCreate ? 'Save the first case packet from an authorized household and member.' : 'Packets routed to your facility will appear here.'} /> : null}
        {!cases.error && items.length ? <div className="case-list">{items.map((item) => <article key={item.id}>
          <div className="case-header"><div><span className="eyebrow">{item.id.slice(0, 18)}</span>{canOpenHousehold ? <Link to={`/households/${item.householdId}`}>{item.patientName} · {item.village}</Link> : <strong>{item.patientName} · {item.village}</strong>}</div><RiskBadge value={statusLabels[item.status]} /></div>
          <h3>{item.chiefComplaint}</h3>
          <p><strong>Vitals:</strong> {item.vitals}</p>
          <div className="ticket-meta"><span>{item.facilityName}</span><span>{item.callbackRequested ? 'Callback requested' : 'No callback requested'}</span><time>{new Date(item.createdAt).toLocaleString('en-IN')}</time></div>
          {item.messages.map((message) => <div className="doctor-reply" key={message.id}><strong>{message.senderName} · Advice</strong><p>{message.body}</p><small>{new Date(message.createdAt).toLocaleString('en-IN')}</small></div>)}
          {canReply && item.status === 'awaiting_doctor' ? <form className="reply-form" onSubmit={(event) => void sendReply(event, item)}>
            <textarea rows={3} value={replyDrafts[item.id] ?? ''} onChange={(event) => setReplyDrafts((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Advice, prescription note, or referral instructions" aria-label={`Reply to ${item.patientName}`} minLength={6} maxLength={5000} required />
            {replyError?.caseId === item.id ? <p className="field-error" role="alert">{replyError.message}</p> : null}
            <Button size="sm" type="submit" loading={replyMutation.isPending && replyMutation.variables?.caseId === item.id} disabled={replyMutation.isPending || (replyDrafts[item.id] ?? '').trim().length < 6}><Send size={15} />Send advice</Button>
          </form> : null}
          {!canReply && item.status === 'awaiting_doctor' ? <span className="muted">Awaiting doctor review</span> : null}
        </article>)}</div> : null}
        <div className="pagination"><span>{cases.isFetching && !cases.isLoading ? 'Refreshing…' : `${items.length} cases on this page`}</span><div><Button variant="secondary" size="sm" disabled={!cursors.length || cases.isFetching} onClick={() => setCursors((value) => value.slice(0, -1))}><ChevronLeft size={15} />Previous</Button><span>Page {cursors.length + 1}</span><Button variant="secondary" size="sm" disabled={!cases.data?.nextCursor || cases.isFetching} onClick={() => { if (cases.data?.nextCursor) setCursors((value) => [...value, cases.data!.nextCursor!]) }}>Next<ChevronRight size={15} /></Button></div></div>
      </Panel>
      {canCreate ? <NewCasePacketForm effectiveOnline={effectiveOnline} /> : <Panel flush><PanelHeader title="Facility review" description="Only the doctor assigned to the receiving facility can reply." /><div className="padded-form"><div className="privacy-note"><Stethoscope size={16} />Review the complaint and recorded vitals, then save clear advice or referral instructions. Advice is persisted with an audit entry and household timeline event.</div></div></Panel>}
    </div>
  </div>
}

function NewCasePacketForm({ effectiveOnline }: { effectiveOnline: boolean }) {
  const households = useHouseholds({ limit: 50 })
  const householdItems = households.data?.items ?? []
  const [householdId, setHouseholdId] = useState('')
  const selectedHouseholdId = householdItems.some((item) => item.id === householdId) ? householdId : (householdItems[0]?.id ?? '')
  const householdDetail = useHousehold(selectedHouseholdId || undefined)
  const members = householdDetail.data?.members ?? []
  const [memberId, setMemberId] = useState('')
  const selectedMemberId = members.some((member) => member.id === memberId) ? memberId : (members[0]?.id ?? '')
  const [complaint, setComplaint] = useState('')
  const [vitals, setVitals] = useState(defaultVitals)
  const [callback, setCallback] = useState(false)
  const [formError, setFormError] = useState('')
  const [queuedWrite, setQueuedWrite] = useState<string | null>(null)
  const pendingSubmission = useRef<{ fingerprint: string; idempotencyKey: string } | null>(null)
  const createCase = useCreateTelemedicineCase()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmedComplaint = complaint.trim()
    const trimmedVitals = vitals.trim()
    if (!selectedHouseholdId || !selectedMemberId || trimmedComplaint.length < 8 || !trimmedVitals) {
      setFormError('Select a household and patient, then add a complaint of at least 8 characters and the available vitals.')
      return
    }
    const fingerprint = JSON.stringify([selectedHouseholdId, selectedMemberId, trimmedComplaint, trimmedVitals, callback])
    if (pendingSubmission.current?.fingerprint !== fingerprint) {
      pendingSubmission.current = { fingerprint, idempotencyKey: crypto.randomUUID() }
    }
    setFormError('')
    try {
      const result = await createCase.mutateAsync({
        householdId: selectedHouseholdId,
        memberId: selectedMemberId,
        chiefComplaint: trimmedComplaint,
        vitals: trimmedVitals,
        callbackRequested: callback,
        idempotencyKey: pendingSubmission.current.idempotencyKey,
      })
      pendingSubmission.current = null
      setComplaint('')
      setVitals(defaultVitals)
      setCallback(false)
      if ('queued' in result) {
        setQueuedWrite(result.queueKey)
        toast.info('Case packet queued on this device. It is not server-saved yet; reconnect and synchronize.')
      } else {
        setQueuedWrite(null)
        toast.success('Case packet saved and routed to the receiving facility.')
      }
    } catch (cause) {
      setFormError(errorMessage(cause))
    }
  }

  return <Panel flush>
    <PanelHeader title="New case packet" description={effectiveOnline ? 'Saved to MySQL with transactional audit and outbox records' : 'Offline: queued on this device until server acknowledgement'} />
    {households.isLoading ? <div className="page-loader" aria-label="Loading patient households"><span /><span /><span /></div> : null}
    {households.error ? <EmptyState title="Patient list unavailable" description={errorMessage(households.error)} actionLabel="Retry" onAction={() => void households.refetch()} /> : null}
    {!households.isLoading && !households.error && !householdItems.length ? <EmptyState title="No authorized households" description="Register a household in your assigned village before creating a telemedicine packet." /> : null}
    {!households.error && householdItems.length ? <form className="padded-form" onSubmit={submit}>
      <Field label="Household"><select value={selectedHouseholdId} onChange={(event) => { setHouseholdId(event.target.value); setMemberId('') }} required>{householdItems.map((item) => <option key={item.id} value={item.id}>{item.headName} · {item.location.village}</option>)}</select></Field>
      {householdDetail.error ? <div className="form-error-banner">{errorMessage(householdDetail.error)} <button type="button" className="text-link" onClick={() => void householdDetail.refetch()}>Retry</button></div> : null}
      <Field label="Patient" hint={householdDetail.isLoading ? 'Loading household members…' : undefined}><select value={selectedMemberId} onChange={(event) => setMemberId(event.target.value)} disabled={!members.length || householdDetail.isLoading} required>{members.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.age} years</option>)}</select></Field>
      <Field label="Chief complaint"><textarea rows={4} value={complaint} onChange={(event) => setComplaint(event.target.value)} placeholder="Symptoms, duration, relevant history" minLength={8} maxLength={5000} required /></Field>
      <Field label="Vitals"><textarea rows={2} value={vitals} onChange={(event) => setVitals(event.target.value)} maxLength={2000} required /></Field>
      <label className="check-field"><input type="checkbox" checked={callback} onChange={(event) => setCallback(event.target.checked)} /><span>Request a callback when the doctor reviews</span></label>
      {formError ? <div className="form-error-banner" role="alert">{formError}</div> : null}
      {queuedWrite ? <div className="form-note" role="status"><strong>Offline case packet queued.</strong> It does not appear in the doctor queue until synchronization is acknowledged. Queue key: {queuedWrite}</div> : null}
      <div className="privacy-note"><Stethoscope size={16} />Health data is saved only through the authorized GramSetu API. Photos and audio are not accepted in this release; no filename-only upload is claimed.</div>
      <Button type="submit" loading={createCase.isPending} disabled={!selectedMemberId || !selectedHouseholdId || householdDetail.isLoading}>Save case packet</Button>
    </form> : null}
  </Panel>
}
