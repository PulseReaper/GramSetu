import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { FileAudio, FileImage, Paperclip, Send, Stethoscope } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Field, PageHeader, Panel, PanelHeader, RiskBadge } from '../../components/ui'
import { useApp } from '../../store/AppContext'

export function TelemedModule() {
  const { data, addTelemedicineCase, replyTelemedicineCase, activeRole, effectiveOnline } = useApp()
  const [householdId, setHouseholdId] = useState(data.households[0]?.id ?? '')
  const household = data.households.find((item) => item.id === householdId)
  const [memberId, setMemberId] = useState(household?.members[0]?.id ?? '')
  const [complaint, setComplaint] = useState('')
  const [vitals, setVitals] = useState('Temp 98.6°F · BP 120/80 · SpO₂ 98%')
  const [files, setFiles] = useState<string[]>([])
  const [callback, setCallback] = useState(false)
  const [reply, setReply] = useState<Record<string, string>>({})
  const [error, setError] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (complaint.trim().length < 8 || !vitals.trim()) { setError('Add a complaint of at least 8 characters and the available vitals.'); return }
    addTelemedicineCase({ householdId, memberId, chiefComplaint: `${complaint.trim()}${callback ? ' · Callback requested' : ''}`, vitals: vitals.trim(), attachmentNames: files })
    setComplaint('')
    setFiles([])
    setCallback(false)
    setError('')
    toast.success(effectiveOnline ? 'Case packet queued for the doctor.' : 'Case packet stored offline. It will sync when reconnected.')
  }

  return <div className="page">
    <PageHeader eyebrow="MODULE 03 · STORE-AND-FORWARD" title="Telemedicine case packets" description="Vitals, photos and voice-note metadata travel as one packet. A doctor replies asynchronously—no live video call or continuous connection required." />
    <div className="module-two-column wide-left">
      <Panel flush><PanelHeader title="Doctor consultation queue" description={`${data.telemedicineCases.filter((item) => item.status === 'Awaiting doctor').length} awaiting review · ${activeRole === 'doctor' ? 'Doctor reply enabled' : 'Sign in as PHC Doctor to reply'}`} /><div className="case-list">{data.telemedicineCases.map((item) => {
        const itemHousehold = data.households.find((household) => household.id === item.householdId)
        const member = itemHousehold?.members.find((person) => person.id === item.memberId)
        return <article key={item.id}><div className="case-header"><div><span className="eyebrow">{item.id.slice(0, 18)}</span><Link to={`/households/${item.householdId}`}>{member?.name ?? 'Household member'} · {itemHousehold?.location.village}</Link></div><RiskBadge value={item.status} /></div><h3>{item.chiefComplaint}</h3><p>{item.vitals}</p><div className="attachment-row">{item.attachmentNames.map((name) => <span key={name}>{name.toLowerCase().endsWith('.jpg') || name.toLowerCase().endsWith('.png') ? <FileImage size={14} /> : <FileAudio size={14} />}{name}</span>)}{!item.attachmentNames.length ? <span><Paperclip size={14} />No attachments</span> : null}</div>{item.doctorReply ? <div className="doctor-reply"><strong>Dr. Ananya Mohanty · Advice</strong><p>{item.doctorReply}</p></div> : activeRole === 'doctor' || activeRole === 'super_admin' ? <form className="reply-form" onSubmit={(event) => { event.preventDefault(); if ((reply[item.id] ?? '').trim().length > 5) replyTelemedicineCase(item.id, reply[item.id].trim()) }}><textarea rows={2} value={reply[item.id] ?? ''} onChange={(event) => setReply((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Advice, prescription note, or referral instructions" aria-label={`Reply to ${member?.name}`} /><Button size="sm" type="submit" disabled={(reply[item.id] ?? '').trim().length < 6}><Send size={15} />Send advice</Button></form> : <span className="muted">Awaiting doctor review</span>}</article>
      })}</div></Panel>
      <Panel flush><PanelHeader title="New case packet" description={effectiveOnline ? 'Ready to sync' : 'Offline: saved to the device outbox'} /><form className="padded-form" onSubmit={submit}>
        <Field label="Household"><select value={householdId} onChange={(event) => { setHouseholdId(event.target.value); const next = data.households.find((item) => item.id === event.target.value); setMemberId(next?.members[0]?.id ?? '') }}>{data.households.map((item) => <option key={item.id} value={item.id}>{item.headName} · {item.location.village}</option>)}</select></Field>
        <Field label="Patient"><select value={memberId} onChange={(event) => setMemberId(event.target.value)}>{household?.members.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.age} years</option>)}</select></Field>
        <Field label="Chief complaint" error={error}><textarea rows={4} value={complaint} onChange={(event) => setComplaint(event.target.value)} placeholder="Symptoms, duration, relevant history" /></Field>
        <Field label="Vitals"><textarea rows={2} value={vitals} onChange={(event) => setVitals(event.target.value)} /></Field>
        <Field label="Photos or voice note" hint="File names only — images and audio are NOT stored or uploaded in this demo. Production requires encrypted signed storage."><input type="file" multiple accept="image/*,audio/*" onChange={(event) => setFiles(Array.from(event.target.files ?? []).map((file) => file.name))} /></Field>
        {files.length ? <div className="file-chip-list">{files.map((file) => <span key={file}><Paperclip size={13} />{file}</span>)}</div> : null}
        <label className="check-field"><input type="checkbox" checked={callback} onChange={(event) => setCallback(event.target.checked)} /><span>Request a callback when the doctor reviews</span></label>
        <div className="privacy-note"><Stethoscope size={16} />No personal health data is sent to an external AI provider. Mock storage is local to this browser.</div>
        <Button type="submit">Queue case packet</Button>
      </form></Panel>
    </div>
  </div>
}
