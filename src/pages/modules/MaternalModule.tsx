import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { BellRing, CalendarDays, HeartPulse, ShieldAlert } from 'lucide-react'
import { Button, Field, PageHeader, Panel, PanelHeader, RiskBadge } from '../../components/ui'
import { assessPregnancy, calculateEdd, calculateGaWeeks } from '../../lib/health'
import { useApp } from '../../store/AppContext'

export function MaternalModule() {
  const { data, registerPregnancy } = useApp()
  const pregnancies = useMemo(() => data.households.flatMap((household) => household.members.filter((member) => member.pregnancy).map((member) => ({ household, member, pregnancy: member.pregnancy! }))), [data.households])
  const [householdId, setHouseholdId] = useState(data.households[0]?.id ?? '')
  const household = data.households.find((item) => item.id === householdId)
  const females = household?.members.filter((member) => member.sex === 'female' && member.age >= 12) ?? []
  const [memberId, setMemberId] = useState(females[0]?.id ?? '')
  const member = females.find((item) => item.id === memberId)
  const [lmp, setLmp] = useState('2026-06-15')
  const [bp, setBp] = useState('120')
  const [diastolic, setDiastolic] = useState('80')
  const [hb, setHb] = useState('11.2')
  const [past, setPast] = useState(false)
  const [familyContact, setFamilyContact] = useState(household?.phone ?? '')
  const assessment = assessPregnancy({ age: member?.age ?? 25, systolic: Number(bp), diastolic: Number(diastolic), hb: Number(hb), pastComplications: past ? ['Previous complication'] : [] })

  const chooseHousehold = (id: string) => {
    setHouseholdId(id)
    const next = data.households.find((item) => item.id === id)
    setMemberId(next?.members.find((item) => item.sex === 'female' && item.age >= 12)?.id ?? '')
    setFamilyContact(next?.phone ?? '')
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!member || !/^[6-9]\d{9}$/.test(familyContact)) return
    registerPregnancy(householdId, member.id, { lmp, highRisk: assessment.risk !== 'low', reasons: assessment.reasons, familyContact })
  }

  return <div className="page">
    <PageHeader eyebrow="MODULE 02 · MATERNAL & CHILD HEALTH" title="Pregnancy & ANC register" description="LMP-based due dates, explainable risk flags and reminders to both the mother and a family member. Registration updates the disaster vulnerable list automatically." />
    <div className="summary-cards three"><div><span>Registered pregnancies</span><strong>{pregnancies.length}</strong><small>Across detailed seed households</small></div><div><span>High-risk follow-up</span><strong>{pregnancies.filter((item) => item.pregnancy.highRisk).length}</strong><small>Visible to disaster planning</small></div><div><span>Family reminders</span><strong>{pregnancies.length}</strong><small>Second contact for every pregnancy</small></div></div>
    <div className="module-two-column wide-left">
      <Panel flush><PanelHeader title="Active pregnancy timeline" description="Gestational age is calculated from LMP; UIP reminders are illustrative demo schedules" /><div className="pregnancy-list">{pregnancies.map(({ household: itemHousehold, member: itemMember, pregnancy }) => {
        const weeks = calculateGaWeeks(pregnancy.lmp, new Date().toISOString())
        const progress = Math.max(0, Math.min(100, Math.round((weeks / 40) * 100)))
        return <article key={itemMember.id}><div className="pregnancy-top"><div><Link to={`/households/${itemHousehold.id}`}>{itemMember.name}</Link><span>{itemHousehold.location.village} · {itemMember.age} years</span></div><RiskBadge value={pregnancy.highRisk ? 'High risk' : 'Routine ANC'} /></div><div className="gestation-bar"><i><b style={{ width: `${progress}%` }} /></i><span>{weeks} / 40 weeks</span></div><div className="pregnancy-dates"><span><CalendarDays size={14} />LMP {pregnancy.lmp}</span><span>EDD {calculateEdd(pregnancy.lmp)}</span><span><BellRing size={14} />Family: {pregnancy.familyContact}</span></div><p>{pregnancy.reasons.join('; ')}</p><div className="anc-schedule"><span className={weeks >= 12 ? 'done' : ''}>ANC 1 · ≤12w</span><span className={weeks >= 20 ? 'done' : ''}>ANC 2 · 16–20w</span><span className={weeks >= 28 ? 'done' : ''}>ANC 3 · 24–28w</span><span className={weeks >= 36 ? 'done' : ''}>ANC 4 · 32–36w</span></div></article>
      })}</div></Panel>
      <Panel flush><PanelHeader title="Register pregnancy" description="Publishes PregnancyRegistered exactly once" /><form className="padded-form" onSubmit={submit}>
        <Field label="Household"><select value={householdId} onChange={(event) => chooseHousehold(event.target.value)}>{data.households.map((item) => <option key={item.id} value={item.id}>{item.headName} · {item.location.village}</option>)}</select></Field>
        <Field label="Woman"><select value={memberId} onChange={(event) => setMemberId(event.target.value)}>{females.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.age} years</option>)}</select></Field>
        <Field label="Last menstrual period" hint={lmp ? `Estimated due date ${calculateEdd(lmp)}` : undefined}><input type="date" value={lmp} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setLmp(event.target.value)} required /></Field>
        <div className="form-grid"><Field label="Systolic BP"><input type="number" value={bp} onChange={(event) => setBp(event.target.value)} min="60" max="260" /></Field><Field label="Diastolic BP"><input type="number" value={diastolic} onChange={(event) => setDiastolic(event.target.value)} min="30" max="180" /></Field></div>
        <Field label="Haemoglobin (g/dL)"><input type="number" step="0.1" value={hb} onChange={(event) => setHb(event.target.value)} min="2" max="25" /></Field>
        <Field label="Family reminder mobile" error={familyContact && !/^[6-9]\d{9}$/.test(familyContact) ? 'Enter a valid 10-digit mobile.' : undefined}><input inputMode="numeric" maxLength={10} value={familyContact} onChange={(event) => setFamilyContact(event.target.value.replace(/\D/g, ''))} /></Field>
        <label className="check-field"><input type="checkbox" checked={past} onChange={(event) => setPast(event.target.checked)} /><span>Past complications reported</span></label>
        <div className={`risk-preview ${assessment.risk}`}><div><strong>{assessment.risk.toUpperCase()}</strong><RiskBadge value={assessment.risk} /></div><ul>{assessment.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul><p>Screening support, not a diagnosis.</p></div>
        <Button type="submit" disabled={!member || !/^[6-9]\d{9}$/.test(familyContact)}><HeartPulse size={17} />Save & link vulnerability</Button>
      </form></Panel>
    </div>
    <div className="clinical-notice"><ShieldAlert size={18} /><div><strong>India UIP immunisation calendar</strong><span>BCG, OPV and Hepatitis B at birth; pentavalent, rotavirus, PCV and IPV at 6, 10 and 14 weeks; MR and JE at 9–12 months; boosters per the current national schedule. Confirm every schedule with the PHC.</span></div></div>
  </div>
}
