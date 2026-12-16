import { useState } from 'react'
import { Check, UserCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button, EmptyState, Field, Modal, PageHeader, Panel, PanelHeader, RiskBadge } from '../components/ui'
import { errorMessage } from '../lib/api'
import { useFacilityOptions, useReviewStaffRequest, useSchoolOptions, useStaffRequests, type StaffRequestItem } from '../modules/admin/api'

export default function Approvals() {
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected'>('pending')
  const [selected, setSelected] = useState<StaffRequestItem | null>(null)
  const query = useStaffRequests(status)
  const items = query.data?.items ?? []

  return <div className="page">
    <PageHeader eyebrow="SCOPED STAFF ADMINISTRATION" title="Staff approvals" description="Applications come from verified sign-ups. Review rights and assignments are checked again on the server." />
    <div className="admin-tabs" role="tablist">{(['pending', 'approved', 'rejected'] as const).map((value) => <button key={value} role="tab" aria-selected={status === value} className={status === value ? 'active' : ''} onClick={() => setStatus(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}</div>
    <Panel flush><PanelHeader title={`${status} requests`} description={`${items.length} applications on this page`} />
      {query.isLoading ? <div className="page-loader"><span /><span /><span /></div> : null}
      {query.error ? <EmptyState title="Approval queue unavailable" description={errorMessage(query.error)} actionLabel="Retry" onAction={() => query.refetch()} /> : null}
      {!query.isLoading && !query.error && items.length ? <div className="approval-list">{items.map((request) => <article key={request.id}><div className="approval-icon"><UserCheck size={22} /></div><div><h3>{request.applicant.fullName}</h3><p>{request.applicant.email ?? request.applicant.phone} · {request.requestedRole}</p><span>District {request.scope.districtCode} · Block {request.scope.blockCode ?? '—'} · GP {request.scope.gpCode ?? '—'} · Village {request.scope.villageCode ?? '—'}</span><small>{request.reason || 'No additional reason supplied'} · Contact {request.applicant.contactVerifiedAt ? 'verified' : 'not verified'}</small></div><div>{status === 'pending' ? <><Button size="sm" onClick={() => setSelected(request)}><Check size={15} />Review</Button></> : <RiskBadge value={status} />}</div></article>)}</div> : null}
      {!query.isLoading && !query.error && !items.length ? <EmptyState title={`No ${status} requests`} description={status === 'pending' ? 'New staff sign-ups will appear here for scoped review.' : `No requests have been marked ${status}.`} /> : null}
    </Panel>
    {selected ? <ReviewModal request={selected} onClose={() => setSelected(null)} /> : null}
  </div>
}

function ReviewModal({ request, onClose }: { request: StaffRequestItem; onClose: () => void }) {
  const review = useReviewStaffRequest()
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved')
  const [note, setNote] = useState('')
  const [villages, setVillages] = useState(request.scope.villageCode ?? '')
  const [facilityId, setFacilityId] = useState(request.applicant.facilityId ?? '')
  const [schoolId, setSchoolId] = useState(request.applicant.schoolId ?? '')
  const [error, setError] = useState('')
  const districtCode = request.scope.districtCode ?? undefined
  const facilities = useFacilityOptions(districtCode, request.requestedRole === 'doctor')
  const schools = useSchoolOptions(districtCode, request.requestedRole === 'teacher')

  const submit = async () => {
    setError('')
    try {
      await review.mutateAsync({
        requestId: request.id,
        decision,
        reviewNote: note || undefined,
        ...(request.requestedRole === 'asha' && decision === 'approved' ? { villageCodes: villages.split(',').map((code) => code.trim()).filter(Boolean) } : {}),
        ...(request.requestedRole === 'doctor' && decision === 'approved' ? { facilityId } : {}),
        ...(request.requestedRole === 'teacher' && decision === 'approved' ? { schoolId } : {}),
      })
      toast.success(`${request.applicant.fullName}: ${decision}.`)
      onClose()
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  return <Modal title={`Review ${request.applicant.fullName}`} description={`${request.requestedRole} · district LGD ${districtCode}`} onClose={() => !review.isPending && onClose()}>
    <div className="stack-form">
      <Field label="Decision"><select value={decision} onChange={(event) => setDecision(event.target.value as typeof decision)}><option value="approved">Approve and activate</option><option value="rejected">Reject request</option></select></Field>
      {decision === 'approved' && request.requestedRole === 'asha' ? <Field label="Assigned village LGD codes" hint="One or more comma-separated villages inside the request district and your review scope"><input value={villages} onChange={(event) => setVillages(event.target.value)} required /></Field> : null}
      {decision === 'approved' && request.requestedRole === 'doctor' ? <Field label="Facility"><select value={facilityId} onChange={(event) => setFacilityId(event.target.value)} required><option value="" disabled>Select facility</option>{(facilities.data?.items ?? []).map((facility) => <option key={facility.id} value={facility.id}>{facility.nameEn} · {facility.kind} · {facility.code}</option>)}</select></Field> : null}
      {decision === 'approved' && request.requestedRole === 'teacher' ? <Field label="School"><select value={schoolId} onChange={(event) => setSchoolId(event.target.value)} required><option value="" disabled>Select school</option>{(schools.data?.items ?? []).map((school) => <option key={school.id} value={school.id}>{school.nameEn} · {school.code}</option>)}</select></Field> : null}
      <Field label="Review note"><textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={3} /></Field>
      {error ? <div className="form-error-banner">{error}</div> : null}
      <div className="form-actions"><Button variant="secondary" onClick={onClose} disabled={review.isPending}>Cancel</Button><Button variant={decision === 'rejected' ? 'danger' : 'primary'} onClick={submit} loading={review.isPending}>{decision === 'approved' ? <Check size={15} /> : <X size={15} />}{decision}</Button></div>
    </div>
  </Modal>
}
