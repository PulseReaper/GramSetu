import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarDays, Droplets, FilePlus2, Printer, ShieldPlus, UserRound } from 'lucide-react'
import { Button, DefinitionList, EmptyState, Field, Modal, PageHeader, Panel, PanelHeader, RiskBadge, StatusBadge } from '../components/ui'
import { assessPregnancy, calculateEdd, calculateGaWeeks, classifyNutrition } from '../lib/health'
import { useApp } from '../store/AppContext'
import type { Household, HouseholdMember } from '../types'

export default function HouseholdDetail() {
  const { householdId } = useParams<{ householdId: string }>()
  const navigate = useNavigate()
  const { data, registerPregnancy, recordNutrition } = useApp()
  const [modal, setModal] = useState<'pregnancy' | 'nutrition' | null>(null)
  const household = data.households.find((item) => item.id === householdId)

  const events = useMemo(() => data.events.filter((item) => item.householdId === householdId), [data.events, householdId])
  const linkedSources = data.waterSources.filter((source) => household?.waterSourceIds.includes(source.id))
  const cases = data.telemedicineCases.filter((item) => item.householdId === householdId)

  if (!household) return <div className="page"><EmptyState title="Household record not found" description="It may have been removed when the demo was reset." actionLabel="Back to household register" onAction={() => navigate('/households')} /></div>

  const vulnerabilities = Array.from(new Set(household.members.flatMap((member) => member.vulnerabilities)))
  const highRisk = household.members.some((member) => member.pregnancy?.highRisk || member.nutrition?.status === 'SAM')

  return (
    <div className="page household-detail-page">
      <button className="back-link" onClick={() => navigate('/households')}><ArrowLeft size={16} />Household register</button>
      <PageHeader
        eyebrow={`${household.code} · LGD LOCATION TAGGED`}
        title={household.headName}
        description={`${household.location.village} village · ${household.location.gp} GP · ${household.location.block} block · Khordha, Odisha`}
        actions={<><Button variant="secondary" onClick={() => window.print()}><Printer size={16} />Print summary</Button><Button onClick={() => setModal('pregnancy')}><ShieldPlus size={16} />Register pregnancy</Button></>}
      />
      <div className="record-status-line"><span><span className={highRisk ? 'live-dot urgent' : 'live-dot'} />{highRisk ? 'Active priority follow-up' : 'Shared record up to date'}</span><span>{household.members.length} members</span><span>{events.length} timeline events</span><span>Updated {new Date(household.updatedAt).toLocaleString('en-IN')}</span></div>

      <div className="household-layout">
        <div className="household-main">
          <Panel flush>
            <PanelHeader title="Family & vulnerability register" description="Risks are attached to people, not re-entered in each module." action={<Button variant="secondary" size="sm" onClick={() => setModal('nutrition')}><FilePlus2 size={15} />Nutrition screening</Button>} />
            <div className="member-list">
              {household.members.map((member) => <MemberRecord key={member.id} member={member} />)}
            </div>
          </Panel>

          <Panel flush>
            <PanelHeader title="Event timeline" description="Original actions and automatic linked consequences in one chain" action={<span className="demo-tag">IDEMPOTENT EVENTS</span>} />
            {events.length ? <div className="timeline">{events.map((event) => {
              const outbox = data.outbox.find((item) => item.event.id === event.id)
              return <article key={event.id} className={`timeline-event ${event.severity}`}>
                <div className="timeline-rail"><span /><i /></div>
                <div className="timeline-content"><div className="timeline-meta"><StatusBadge severity={event.severity}>{event.type}</StatusBadge><time>{new Date(event.occurredAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</time></div><h3>{event.title}</h3><p>{event.detail}</p><div className="timeline-footer"><span>By {event.actor}</span><span>Outbox: {outbox?.status ?? 'delivered'}</span><code>{event.idempotencyKey.slice(0, 28)}…</code></div></div>
              </article>
            })}</div> : <EmptyState title="No events yet" description="Register a pregnancy, nutrition screening, telemedicine packet or linked water test to start the timeline." />}
          </Panel>
        </div>

        <aside className="household-rail">
          <Panel flush>
            <PanelHeader title="Linked records" description="Updated automatically by events" />
            <div className="linked-records">
              <Link to="/modules/maternal"><span><ShieldPlus size={18} /><strong>Maternal health</strong></span><b>{household.members.filter((member) => member.pregnancy).length}</b><ArrowRight size={15} /></Link>
              <Link to="/modules/nutrition"><span><UserRound size={18} /><strong>Nutrition</strong></span><b>{household.members.filter((member) => member.nutrition).length}</b><ArrowRight size={15} /></Link>
              <Link to="/modules/water"><span><Droplets size={18} /><strong>Water sources</strong></span><b>{linkedSources.length}</b><ArrowRight size={15} /></Link>
              <Link to="/modules/telemed"><span><CalendarDays size={18} /><strong>Telemedicine</strong></span><b>{cases.length}</b><ArrowRight size={15} /></Link>
              <Link to="/modules/disaster"><span><AlertTriangle size={18} /><strong>Vulnerable people</strong></span><b>{vulnerabilities.length}</b><ArrowRight size={15} /></Link>
            </div>
          </Panel>

          <Panel flush>
            <PanelHeader title="Household details" />
            <DefinitionList items={[
              ['Primary phone', household.phone],
              ['Preferred language', household.language],
              ['Village code', household.location.villageCode],
              ['GP code', household.location.gpCode],
              ['Coordinates', household.coordinates.join(', ')],
              ['Active flags', vulnerabilities.length ? <div className="badge-wrap">{vulnerabilities.map((item) => <RiskBadge key={item} value={item} />)}</div> : 'None'],
            ]} />
          </Panel>

          <Panel flush>
            <PanelHeader title="Water linkage" description="Failed tests target this record directly" />
            <div className="source-link-list">{linkedSources.map((source) => <Link key={source.id} to="/modules/water"><Droplets size={17} /><span><strong>{source.name}</strong><small>{source.type} · {source.id}</small></span><RiskBadge value={source.status} /></Link>)}{!linkedSources.length ? <p className="muted padded">No source linked yet.</p> : null}</div>
          </Panel>

          {cases.length ? <Panel flush><PanelHeader title="Recent case packets" /><div className="case-mini-list">{cases.map((item) => <Link key={item.id} to="/modules/telemed"><strong>{item.chiefComplaint}</strong><span>{item.status}</span><small>{item.vitals}</small></Link>)}</div></Panel> : null}
        </aside>
      </div>

      {modal === 'pregnancy' ? <PregnancyModal household={household} onClose={() => setModal(null)} onSave={registerPregnancy} /> : null}
      {modal === 'nutrition' ? <NutritionModal household={household} onClose={() => setModal(null)} onSave={recordNutrition} /> : null}
    </div>
  )
}

function MemberRecord({ member }: { member: HouseholdMember }) {
  return <article className="member-record"><div className="member-avatar"><UserRound size={20} /></div><div className="member-info"><div><h3>{member.name}</h3><p>{member.relation} · {member.age} years · {member.sex}</p></div><div className="badge-wrap">{member.vulnerabilities.map((item) => <RiskBadge key={item} value={item} />)}</div>{member.pregnancy ? <div className="member-medical"><strong>{member.pregnancy.highRisk ? 'High-risk pregnancy' : 'Pregnancy'} · EDD {calculateEdd(member.pregnancy.lmp)}</strong><span>{calculateGaWeeks(member.pregnancy.lmp, new Date().toISOString())} completed weeks · ANC family reminder: {member.pregnancy.familyContact}</span><small>Reasons: {member.pregnancy.reasons.join('; ')}</small></div> : null}{member.nutrition ? <div className="member-medical"><strong>{member.nutrition.status} nutrition screening</strong><span>{member.nutrition.weightKg} kg · {member.nutrition.heightCm} cm · MUAC {member.nutrition.muacCm} cm</span><small>Screening support, not a diagnosis. Local foods: mandia, moong, eggs, sajana saga.</small></div> : null}{member.skills.length ? <div className="skill-line">Skills: {member.skills.join(' · ')}</div> : null}</div></article>
}

interface PregnancyModalProps {
  household: Household
  onClose: () => void
  onSave: (householdId: string, memberId: string, record: { lmp: string; highRisk: boolean; reasons: string[]; familyContact: string }) => void
}

function PregnancyModal({ household, onClose, onSave }: PregnancyModalProps) {
  const females = household.members.filter((member) => member.sex === 'female' && member.age >= 12)
  const [memberId, setMemberId] = useState(females[0]?.id ?? '')
  const member = females.find((item) => item.id === memberId)
  const [lmp, setLmp] = useState('2026-07-01')
  const [systolic, setSystolic] = useState('118')
  const [diastolic, setDiastolic] = useState('76')
  const [hb, setHb] = useState('11.4')
  const [complications, setComplications] = useState(false)
  const [familyContact, setFamilyContact] = useState(household.phone)
  const [saving, setSaving] = useState(false)
  const assessment = assessPregnancy({ age: member?.age ?? 25, systolic: Number(systolic), diastolic: Number(diastolic), hb: Number(hb), pastComplications: complications ? ['Previous pregnancy complication'] : [] })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!member || !lmp || !/^[6-9]\d{9}$/.test(familyContact)) return
    setSaving(true)
    await new Promise((resolve) => window.setTimeout(resolve, 350))
    onSave(household.id, member.id, { lmp, highRisk: assessment.risk !== 'low', reasons: assessment.reasons, familyContact })
    setSaving(false)
    onClose()
  }

  return <Modal title="Register pregnancy" description="LMP, ANC risk reasons and a family reminder are saved to the shared record." onClose={onClose} wide>{!females.length ? <EmptyState title="No eligible member listed" description="Add an adult female member before registering a pregnancy." /> : <form onSubmit={submit} className="form-grid"><Field label="Household member"><select value={memberId} onChange={(event) => setMemberId(event.target.value)}>{females.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.age} years</option>)}</select></Field><Field label="Last menstrual period" hint={lmp ? `EDD ${calculateEdd(lmp)} · ${calculateGaWeeks(lmp, new Date().toISOString())} weeks` : undefined}><input type="date" value={lmp} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setLmp(event.target.value)} required /></Field><Field label="Systolic BP (mmHg)"><input type="number" min="60" max="260" value={systolic} onChange={(event) => setSystolic(event.target.value)} required /></Field><Field label="Diastolic BP (mmHg)"><input type="number" min="30" max="180" value={diastolic} onChange={(event) => setDiastolic(event.target.value)} required /></Field><Field label="Haemoglobin (g/dL)"><input type="number" step="0.1" min="2" max="25" value={hb} onChange={(event) => setHb(event.target.value)} required /></Field><Field label="Family reminder mobile" hint="Receives ANC reminders too"><input inputMode="numeric" maxLength={10} value={familyContact} onChange={(event) => setFamilyContact(event.target.value.replace(/\D/g, ''))} required /></Field><label className="check-field full-span"><input type="checkbox" checked={complications} onChange={(event) => setComplications(event.target.checked)} /><span>Past pregnancy complications reported</span></label><div className={`risk-preview full-span ${assessment.risk}`}><div><strong>Screening result: {assessment.risk.toUpperCase()}</strong><RiskBadge value={assessment.risk} /></div><ul>{assessment.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul><p>Screening support, not a diagnosis. Saving also adds this person to the disaster vulnerable list.</p></div><div className="form-actions full-span"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={saving} disabled={!member || !/^[6-9]\d{9}$/.test(familyContact)}>Save & create linked events</Button></div></form>}</Modal>
}

interface NutritionModalProps {
  household: Household
  onClose: () => void
  onSave: (householdId: string, memberId: string, record: { status: 'SAM' | 'MAM' | 'Normal'; weightKg: number; heightCm: number; muacCm: number }) => void
}

function NutritionModal({ household, onClose, onSave }: NutritionModalProps) {
  const children = household.members.filter((member) => member.age < 18)
  const [memberId, setMemberId] = useState(children[0]?.id ?? '')
  const member = children.find((item) => item.id === memberId)
  const [weight, setWeight] = useState('12.2')
  const [height, setHeight] = useState('92')
  const [muac, setMuac] = useState('12.8')
  const result = classifyNutrition({ weightKg: Number(weight), heightCm: Number(height), muacCm: Number(muac), ageYears: member?.age ?? 3 })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!member) return
    onSave(household.id, member.id, { status: result.status, weightKg: Number(weight), heightCm: Number(height), muacCm: Number(muac) })
    onClose()
  }

  return <Modal title="Record nutrition screening" description="MUAC-first screening with transparent reasons; clinical confirmation remains mandatory." onClose={onClose} wide>{!children.length ? <EmptyState title="No child in this household" description="Nutrition screening can be recorded for members under 18." /> : <form onSubmit={submit} className="form-grid"><Field label="Child"><select value={memberId} onChange={(event) => setMemberId(event.target.value)}>{children.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.age} years</option>)}</select></Field><Field label="Weight (kg)"><input type="number" step="0.1" min="1" max="150" value={weight} onChange={(event) => setWeight(event.target.value)} required /></Field><Field label="Height (cm)"><input type="number" step="0.1" min="30" max="220" value={height} onChange={(event) => setHeight(event.target.value)} required /></Field><Field label="MUAC (cm)"><input type="number" step="0.1" min="4" max="40" value={muac} onChange={(event) => setMuac(event.target.value)} required /></Field><div className={`risk-preview full-span ${result.status.toLowerCase()}`}><div><strong>{result.status} screening</strong><RiskBadge value={result.status} /></div><p>{result.reason}</p><p>Explainable screening support, not a WHO z-score diagnosis. SAM creates a referral and ASHA follow-up automatically.</p></div><div className="food-note full-span"><strong>Low-cost local follow-up foods</strong><span>Mandia (ragi) · moong · eggs · sajana saga (moringa leaves)</span></div><div className="form-actions full-span"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">Save screening</Button></div></form>}</Modal>
}
