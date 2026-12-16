import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { BellRing, Check, Download, MapPin, ShieldCheck, Siren, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Field, PageHeader, Panel, PanelHeader, RiskBadge, SegmentedControl } from '../../components/ui'
import { calculateReadiness } from '../../lib/health'
import { useApp } from '../../store/AppContext'

const checklistItems = ['Cyclone shelter keys and contact verified', 'Dry ration and safe water stock checked', 'Vulnerable-person transport assigned', 'ASHA and SHG phone tree tested', 'Offline evacuation pack downloaded', 'Flood-season drains and access route inspected']

export function DisasterModule() {
  const { data, publishEvent } = useApp()
  const [village, setVillage] = useState('Chhanaghar')
  const [checked, setChecked] = useState<number[]>([0, 3])
  const [inputs, setInputs] = useState({ trainingAttendance: 72, stockAvailability: 65, communicationTest: 80, evacuationDrillScore: 60, firstAidKit: 90, volunteerCount: 7 })
  const readiness = calculateReadiness(inputs)
  const [alertType, setAlertType] = useState<'Cyclone' | 'Flood'>('Cyclone')
  const [message, setMessage] = useState('Cyclone preparedness alert: verify shelter route and check on vulnerable neighbours.')
  const vulnerable = useMemo(() => data.households.flatMap((household) => household.members.filter((member) => member.vulnerabilities.length || member.pregnancy || member.nutrition?.status === 'SAM').map((member) => ({ household, member, reasons: Array.from(new Set([...member.vulnerabilities, ...(member.pregnancy ? [member.pregnancy.highRisk ? 'High-risk pregnancy' : 'Pregnancy'] : []), ...(member.nutrition?.status === 'SAM' ? ['SAM'] : [])])) }))).filter((item) => item.household.location.village === village), [data.households, village])

  const downloadPlan = () => {
    const text = `GramSetu offline evacuation plan · ${village}\n\nPrimary shelter: ${village} Multipurpose Cyclone Shelter (demo)\nAssembly point: Anganwadi courtyard\nRoute: Main village road → school gate → shelter\nEmergency: 112 · Ambulance: 108\n\nVulnerable people requiring assistance: ${vulnerable.length}\n${vulnerable.map(({ member, reasons }) => `- ${member.name}: ${reasons.join(', ')}`).join('\n')}\n\nDemo plan; verify official OSDMA routes before operational use.`
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${village.toLowerCase()}-evacuation-demo.txt`; anchor.click(); URL.revokeObjectURL(url)
    toast.success('Offline evacuation plan downloaded.')
  }

  const issueAlert = (event: FormEvent) => {
    event.preventDefault()
    if (message.trim().length < 12) return
    publishEvent({ type: 'DisasterAlertIssued', module: 'disaster', title: `${alertType} preparedness alert · ${village}`, detail: `${message.trim()} Queued to ${vulnerable.length} vulnerable-person records plus village broadcast channels (demo).`, severity: 'urgent', linkedRecordIds: [village, 'OSDMA-mock'] })
    toast.success('Village broadcast queued in demo channels.')
  }

  return <div className="page">
    <PageHeader eyebrow="MODULE 10 · DISASTER PREPAREDNESS" title="Readiness built from shared records" description="The vulnerable list derives itself from health, maternal and nutrition events. Cyclone/flood plans remain available offline." actions={<Button variant="secondary" onClick={downloadPlan}><Download size={16} />Offline evacuation plan</Button>} />
    <div className="disaster-command">
      <Panel flush><PanelHeader title="Village readiness score" description="Transparent weighted inputs · not an OSDMA rating" /><div className="readiness-layout"><div className="readiness-score"><strong>{readiness.score}</strong><span>/ 100</span><RiskBadge value={readiness.score >= 75 ? 'Ready' : readiness.score >= 50 ? 'Needs work' : 'Urgent attention'} /></div><div className="readiness-breakdown">{Object.entries(readiness.breakdown).map(([label, value]) => <div key={label}><span>{label}</span><strong>{value} pts</strong></div>)}</div></div><div className="readiness-inputs">{Object.entries(inputs).map(([key, value]) => <label key={key}><span>{key.replace(/([A-Z])/g, ' $1')}{key === 'volunteerCount' ? '' : ' (%)'}</span><input type="number" min="0" max={key === 'volunteerCount' ? 30 : 100} value={value} onChange={(event) => setInputs((current) => ({ ...current, [key]: Number(event.target.value) }))} /></label>)}</div></Panel>
      <Panel flush><PanelHeader title="Cyclone & flood checklist" description={`${checked.length}/${checklistItems.length} complete`} /><div className="season-checklist">{checklistItems.map((item, index) => <label key={item} className={checked.includes(index) ? 'checked' : ''}><input type="checkbox" checked={checked.includes(index)} onChange={() => setChecked((current) => current.includes(index) ? current.filter((itemIndex) => itemIndex !== index) : [...current, index])} /><span>{checked.includes(index) ? <Check size={16} /> : null}</span><p>{item}</p></label>)}</div></Panel>
    </div>
    <div className="module-two-column wide-left">
      <Panel flush><PanelHeader title="Automatically derived vulnerable list" description="No duplicate disaster registration" action={<select className="compact-select" value={village} onChange={(event) => setVillage(event.target.value)}><option>Chhanaghar</option><option>Balipatna</option><option>Begunia</option></select>} /><div className="vulnerable-list">{vulnerable.map(({ household, member, reasons }) => <article key={member.id}><div className="vulnerable-person"><Users size={18} /><div><Link to={`/households/${household.id}`}>{member.name}</Link><span>{household.code} · {household.phone}</span></div></div><div className="badge-wrap">{reasons.map((reason) => <RiskBadge key={reason} value={reason} />)}</div><div className="evacuation-assignment"><MapPin size={14} />{member.pregnancy?.highRisk || member.nutrition?.status === 'SAM' ? 'Assisted transport · ASHA assigned' : 'Shelter support · SHG buddy assigned'}</div></article>)}{!vulnerable.length ? <div className="inline-empty">No active vulnerability flags in this village.</div> : null}</div></Panel>
      <div className="module-side-stack">
        <Panel flush><PanelHeader title="Broadcast alert composer" description="Mock OSDMA, SMS, IVR and push adapters" /><form className="padded-form" onSubmit={issueAlert}><SegmentedControl value={alertType} onChange={setAlertType} label="Alert type" options={[{ value: 'Cyclone', label: 'Cyclone' }, { value: 'Flood', label: 'Flood' }]} /><Field label="Village"><select value={village} onChange={(event) => setVillage(event.target.value)}><option>Chhanaghar</option><option>Balipatna</option><option>Begunia</option></select></Field><Field label="Translated broadcast message" hint="Production translates per receiver language"><textarea rows={5} value={message} onChange={(event) => setMessage(event.target.value)} /></Field><Button type="submit" variant="danger" disabled={message.trim().length < 12}><Siren size={17} />Queue village alert</Button></form></Panel>
        <Panel flush><PanelHeader title="Nearest shelter & route" description="Offline demo data; verify with OSDMA" /><div className="shelter-card"><ShieldCheck size={24} /><h3>{village} Multipurpose Shelter</h3><p>1.2 km · capacity 600 (demo) · accessible entrance</p><ol><li>Assemble at Anganwadi courtyard</li><li>Follow main village road east</li><li>SHG buddies check assigned households</li></ol><Button variant="secondary" onClick={downloadPlan}>Save route offline<Download size={15} /></Button></div></Panel>
      </div>
    </div>
    <div className="clinical-notice"><BellRing size={18} /><div><strong>Integration boundary</strong><span>OSDMA alerts and shelter details are mocks in this workspace. A real rollout requires authorised feeds, official shelter inventories, geofencing and government approval.</span></div></div>
  </div>
}
