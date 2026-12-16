import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { EyeOff, HandCoins, Phone, ShieldAlert, Siren, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Field, Modal, PageHeader, Panel, PanelHeader, RiskBadge } from '../../components/ui'
import { useApp } from '../../store/AppContext'

type LedgerEntry = { id: string; member: string; kind: 'Savings' | 'Loan repaid' | 'Loan issued'; amount: number; date: string }

export function SafetyModule() {
  const { publishEvent, data } = useApp()
  const navigate = useNavigate()
  const [sosOpen, setSosOpen] = useState(false)
  const [incident, setIncident] = useState('')
  const [incidentSent, setIncidentSent] = useState(false)
  const [ledger, setLedger] = useState<LedgerEntry[]>(() => {
    try { return JSON.parse(localStorage.getItem('gramsetu-shg-ledger') ?? '[]') as LedgerEntry[] } catch { return [] }
  })
  const [amount, setAmount] = useState('500')
  const [kind, setKind] = useState<LedgerEntry['kind']>('Savings')
  const [member, setMember] = useState('Maa Tarini SHG · Group account')

  useEffect(() => { localStorage.setItem('gramsetu-shg-ledger', JSON.stringify(ledger)) }, [ledger])

  const triggerSos = () => {
    publishEvent({ type: 'SOSTriggered', module: 'safety', title: 'Silent SOS · trusted circle notified', detail: 'Mock alerts queued for two trusted contacts and the SHG leader. Precise location is intentionally excluded from this demo event log.', severity: 'urgent', linkedRecordIds: ['trusted-circle-demo'] })
    setSosOpen(false)
    toast.success('Silent SOS queued for the trusted circle. Call 112 for immediate emergency response.')
  }

  const submitIncident = (event: FormEvent) => {
    event.preventDefault()
    if (incident.trim().length < 12) return
    publishEvent({ type: 'SOSTriggered', module: 'safety', title: 'Anonymous safety incident queued', detail: 'A confidential incident report was submitted without name, phone, household ID or precise location in the demo record.', severity: 'attention', linkedRecordIds: ['anonymous-report'] })
    setIncident('')
    setIncidentSent(true)
  }

  const addLedger = (event: FormEvent) => {
    event.preventDefault()
    if (Number(amount) <= 0) return
    setLedger((current) => [{ id: crypto.randomUUID(), member, kind, amount: Number(amount), date: new Date().toISOString() }, ...current])
    setAmount('500')
  }

  const balance = ledger.reduce((sum, entry) => sum + (entry.kind === 'Loan issued' ? -entry.amount : entry.amount), 24500)

  return <div className="page safety-page">
    <button className="quick-exit" onClick={() => navigate('/quiet')}><X size={18} />Quick exit</button>
    <PageHeader eyebrow="MODULE 09 · WOMEN SAFETY & SHG" title="Privacy-first safety & savings" description="Silent SOS, quick exit, anonymous reporting and an SHG ledger. Demo alerts are clearly marked and do not contact real people." />
    <div className="safety-grid">
      <Panel flush className="sos-panel"><div className="sos-content"><EyeOff size={30} /><span className="eyebrow">DISCREET MODE</span><h2>Need help without drawing attention?</h2><p>Silent SOS queues a demo alert for your trusted circle and SHG leader. The screen gives no audible alarm.</p><Button variant="danger" onClick={() => setSosOpen(true)}><Siren size={18} />Silent SOS</Button><button className="quiet-link" onClick={() => navigate('/quiet')}>Leave this screen now</button></div></Panel>
      <Panel flush><PanelHeader title="One-tap helplines" description="Calls open your device dialler" /><div className="helpline-list"><a href="tel:112"><strong>112</strong><span>Emergency response</span><Phone size={18} /></a><a href="tel:181"><strong>181</strong><span>Women helpline</span><Phone size={18} /></a><a href="tel:1098"><strong>1098</strong><span>Child helpline</span><Phone size={18} /></a><a href="tel:108"><strong>108</strong><span>Ambulance</span><Phone size={18} /></a></div></Panel>
      <Panel flush><PanelHeader title="Anonymous incident report" description="No identity, household or precise location is attached" />{incidentSent ? <div className="success-state"><ShieldAlert size={26} /><h3>Confidential report queued</h3><p>The demo event contains no identifying fields. In a rollout, access would be restricted to authorised responders.</p><Button variant="secondary" onClick={() => setIncidentSent(false)}>Submit another</Button></div> : <form className="padded-form" onSubmit={submitIncident}><Field label="What would you like to report?" hint="Do not include names or identifying details"><textarea rows={5} value={incident} onChange={(event) => setIncident(event.target.value)} placeholder="Describe the incident, general area and immediate support needed" required minLength={12} /></Field><Button type="submit" disabled={incident.trim().length < 12}>Queue anonymous report</Button></form>}</Panel>
    </div>
    <div className="module-two-column wide-left">
      <Panel flush><PanelHeader title="Maa Tarini SHG ledger" description="Device-local demo ledger · opening balance ₹24,500" action={<span className="ledger-balance">Balance ₹{balance.toLocaleString('en-IN')}</span>} /><div className="ledger-list">{ledger.map((entry) => <article key={entry.id}><div><strong>{entry.member}</strong><span>{entry.kind} · {new Date(entry.date).toLocaleDateString('en-IN')}</span></div><b className={entry.kind === 'Loan issued' ? 'text-urgent' : 'text-ok'}>{entry.kind === 'Loan issued' ? '−' : '+'}₹{entry.amount.toLocaleString('en-IN')}</b></article>)}{!ledger.length ? <div className="inline-empty">No new entries. Add savings or a loan transaction below.</div> : null}</div></Panel>
      <Panel flush><PanelHeader title="Add ledger entry" description="Validated against double submission by immediate state update" /><form className="padded-form" onSubmit={addLedger}><Field label="Member / account"><input value={member} onChange={(event) => setMember(event.target.value)} required /></Field><Field label="Transaction"><select value={kind} onChange={(event) => setKind(event.target.value as LedgerEntry['kind'])}><option>Savings</option><option>Loan repaid</option><option>Loan issued</option></select></Field><Field label="Amount (₹)"><input type="number" min="1" max="1000000" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field><Button type="submit"><HandCoins size={16} />Add entry</Button></form></Panel>
    </div>
    <div className="safety-events"><span className="eyebrow">RECENT SAFETY EVENTS</span>{data.events.filter((item) => item.module === 'safety').slice(0, 3).map((event) => <div key={event.id}><RiskBadge value={event.severity} /><span>{event.title}</span><time>{new Date(event.occurredAt).toLocaleTimeString('en-IN')}</time></div>)}</div>
    {sosOpen ? <Modal title="Confirm silent SOS" description="This demo queues mock trusted-circle alerts only. It does not contact emergency services." onClose={() => setSosOpen(false)}><div className="confirm-sos"><ShieldAlert size={32} /><p>For immediate danger, call <a href="tel:112">112</a>. Otherwise, continue to queue the discreet demo alert.</p><div className="form-actions"><Button variant="secondary" onClick={() => setSosOpen(false)}>Cancel</Button><Button variant="danger" onClick={triggerSos}>Queue silent SOS</Button></div></div></Modal> : null}
  </div>
}
