import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Activity, AlertTriangle, FileDown, Mic, MicOff, Printer, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Field, PageHeader, Panel, PanelHeader, RiskBadge } from '../../components/ui'
import { useApp } from '../../store/AppContext'

type Risk = 'low' | 'refer' | 'urgent'
type Recognition = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null }
type RecognitionWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }

export function HealthModule() {
  const { data, publishEvent, language } = useApp()
  const [householdId, setHouseholdId] = useState(data.households[0]?.id ?? '')
  const household = data.households.find((item) => item.id === householdId)
  const [memberId, setMemberId] = useState(household?.members[0]?.id ?? '')
  const [complaint, setComplaint] = useState('')
  const [temperature, setTemperature] = useState('98.6')
  const [systolic, setSystolic] = useState('120')
  const [days, setDays] = useState('1')
  const [dangerSigns, setDangerSigns] = useState<string[]>([])
  const [listening, setListening] = useState(false)
  const [result, setResult] = useState<{ risk: Risk; reasons: string[] } | null>(null)
  const member = household?.members.find((item) => item.id === memberId)

  const dangerOptions = ['Difficulty breathing', 'Unconscious or confused', 'Severe bleeding', 'Seizure', 'Unable to drink or breastfeed']
  const memberAge = member?.age ?? 30
  const score = (() => {
    const reasons: string[] = []
    let risk: Risk = 'low'
    const temp = Number(temperature)
    const bp = Number(systolic)
    const duration = Number(days)
    if (dangerSigns.length) { risk = 'urgent'; reasons.push(`Danger sign reported: ${dangerSigns.join(', ')}`) }
    if (temp >= 104) { risk = 'urgent'; reasons.push(`Very high temperature: ${temp}°F`) }
    else if (temp >= 102) { risk = risk === 'urgent' ? risk : 'refer'; reasons.push(`High fever: ${temp}°F`) }
    if (bp >= 180) { risk = 'urgent'; reasons.push(`Systolic BP is very high: ${bp} mmHg`) }
    else if (bp >= 140) { risk = risk === 'urgent' ? risk : 'refer'; reasons.push(`Elevated systolic BP: ${bp} mmHg`) }
    if (duration >= 3 && temp >= 100.4) { risk = risk === 'urgent' ? risk : 'refer'; reasons.push(`Fever has persisted for ${duration} days`) }
    if (memberAge < 5 && complaint.toLowerCase().includes('diarr')) { risk = risk === 'urgent' ? risk : 'refer'; reasons.push('Child under five with diarrhoea needs hydration and referral assessment') }
    if (!reasons.length) reasons.push('No configured danger signs or referral thresholds detected')
    return { risk, reasons }
  })()

  const chooseHousehold = (id: string) => {
    setHouseholdId(id)
    const next = data.households.find((item) => item.id === id)
    setMemberId(next?.members[0]?.id ?? '')
    setResult(null)
  }

  const toggleVoice = () => {
    const RecognitionClass = (window as RecognitionWindow).SpeechRecognition ?? (window as RecognitionWindow).webkitSpeechRecognition
    if (!RecognitionClass) {
      toast.error('Voice input is not supported here. Type the complaint or use the Bhashini adapter in a production rollout.')
      return
    }
    if (listening) { setListening(false); return }
    const recognition = new RecognitionClass()
    recognition.lang = language === 'or' ? 'or-IN' : language === 'hi' ? 'hi-IN' : 'en-IN'
    recognition.interimResults = false
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? ''
      setComplaint((current) => `${current} ${transcript}`.trim())
    }
    recognition.onerror = () => { setListening(false); toast.error('Voice input could not be captured. Please type instead.') }
    recognition.onend = () => setListening(false)
    setListening(true)
    recognition.start()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!complaint.trim() || !member) return
    setResult(score)
    if (score.risk !== 'low') {
      publishEvent({
        householdId,
        type: 'ReferralCreated',
        module: 'health',
        title: `${score.risk === 'urgent' ? 'Urgent' : 'PHC'} referral · ${member.name}`,
        detail: `${complaint.trim()}. Reasons: ${score.reasons.join('; ')}. Nearest referral point: Jatni CHC (demo).`,
        severity: score.risk === 'urgent' ? 'urgent' : 'attention',
        linkedRecordIds: [member.id],
      })
    }
  }

  return <div className="page">
    <PageHeader eyebrow="MODULE 01 · EXPLAINABLE SCREENING" title="AI primary screening" description="Guided symptom triage for field workers. Every result shows its reasons and creates a referral only when a configured threshold is met." actions={<Button variant="secondary" onClick={() => window.print()}><Printer size={16} />Print referral slip</Button>} />
    <div className="clinical-notice"><ShieldCheck size={18} /><div><strong>Screening support, not a diagnosis</strong><span>Rule-based demo logic does not replace assessment by a qualified health professional.</span></div></div>
    <div className="module-two-column">
      <Panel flush><PanelHeader title="Guided symptom assessment" description="Required fields are validated before a referral is created" /><form className="padded-form" onSubmit={submit}>
        <div className="form-grid"><Field label="Household"><select value={householdId} onChange={(event) => chooseHousehold(event.target.value)}>{data.households.map((item) => <option key={item.id} value={item.id}>{item.headName} · {item.location.village}</option>)}</select></Field><Field label="Person"><select value={memberId} onChange={(event) => setMemberId(event.target.value)}>{household?.members.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.age} years</option>)}</select></Field></div>
        <Field label="Chief complaint" error={!complaint.trim() && result ? 'Describe the symptoms before screening.' : undefined}><div className="voice-input"><textarea rows={4} value={complaint} onChange={(event) => setComplaint(event.target.value)} placeholder="Example: fever and loose stools since yesterday" required /><button type="button" className={listening ? 'listening' : ''} onClick={toggleVoice} aria-label={listening ? 'Stop voice input' : 'Start voice input'}>{listening ? <MicOff size={19} /> : <Mic size={19} />}{listening ? 'Listening…' : 'Voice'}</button></div></Field>
        <div className="form-grid three"><Field label="Temperature (°F)"><input type="number" step="0.1" min="90" max="110" value={temperature} onChange={(event) => setTemperature(event.target.value)} /></Field><Field label="Systolic BP"><input type="number" min="60" max="260" value={systolic} onChange={(event) => setSystolic(event.target.value)} /></Field><Field label="Duration (days)"><input type="number" min="0" max="60" value={days} onChange={(event) => setDays(event.target.value)} /></Field></div>
        <fieldset className="checkbox-fieldset"><legend>Danger signs</legend><div className="checkbox-grid">{dangerOptions.map((option) => <label key={option}><input type="checkbox" checked={dangerSigns.includes(option)} onChange={(event) => setDangerSigns((current) => event.target.checked ? [...current, option] : current.filter((item) => item !== option))} /><span>{option}</span></label>)}</div></fieldset>
        <Button type="submit" disabled={!complaint.trim() || !member}><Activity size={17} />Run transparent screening</Button>
      </form></Panel>
      <div className="module-side-stack">
        <Panel flush><PanelHeader title="Live rule preview" description="Changes as inputs change" /><div className={`screening-result ${score.risk}`}><div className="screening-score"><span>{score.risk === 'low' ? 'LOW RISK' : score.risk === 'refer' ? 'REFER TO PHC' : 'URGENT REFERRAL'}</span><RiskBadge value={score.risk} /></div><ul>{score.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>{score.risk === 'urgent' ? <a className="emergency-link" href="tel:108"><AlertTriangle size={16} />Call 108 ambulance</a> : null}</div></Panel>
        {result ? <Panel flush><PanelHeader title="Referral created" description="Shared household timeline updated" /><div className="referral-slip"><span className="eyebrow">JATNI CHC · DEMO REFERRAL</span><h3>{member?.name}</h3><p>{complaint}</p><dl><div><dt>Screening</dt><dd>{result.risk.toUpperCase()}</dd></div><div><dt>Vitals</dt><dd>{temperature}°F · BP {systolic}/—</dd></div><div><dt>Reasons</dt><dd>{result.reasons.join('; ')}</dd></div></dl><Link to={`/households/${householdId}`}>Open household timeline<FileDown size={15} /></Link></div></Panel> : <Panel flush><PanelHeader title="What happens next?" /><ol className="mini-process"><li>Screening reasons are shown to the field worker.</li><li>Refer/urgent outcomes publish ReferralCreated.</li><li>The household timeline and doctor worklist update together.</li></ol></Panel>}
      </div>
    </div>
  </div>
}
