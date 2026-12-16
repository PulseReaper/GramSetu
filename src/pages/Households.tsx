import { useDeferredValue, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronLeft, ChevronRight, Filter, Plus, Search, Users } from 'lucide-react'
import { Button, EmptyState, Field, Modal, PageHeader, Panel, RiskBadge } from '../components/ui'
import { LocationPicker, type LocationSelection } from '../components/location/LocationPicker'
import { errorMessage } from '../lib/api'
import { useCreateHousehold, useHouseholds, useWaterSourceOptions } from '../modules/households/api'
import { useSession } from '../modules/auth/session'

export default function Households() {
  const { user } = useSession()
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [location, setLocation] = useState<LocationSelection>({})
  const [risk, setRisk] = useState('all')
  const [cursors, setCursors] = useState<string[]>([])
  const [addOpen, setAddOpen] = useState(false)
  const currentCursor = cursors.at(-1)
  const households = useHouseholds({
    q: deferredQuery || undefined,
    villageCode: location.villageCode,
    risk: risk === 'all' ? undefined : risk,
    limit: 10,
    cursor: currentCursor,
  })
  const data = households.data
  const items = data?.items ?? []
  const canCreate = user?.role === 'asha' || user?.role === 'super_admin'

  const clearFilters = () => {
    setQuery('')
    setLocation({})
    setRisk('all')
    setCursors([])
  }

  return (
    <div className="page">
      <PageHeader eyebrow="SHARED HOUSEHOLD RECORD" title="Household register" description="Server-scoped records connect health, nutrition, water, safety, skills and disaster readiness through real LGD locations." actions={canCreate ? <Button onClick={() => setAddOpen(true)}><Plus size={17} />Register household</Button> : undefined} />
      <div className="household-summary-row"><div><strong>{data?.summary.households ?? '—'}</strong><span>households in your scope</span></div><div><strong>{data?.summary.members ?? '—'}</strong><span>household members</span></div><div><strong>{data?.summary.highRiskPregnancies ?? '—'}</strong><span>high-risk pregnancies</span></div><div><strong>{data?.summary.samChildren ?? '—'}</strong><span>SAM follow-ups</span></div></div>
      <Panel flush>
        <div className="filter-bar">
          <div className="inline-search grow"><Search size={17} /><input value={query} onChange={(event) => { setQuery(event.target.value); setCursors([]) }} placeholder="Search name or household code" aria-label="Search households" /></div>
          <label className="filter-select"><Filter size={15} /><span className="sr-only">Vulnerability</span><select value={risk} onChange={(event) => { setRisk(event.target.value); setCursors([]) }}><option value="all">All risk flags</option><option value="pregnancy">Pregnancy</option><option value="high_risk_pregnancy">High-risk pregnancy</option><option value="SAM">SAM</option><option value="MAM">MAM</option><option value="elderly">Elderly</option></select></label>
          {(query || location.villageCode || risk !== 'all') ? <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button> : null}
        </div>
        <details className="filter-location"><summary><Filter size={14} />Filter by LGD location{location.villageCode ? ` · village ${location.villageCode}` : ''}</summary><LocationPicker value={location} onChange={(next) => { setLocation(next); setCursors([]) }} /></details>
        {households.isLoading ? <div className="page-loader" aria-label="Loading households"><span /><span /><span /></div> : null}
        {households.error ? <EmptyState title="Households could not be loaded" description={errorMessage(households.error)} actionLabel="Retry" onAction={() => households.refetch()} /> : null}
        {!households.isLoading && !households.error && items.length ? <div className="table-scroll"><table className="data-table household-table"><thead><tr><th>Household record</th><th>Location</th><th>Members</th><th>Linked risks</th><th>Water</th><th>Last update</th><th><span className="sr-only">Open</span></th></tr></thead><tbody>{items.map((household) => <tr key={household.id}><td><Link to={`/households/${household.id}`}><strong>{household.headName}</strong><small>{household.code} · {household.phone}</small></Link></td><td><strong>{household.location.village}</strong><small>{household.location.gp} GP · {household.location.block}</small></td><td><span className="member-count"><Users size={15} />{household.memberCount}</span></td><td><div className="badge-wrap">{household.vulnerabilities.length ? household.vulnerabilities.slice(0, 3).map((item) => <RiskBadge key={item} value={item} />) : <span className="muted">No active flags</span>}</div></td><td>{household.waterSourceCount ? `${household.waterSourceCount} source${household.waterSourceCount > 1 ? 's' : ''}` : 'Not linked'}</td><td>{new Date(household.updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td><td><Link className="icon-button" to={`/households/${household.id}`} aria-label={`Open ${household.headName}`}><ChevronRight size={17} /></Link></td></tr>)}</tbody></table></div> : null}
        {!households.isLoading && !households.error && !items.length ? <EmptyState title="No households match" description="Clear the filters or register a household with a real LGD village and water-source link." actionLabel="Clear filters" onAction={clearFilters} /> : null}
        <div className="pagination"><span>{households.isFetching && !households.isLoading ? 'Refreshing…' : `${items.length} records on this page`}</span><div><Button variant="secondary" size="sm" disabled={!cursors.length} onClick={() => setCursors((current) => current.slice(0, -1))}><ChevronLeft size={15} />Previous</Button><span>Page {cursors.length + 1}</span><Button variant="secondary" size="sm" disabled={!data?.nextCursor} onClick={() => { if (data?.nextCursor) setCursors((current) => [...current, data.nextCursor!]) }}>Next<ChevronRight size={15} /></Button></div></div>
      </Panel>
      {addOpen ? <RegisterHouseholdModal onClose={() => setAddOpen(false)} /> : null}
    </div>
  )
}

function RegisterHouseholdModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const create = useCreateHousehold()
  const [location, setLocation] = useState<LocationSelection>({})
  const waterOptions = useWaterSourceOptions(location.villageCode)
  const [form, setForm] = useState({ headName: '', phone: '', dateOfBirth: '', sex: 'female' as 'female' | 'male' | 'other', skills: '', preferredLanguage: 'or' as 'or' | 'en' | 'hi', waterSourceId: '' })
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (form.headName.trim().length < 2 || !/^[6-9]\d{9}$/.test(form.phone) || !form.dateOfBirth || !location.villageCode || !consent) {
      setError('Complete the name, valid mobile, adult date of birth, LGD village, and consent.')
      return
    }
    setError('')
    try {
      const created = await create.mutateAsync({
        headName: form.headName.trim(),
        phone: form.phone,
        preferredLanguage: form.preferredLanguage,
        villageCode: location.villageCode,
        waterSourceId: form.waterSourceId || undefined,
        dateOfBirth: form.dateOfBirth,
        sex: form.sex,
        skills: form.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
        consentAccepted: true,
      })
      onClose()
      navigate(`/households/${created.household.id}`)
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  return <Modal title="Register a household" description="The shared record, first member, water link, audit and outbox event are saved in one server transaction." onClose={() => !create.isPending && onClose()} wide>
    <form onSubmit={submit} className="form-grid">
      <Field label="Head of household"><input value={form.headName} onChange={(event) => setForm({ ...form, headName: event.target.value })} minLength={2} maxLength={120} autoFocus required /></Field>
      <Field label="Mobile number" hint="Encrypted at rest; used only for requested household services"><input inputMode="numeric" maxLength={10} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value.replace(/\D/g, '') })} required /></Field>
      <Field label="Date of birth" hint="The household head must be an adult"><input type="date" value={form.dateOfBirth} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })} required /></Field>
      <Field label="Sex"><select value={form.sex} onChange={(event) => setForm({ ...form, sex: event.target.value as typeof form.sex })}><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></Field>
      <LocationPicker value={location} onChange={(next) => { setLocation(next); setForm((current) => ({ ...current, waterSourceId: '' })) }} />
      <Field label="Drinking-water source" hint={waterOptions.error ? errorMessage(waterOptions.error) : 'Only sources linked to the selected LGD village are shown'}><select value={form.waterSourceId} onChange={(event) => setForm({ ...form, waterSourceId: event.target.value })} disabled={!location.villageCode || waterOptions.isLoading}><option value="">Link later</option>{(waterOptions.data?.items ?? []).map((source) => <option key={source.id} value={source.id}>{source.name} · {source.status}</option>)}</select></Field>
      <Field label="Preferred language"><select value={form.preferredLanguage} onChange={(event) => setForm({ ...form, preferredLanguage: event.target.value as typeof form.preferredLanguage })}><option value="or">Odia</option><option value="en">English</option><option value="hi">Hindi</option></select></Field>
      <Field label="Skills" hint="Optional · comma separated"><input value={form.skills} onChange={(event) => setForm({ ...form, skills: event.target.value })} placeholder="Agriculture, Tailoring" /></Field>
      <label className="check-field full-span"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required /><span>The household consents to a linked record for requested health, nutrition, water, safety and disaster services. Each field remains purpose-limited.</span></label>
      {error ? <div className="form-error-banner full-span">{error}</div> : null}
      <div className="form-note full-span">Registration is saved immediately. Its HouseholdRegistered event enters the persistent server outbox for timeline processing.</div>
      <div className="form-actions full-span"><Button type="button" variant="secondary" onClick={onClose} disabled={create.isPending}>Cancel</Button><Button type="submit" loading={create.isPending}>Create shared record</Button></div>
    </form>
  </Modal>
}
