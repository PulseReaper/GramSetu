import { useNavigate, useParams } from 'react-router'
import { AlertTriangle, ArrowLeft, CalendarDays, Droplets, Printer, ShieldPlus, UserRound } from 'lucide-react'
import { Button, DefinitionList, EmptyState, PageHeader, Panel, PanelHeader, RiskBadge, StatusBadge } from '../components/ui'
import { calculateGaWeeks } from '../lib/health'
import { ApiError, errorMessage } from '../lib/api'
import { useHousehold } from '../modules/households/api'
import { homeForUser, useSession } from '../modules/auth/session'
import type { HouseholdMemberDto } from '@contracts/api'

export default function HouseholdDetail() {
  const { householdId } = useParams<{ householdId: string }>()
  const navigate = useNavigate()
  const { user } = useSession()
  const home = homeForUser(user)
  const query = useHousehold(householdId)

  if (query.isLoading) return <div className="page"><div className="page-loader" aria-label="Loading household"><span /><span /><span /></div></div>
  if (query.error || !query.data) {
    const status = query.error instanceof ApiError ? query.error.status : 0
    return <div className="page"><EmptyState title={status === 403 ? 'No access to this household' : status === 404 ? 'Household record not found' : 'Household could not be loaded'} description={status === 403 ? 'Your role, assignment, or household link does not include this record.' : errorMessage(query.error)} actionLabel={status === 403 || status === 404 ? 'Back to my workspace' : 'Retry'} onAction={() => status === 403 || status === 404 ? navigate(home) : query.refetch()} /></div>
  }

  const { household, members, waterSources, telemedicineCases, events, pendingEvents } = query.data
  const vulnerabilities = Array.from(new Set(members.flatMap((member) => member.vulnerabilities)))
  const highRisk = members.some((member) => member.pregnancy?.highRisk || member.nutrition?.status === 'SAM')

  return (
    <div className="page household-detail-page">
      <button className="back-link" onClick={() => navigate(home)}><ArrowLeft size={16} />{user?.role === 'citizen' ? 'My workspace' : 'Household register'}</button>
      <PageHeader eyebrow={`${household.code} · REAL LGD LOCATION`} title={household.headName} description={`${household.location.village} village · ${household.location.gp} GP · ${household.location.block} block · ${household.location.district}, Odisha`} actions={<Button variant="secondary" onClick={() => window.print()}><Printer size={16} />Print summary</Button>} />
      <div className="record-status-line"><span><span className={highRisk ? 'live-dot urgent' : 'live-dot'} />{highRisk ? 'Active priority follow-up' : 'Shared record up to date'}</span><span>{members.length} members</span><span>{events.length} timeline events</span><span>{pendingEvents} events awaiting processing</span><span>Updated {new Date(household.updatedAt).toLocaleString('en-IN')}</span></div>

      <div className="household-layout">
        <div className="household-main">
          <Panel flush>
            <PanelHeader title="Family & vulnerability register" description="Live server records; risks are attached to people, not re-entered in each module." />
            <div className="member-list">{members.map((member) => <MemberRecord key={member.id} member={member} />)}</div>
          </Panel>
          <Panel flush>
            <PanelHeader title="Event timeline" description="Persistent timeline and outbox state refresh every ten seconds" action={<span className="demo-tag">SERVER OUTBOX</span>} />
            {events.length ? <div className="timeline">{events.map((event) => <article key={event.id} className={`timeline-event ${event.severity}`}><div className="timeline-rail"><span /><i /></div><div className="timeline-content"><div className="timeline-meta"><StatusBadge severity={event.severity}>{event.type}</StatusBadge><time>{new Date(event.occurredAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</time></div><h3>{event.title}</h3><p>{event.detail}</p><div className="timeline-footer"><span>Outbox: {event.outboxStatus}</span><code>{event.idempotencyKey}</code></div></div></article>)}</div> : <EmptyState title={pendingEvents ? 'Registration is queued for timeline processing' : 'No events yet'} description={pendingEvents ? 'The household and its outbox event are saved. The event processor will append the linked timeline entry.' : 'Domain events will appear here as services are recorded through their APIs.'} />}
          </Panel>
        </div>

        <aside className="household-rail">
          <Panel flush>
            <PanelHeader title="Linked records" description="Computed from the live household record" />
            <div className="linked-records"><div><span><ShieldPlus size={18} /><strong>Maternal health</strong></span><b>{members.filter((member) => member.pregnancy).length}</b></div><div><span><UserRound size={18} /><strong>Nutrition</strong></span><b>{members.filter((member) => member.nutrition).length}</b></div><div><span><Droplets size={18} /><strong>Water sources</strong></span><b>{waterSources.length}</b></div><div><span><CalendarDays size={18} /><strong>Telemedicine</strong></span><b>{telemedicineCases.length}</b></div><div><span><AlertTriangle size={18} /><strong>Vulnerability flags</strong></span><b>{vulnerabilities.length}</b></div></div>
          </Panel>
          <Panel flush>
            <PanelHeader title="Household details" />
            <DefinitionList items={[
              ['Primary phone', household.phone],
              ['Preferred language', household.language],
              ['Village LGD code', household.location.villageCode],
              ['GP LGD code', household.location.gpCode || 'Not mapped in LGD'],
              ['Coordinates', household.coordinates ? household.coordinates.join(', ') : 'Not recorded'],
              ['Active flags', vulnerabilities.length ? <div className="badge-wrap">{vulnerabilities.map((item) => <RiskBadge key={item} value={item} />)}</div> : 'None'],
            ]} />
          </Panel>
          <Panel flush>
            <PanelHeader title="Water linkage" description="Failed tests can target only source-linked households" />
            <div className="source-link-list">{waterSources.map((source) => <div key={source.id}><Droplets size={17} /><span><strong>{source.name}</strong><small>{source.type} · {source.location.village} · LGD {source.location.villageCode}</small></span><RiskBadge value={source.status} /></div>)}{!waterSources.length ? <p className="muted padded">No source linked yet.</p> : null}</div>
          </Panel>
          {telemedicineCases.length ? <Panel flush><PanelHeader title="Recent case packets" /><div className="case-mini-list">{telemedicineCases.map((item) => <div key={item.id}><strong>{item.chiefComplaint}</strong><span>{item.status}</span><small>{item.vitals}</small></div>)}</div></Panel> : null}
        </aside>
      </div>
    </div>
  )
}

function MemberRecord({ member }: { member: HouseholdMemberDto }) {
  return <article className="member-record"><div className="member-avatar"><UserRound size={20} /></div><div className="member-info"><div><h3>{member.name}</h3><p>{member.relation} · {member.age} years · {member.sex} · born {new Date(`${member.dateOfBirth}T00:00:00Z`).toLocaleDateString('en-IN')}</p></div><div className="badge-wrap">{member.vulnerabilities.map((item) => <RiskBadge key={item} value={item} />)}</div>{member.pregnancy ? <div className="member-medical"><strong>{member.pregnancy.highRisk ? 'High-risk pregnancy' : 'Pregnancy'} · EDD {new Date(`${member.pregnancy.expectedDelivery}T00:00:00Z`).toLocaleDateString('en-IN')}</strong><span>{calculateGaWeeks(member.pregnancy.lmp, new Date().toISOString())} completed weeks · ANC family reminder: {member.pregnancy.familyContact}</span><small>Reasons: {member.pregnancy.reasons.join('; ') || 'Routine monitoring'}</small></div> : null}{member.nutrition ? <div className="member-medical"><strong>{member.nutrition.status} nutrition screening</strong><span>{member.nutrition.weightKg} kg · {member.nutrition.heightCm} cm · MUAC {member.nutrition.muacCm} cm</span><small>Measured {new Date(member.nutrition.measuredAt).toLocaleDateString('en-IN')} · Screening support, not a diagnosis.</small></div> : null}{member.skills.length ? <div className="skill-line">Skills: {member.skills.join(' · ')}</div> : null}</div></article>
}
