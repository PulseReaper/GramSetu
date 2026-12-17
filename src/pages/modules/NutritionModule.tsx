import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Apple, ArrowRight, ChartNoAxesColumnIncreasing, ShieldAlert } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button, Field, PageHeader, Panel, PanelHeader, RiskBadge } from '../../components/ui'
import { classifyNutrition } from '../../lib/health'
import { useApp } from '../../store/AppContext'

export function NutritionModule() {
  const { data, recordNutrition } = useApp()
  const screened = useMemo(() => data.households.flatMap((household) => household.members.filter((member) => member.nutrition).map((member) => ({ household, member, nutrition: member.nutrition! }))), [data.households])
  const [householdId, setHouseholdId] = useState(data.households.find((item) => item.members.some((member) => member.age < 5))?.id ?? data.households[0]?.id ?? '')
  const household = data.households.find((item) => item.id === householdId)
  const children = household?.members.filter((member) => member.age < 18) ?? []
  const [memberId, setMemberId] = useState(children[0]?.id ?? '')
  const member = children.find((item) => item.id === memberId)
  const [weight, setWeight] = useState('11.8')
  const [height, setHeight] = useState('90')
  const [muac, setMuac] = useState('12.6')
  const result = classifyNutrition({ weightKg: Number(weight), heightCm: Number(height), muacCm: Number(muac), ageYears: member?.age ?? 3 })
  const selectedScreening = screened.find((item) => item.member.id === memberId) ?? screened[0]
  const growthData = selectedScreening ? ['Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((month, index) => ({ month, weight: Math.max(2, Number((selectedScreening.nutrition.weightKg - (4 - index) * 0.35).toFixed(1))), reference: Number((selectedScreening.nutrition.weightKg + 1.5 - (4 - index) * 0.1).toFixed(1)) })) : []

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!member) return
    recordNutrition(householdId, member.id, { status: result.status, weightKg: Number(weight), heightCm: Number(height), muacCm: Number(muac) })
  }

  return <div className="page">
    <PageHeader eyebrow="MODULE 06 · NUTRITION" title="Growth, MUAC & referral follow-up" description="MUAC-first classification with transparent reasons. SAM cases enter referral and ASHA visit workflows automatically; charts are illustrative demo series, not clinical z-scores." />
    <div className="summary-cards four"><div><span>Children screened</span><strong>{screened.length}</strong><small>Linked to household records</small></div><div><span>SAM</span><strong>{screened.filter((item) => item.nutrition.status === 'SAM').length}</strong><small>Automatic referral</small></div><div><span>MAM</span><strong>{screened.filter((item) => item.nutrition.status === 'MAM').length}</strong><small>Growth monitoring</small></div><div><span>Normal</span><strong>{screened.filter((item) => item.nutrition.status === 'Normal').length}</strong><small>Routine follow-up</small></div></div>
    <div className="module-two-column wide-left">
      <div className="module-side-stack">
        <Panel flush><PanelHeader title="Nutrition follow-up register" description="Highest-need children first" /><div className="nutrition-register">{[...screened].sort((a, b) => (a.nutrition.status === 'SAM' ? -1 : 1) - (b.nutrition.status === 'SAM' ? -1 : 1)).map(({ household: itemHousehold, member: itemMember, nutrition }) => <article key={itemMember.id}><div><Link to={`/households/${itemHousehold.id}`}>{itemMember.name}</Link><span>{itemHousehold.location.village} · {itemMember.age} years</span></div><RiskBadge value={nutrition.status} /><dl><div><dt>Weight</dt><dd>{nutrition.weightKg} kg</dd></div><div><dt>Height</dt><dd>{nutrition.heightCm} cm</dd></div><div><dt>MUAC</dt><dd>{nutrition.muacCm} cm</dd></div></dl>{nutrition.status === 'SAM' ? <p><ShieldAlert size={14} />Referral created · ASHA visit due · disaster vulnerable list linked</p> : null}</article>)}</div></Panel>
        <Panel flush><PanelHeader title="Growth trajectory" description={selectedScreening ? `${selectedScreening.member.name} · synthetic prior points for demonstration` : 'Select a screened child'} /><div className="chart-wrap" aria-label="Demo child growth chart"><ResponsiveContainer width="100%" height={260}><LineChart data={growthData} margin={{ top: 12, right: 16, left: -16, bottom: 0 }}><CartesianGrid stroke="var(--chart-grid)" vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 12, fill: 'var(--color-muted)' }} /><YAxis unit=" kg" tick={{ fontSize: 12, fill: 'var(--color-muted)' }} /><Tooltip contentStyle={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 6, color: 'var(--color-text)' }} itemStyle={{ color: 'var(--color-text-secondary)' }} /><Line type="monotone" dataKey="reference" name="Illustrative reference" stroke="var(--chart-reference)" strokeDasharray="5 5" dot={false} isAnimationActive={false} /><Line type="monotone" dataKey="weight" name="Child weight" stroke="var(--chart-1)" strokeWidth={2} isAnimationActive={false} /></LineChart></ResponsiveContainer></div></Panel>
      </div>
      <Panel flush><PanelHeader title="Record child screening" description="Pure screening function · edge cases unit-tested" /><form className="padded-form" onSubmit={submit}>
        <Field label="Household"><select value={householdId} onChange={(event) => { const next = data.households.find((item) => item.id === event.target.value); setHouseholdId(event.target.value); setMemberId(next?.members.find((item) => item.age < 18)?.id ?? '') }}>{data.households.map((item) => <option key={item.id} value={item.id}>{item.headName} · {item.location.village}</option>)}</select></Field>
        <Field label="Child"><select value={memberId} onChange={(event) => setMemberId(event.target.value)}>{children.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.age} years</option>)}</select></Field>
        <Field label="Weight (kg)"><input type="number" step="0.1" min="1" max="150" value={weight} onChange={(event) => setWeight(event.target.value)} /></Field>
        <Field label="Height (cm)"><input type="number" step="0.1" min="30" max="220" value={height} onChange={(event) => setHeight(event.target.value)} /></Field>
        <Field label="MUAC (cm)" hint="Under five: SAM <11.5; MAM 11.5–<12.5"><input type="number" step="0.1" min="4" max="40" value={muac} onChange={(event) => setMuac(event.target.value)} /></Field>
        <div className={`risk-preview ${result.status.toLowerCase()}`}><div><strong>{result.status}</strong><RiskBadge value={result.status} /></div><p>{result.reason}</p><p>Screening support, not a diagnosis. Production rollout requires WHO LMS reference tables and clinical validation.</p></div>
        <div className="food-note"><Apple size={18} /><div><strong>Local, low-cost food guidance</strong><span>Mandia (ragi) · moong · eggs · sajana saga</span></div></div>
        <Button type="submit" disabled={!member}><ChartNoAxesColumnIncreasing size={17} />Save & update follow-up</Button>
      </form></Panel>
    </div>
    <Link className="text-link" to="/modules/disaster">See automatically derived disaster vulnerable list<ArrowRight size={15} /></Link>
  </div>
}
