import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronLeft, ChevronRight, Filter, Plus, Search, Users } from 'lucide-react'
import { Button, EmptyState, Field, Modal, PageHeader, Panel, RiskBadge } from '../components/ui'
import { useApp } from '../store/AppContext'

export default function Households() {
  const { data, addHousehold, effectiveOnline } = useApp()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [village, setVillage] = useState('all')
  const [risk, setRisk] = useState('all')
  const [page, setPage] = useState(1)
  const [addOpen, setAddOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ headName: '', phone: '', village: 'Chhanaghar', block: 'Jatni', gp: 'Jatni', waterSourceId: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const pageSize = 10
  const villages = Array.from(new Set(data.households.map((item) => item.location.village))).sort()

  const filtered = useMemo(() => data.households.filter((household) => {
    const matchesQuery = `${household.headName} ${household.code} ${household.phone}`.toLowerCase().includes(query.toLowerCase())
    const matchesVillage = village === 'all' || household.location.village === village
    const vulnerabilities = household.members.flatMap((member) => member.vulnerabilities)
    const matchesRisk = risk === 'all' || vulnerabilities.some((item) => item.toLowerCase().includes(risk.toLowerCase()))
    return matchesQuery && matchesVillage && matchesRisk
  }), [data.households, query, village, risk])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize)

  const updateForm = (key: keyof typeof form, value: string) => {
    setForm((current) => {
      const next = { ...current, [key]: value }
      if (key === 'village') {
        next.block = value === 'Chhanaghar' ? 'Jatni' : value
        next.gp = value === 'Chhanaghar' ? 'Jatni' : value
      }
      return next
    })
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (form.headName.trim().length < 3) nextErrors.headName = 'Enter the full name of the head of household.'
    if (!/^[6-9]\d{9}$/.test(form.phone)) nextErrors.phone = 'Enter a valid 10-digit Indian mobile number.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setSaving(true)
    await new Promise((resolve) => window.setTimeout(resolve, 450))
    const id = addHousehold({ ...form, headName: form.headName.trim(), waterSourceId: form.waterSourceId || undefined })
    setSaving(false)
    setAddOpen(false)
    navigate(`/households/${id}`)
  }

  return (
    <div className="page">
      <PageHeader eyebrow="SHARED HOUSEHOLD RECORD" title="Household register" description="One record connects health, nutrition, water, safety, skills and disaster readiness. No duplicate village lists." actions={<Button onClick={() => setAddOpen(true)}><Plus size={17} />Register household</Button>} />
      <div className="household-summary-row"><div><strong>{data.households.length}</strong><span>detailed households</span></div><div><strong>{data.households.reduce((sum, item) => sum + item.members.length, 0)}</strong><span>household members</span></div><div><strong>{data.households.filter((item) => item.members.some((member) => member.pregnancy?.highRisk)).length}</strong><span>high-risk pregnancies</span></div><div><strong>{data.households.filter((item) => item.members.some((member) => member.nutrition?.status === 'SAM')).length}</strong><span>SAM follow-ups</span></div></div>
      <Panel flush>
        <div className="filter-bar">
          <div className="inline-search grow"><Search size={17} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Search name, record code or phone" aria-label="Search households" /></div>
          <label className="filter-select"><Filter size={15} /><span className="sr-only">Village</span><select value={village} onChange={(event) => { setVillage(event.target.value); setPage(1) }}><option value="all">All villages</option>{villages.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="filter-select"><span className="sr-only">Vulnerability</span><select value={risk} onChange={(event) => { setRisk(event.target.value); setPage(1) }}><option value="all">All risk flags</option><option value="pregnancy">Pregnancy</option><option value="SAM">SAM</option><option value="MAM">MAM</option><option value="Elderly">Elderly</option><option value="Disability">Disability</option></select></label>
        </div>
        {visible.length ? <div className="table-scroll"><table className="data-table household-table"><thead><tr><th>Household record</th><th>Location</th><th>Members</th><th>Linked risks</th><th>Water</th><th>Last update</th><th><span className="sr-only">Open</span></th></tr></thead><tbody>{visible.map((household) => {
          const vulnerabilities = Array.from(new Set(household.members.flatMap((member) => member.vulnerabilities)))
          return <tr key={household.id}><td><Link to={`/households/${household.id}`}><strong>{household.headName}</strong><small>{household.code} · {household.phone}</small></Link></td><td><strong>{household.location.village}</strong><small>{household.location.gp} GP · {household.location.block}</small></td><td><span className="member-count"><Users size={15} />{household.members.length}</span></td><td><div className="badge-wrap">{vulnerabilities.length ? vulnerabilities.slice(0, 3).map((item) => <RiskBadge key={item} value={item} />) : <span className="muted">No active flags</span>}</div></td><td>{household.waterSourceIds.length ? `${household.waterSourceIds.length} source${household.waterSourceIds.length > 1 ? 's' : ''}` : 'Not linked'}</td><td>{new Date(household.updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td><td><Link className="icon-button" to={`/households/${household.id}`} aria-label={`Open ${household.headName}`}><ChevronRight size={17} /></Link></td></tr>
        })}</tbody></table></div> : <EmptyState title="No households match" description="Clear a filter or register a new household with its location and water-source links." actionLabel="Clear filters" onAction={() => { setQuery(''); setVillage('all'); setRisk('all') }} />}
        <div className="pagination"><span>Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}</span><div><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={15} />Previous</Button><span>Page {page} / {pageCount}</span><Button variant="secondary" size="sm" disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)}>Next<ChevronRight size={15} /></Button></div></div>
      </Panel>

      {addOpen ? <Modal title="Register a household" description="Creates the shared record and its first HouseholdRegistered event." onClose={() => !saving && setAddOpen(false)} wide>
        <form onSubmit={submit} className="form-grid">
          <Field label="Head of household" error={errors.headName}><input value={form.headName} onChange={(event) => updateForm('headName', event.target.value)} placeholder="Full name" autoFocus /></Field>
          <Field label="Mobile number" error={errors.phone} hint="Used for demo SMS alerts"><input inputMode="numeric" maxLength={10} value={form.phone} onChange={(event) => updateForm('phone', event.target.value.replace(/\D/g, ''))} placeholder="10-digit mobile" /></Field>
          <Field label="Village"><select value={form.village} onChange={(event) => updateForm('village', event.target.value)}>{villages.map((item) => <option key={item}>{item}</option>)}</select></Field>
          <Field label="Block"><input value={form.block} readOnly /></Field>
          <Field label="Gram Panchayat"><input value={form.gp} readOnly /></Field>
          <Field label="Drinking-water source" hint="Links future failed tests to this household"><select value={form.waterSourceId} onChange={(event) => updateForm('waterSourceId', event.target.value)}><option value="">Link later</option>{data.waterSources.filter((item) => item.location.village === form.village).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <div className="form-note full-span">Location codes below district level are synthetic demo identifiers. {effectiveOnline ? 'The event will enter the outbox and deliver automatically.' : 'You are offline; the event will remain queued on this device.'}</div>
          <div className="form-actions full-span"><Button type="button" variant="secondary" onClick={() => setAddOpen(false)} disabled={saving}>Cancel</Button><Button type="submit" loading={saving}>Create shared record</Button></div>
        </form>
      </Modal> : null}
    </div>
  )
}
