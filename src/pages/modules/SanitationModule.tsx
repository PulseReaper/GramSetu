import { useState, type FormEvent } from 'react'
import { Camera, CheckCircle2, Clock3, LocateFixed, MapPin, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Field, PageHeader, Panel, PanelHeader, RiskBadge } from '../../components/ui'
import { useApp } from '../../store/AppContext'

export function SanitationModule() {
  const { data, addComplaint, resolveComplaint, activeRole } = useApp()
  const [category, setCategory] = useState('Overflowing waste point')
  const [description, setDescription] = useState('')
  const [village, setVillage] = useState('Chhanaghar')
  const [photoName, setPhotoName] = useState('')
  const [coordinates, setCoordinates] = useState('')
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState('')
  const [observedAt] = useState(() => Date.now())

  const locate = () => {
    if (!navigator.geolocation) { setError('Location is unavailable. Enter the landmark in the description.'); return }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => { setCoordinates(`${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`); setLocating(false) },
      () => { setError('Location permission was not granted. The report can still be submitted with a village and landmark.'); setLocating(false) },
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (description.trim().length < 10) { setError('Describe the issue and nearby landmark in at least 10 characters.'); return }
    addComplaint({ category, description: `${description.trim()}${coordinates ? ` · GPS ${coordinates}` : ''}`, village, photoName: photoName || undefined })
    setDescription('')
    setPhotoName('')
    setCoordinates('')
    setError('')
    toast.success('Complaint filed and 48-hour panchayat SLA started.')
  }

  return <div className="page">
    <PageHeader eyebrow="MODULE 04 · SANITATION & WASTE" title="Issue reports & public resolution log" description="Photo, GPS and landmark reports enter a panchayat SLA queue. Resolution uploads an after-photo record instead of silently closing the issue." />
    <div className="module-two-column wide-left">
      <Panel flush><PanelHeader title="Panchayat work queue" description={`${data.complaints.filter((item) => item.status !== 'Resolved').length} active · oldest first`} /><div className="complaint-list">{[...data.complaints].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((complaint) => {
        const elapsed = Math.max(0, Math.floor((observedAt - new Date(complaint.createdAt).getTime()) / 36e5))
        const remaining = complaint.slaHours - elapsed
        return <article key={complaint.id}><div className="complaint-top"><span className="complaint-id">{complaint.id.slice(0, 20)}</span><RiskBadge value={complaint.status} /></div><h3>{complaint.category}</h3><p>{complaint.description}</p><div className="complaint-meta"><span><MapPin size={14} />{complaint.village}</span><span><Clock3 size={14} />{complaint.status === 'Resolved' ? 'SLA closed' : remaining >= 0 ? `${remaining}h SLA remaining` : `${Math.abs(remaining)}h overdue`}</span></div><div className="photo-record"><span><Camera size={15} />Before: {complaint.photoName ?? 'No photo attached'}</span>{complaint.resolutionPhotoName ? <span><CheckCircle2 size={15} />After: {complaint.resolutionPhotoName}</span> : null}</div>{complaint.status !== 'Resolved' && (activeRole === 'panchayat_officer' || activeRole === 'super_admin' || activeRole === 'district_officer') ? <label className="resolution-upload"><Upload size={15} />Resolve with after-photo file name<input type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) { resolveComplaint(complaint.id, file.name); toast.success('Resolution added to the public log.') } }} /></label> : null}</article>
      })}</div></Panel>
      <Panel flush><PanelHeader title="Report an issue" description="Works with minimal typing; offline report enters outbox" /><form className="padded-form" onSubmit={submit}>
        <Field label="Issue category"><select value={category} onChange={(event) => setCategory(event.target.value)}><option>Overflowing waste point</option><option>Blocked drain</option><option>Dead animal</option><option>Broken community toilet</option><option>Burning waste</option><option>Other sanitation issue</option></select></Field>
        <Field label="Village"><select value={village} onChange={(event) => setVillage(event.target.value)}><option>Chhanaghar</option><option>Balipatna</option><option>Begunia</option></select></Field>
        <Field label="Description & landmark" error={error}><textarea rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Example: waste piled beside the anganwadi entrance" /></Field>
        <div className="form-note">GPS is optional. Selecting Capture GPS requests browser permission and stores coordinates unencrypted in this device-local demo record; do not use a real person’s precise location.</div>
        <div className="location-actions"><Button type="button" variant="secondary" onClick={locate} loading={locating}><LocateFixed size={16} />{coordinates ? 'Location captured' : 'Capture GPS'}</Button>{coordinates ? <span aria-live="polite">{coordinates}</span> : <span>No coordinates captured</span>}</div>
        <Field label="Before photo" hint="File name only — the image is NOT stored or uploaded in this demo."><input type="file" accept="image/*" capture="environment" onChange={(event) => setPhotoName(event.target.files?.[0]?.name ?? '')} /></Field>
        <Button type="submit">File complaint & start SLA</Button>
      </form></Panel>
    </div>
  </div>
}
