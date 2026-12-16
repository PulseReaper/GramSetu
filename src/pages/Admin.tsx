import { useState, type FormEvent } from 'react'
import { Check, CheckCircle2, ChevronRight, CircleAlert, Cloud, FileUp, KeyRound, Plus, RefreshCw, ShieldCheck, UserCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Field, Modal, PageHeader, Panel, PanelHeader, RiskBadge, StatusBadge } from '../components/ui'
import { demoAccounts, roleLabels } from '../data/accounts'
import { languageOptions } from '../i18n'
import { useApp } from '../store/AppContext'
import type { Role } from '../types'

type AdminTab = 'users' | 'approvals' | 'permissions' | 'content' | 'health' | 'audit'
type ManagedUser = { id: string; name: string; email: string; role: Role; location: string; active: boolean }

const initialUsers: ManagedUser[] = demoAccounts.map((account) => ({ id: account.role, name: account.name, email: account.email, role: account.role, location: account.location, active: true }))
const permissionRows = [
  ['State dashboard & drill-down', true, true, true, false, false, false, false],
  ['Household health record', true, true, false, true, true, false, false],
  ['Telemedicine reply', true, false, false, true, false, false, false],
  ['Panchayat complaint resolution', true, true, true, false, false, false, false],
  ['Education register', true, true, false, false, false, true, false],
  ['User administration', true, false, false, false, false, false, false],
] as const

export default function Admin() {
  const { data, activeRole, setViewAsRole, pendingSync, syncNow, resetDemo, resolveTicket } = useApp()
  const [tab, setTab] = useState<AdminTab>('users')
  const [users, setUsers] = useState(initialUsers)
  const [pending, setPending] = useState<ManagedUser[]>([
    { id: 'pending-1', name: 'Rina Pradhan', email: 'rina.asha@example.in', role: 'asha', location: 'Khordha · Jatni', active: false },
    { id: 'pending-2', name: 'Sarat Chandra Behera', email: 'sarat.teacher@example.in', role: 'teacher', location: 'Khordha · Begunia', active: false },
  ])
  const [createOpen, setCreateOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [newUser, setNewUser] = useState({ name: '', email: '', role: 'asha' as Role, location: 'Khordha · Jatni' })
  const [reviewedLanguages, setReviewedLanguages] = useState<Set<string>>(new Set(['en', 'or']))
  const [errorLog, setErrorLog] = useState(['2026-12-16 10:42 · SMS mock adapter retry succeeded · event evt-water-004', '2026-12-16 09:18 · Voice upload resumed after network interruption · case case-0002'])

  const createUser = (event: FormEvent) => {
    event.preventDefault()
    const name = newUser.name.trim()
    const email = newUser.email.trim().toLowerCase()
    if (name.length < 3 || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error('Enter a name of 3–100 characters and a valid email address.')
      return
    }
    if (users.some((user) => user.email.toLowerCase() === email)) {
      toast.error('A demo user with that email already exists.')
      return
    }
    setUsers((current) => [...current, { ...newUser, id: crypto.randomUUID(), name, email, active: true }])
    setNewUser({ name: '', email: '', role: 'asha', location: 'Khordha · Jatni' })
    setCreateOpen(false)
    toast.success('Demo staff account created and audit entry queued.')
  }

  const importCsv = (file: File) => {
    if (file.size > 256 * 1024) {
      toast.error('CSV is too large. Import at most 256 KB and 200 rows.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const lines = String(reader.result ?? '').split(/\r?\n/).filter(Boolean).slice(0, 201)
      const existingEmails = new Set(users.map((user) => user.email.toLowerCase()))
      const imported = lines.slice(1).map((line): ManagedUser | null => {
        const [rawName, rawEmail, role, rawLocation] = line.split(',').map((cell) => cell.trim())
        const name = rawName ?? ''
        const email = (rawEmail ?? '').toLowerCase()
        const location = rawLocation || 'Khordha'
        if (name.length < 3 || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
        if (!role || !Object.hasOwn(roleLabels, role) || location.length > 120 || existingEmails.has(email)) return null
        existingEmails.add(email)
        return { id: crypto.randomUUID(), name, email, role: role as Role, location, active: true }
      }).filter((item): item is ManagedUser => item !== null)
      setUsers((current) => [...current, ...imported])
      toast.success(`${imported.length} valid users imported; ${Math.max(0, lines.length - 1 - imported.length)} rows skipped.`)
    }
    reader.onerror = () => toast.error('The CSV could not be read. No users were imported.')
    reader.readAsText(file)
  }

  return <div className="page">
    <PageHeader eyebrow="STATE PROGRAMME ADMINISTRATION" title="Admin control centre" description="Accounts, scoped permissions, approvals, content, audit and event-queue health. All controls operate on the local demo workspace." actions={<><label className="button button-secondary"><FileUp size={16} />Bulk CSV<input type="file" accept=".csv,text/csv" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) importCsv(file); event.target.value = '' }} /></label><Button onClick={() => setCreateOpen(true)}><Plus size={16} />Create account</Button></>} />
    <div className="admin-tabs" role="tablist">{([['users', 'Users'], ['approvals', `Approvals (${pending.length})`], ['permissions', 'Role matrix'], ['content', 'Content & translations'], ['health', 'System health'], ['audit', 'Audit log']] as Array<[AdminTab, string]>).map(([value, label]) => <button key={value} role="tab" aria-selected={tab === value} className={tab === value ? 'active' : ''} onClick={() => setTab(value)}>{label}</button>)}</div>

    {tab === 'users' ? <Panel flush><PanelHeader title="User management" description="Role changes and deactivation apply immediately in this demo table" /><div className="table-scroll"><table className="data-table"><thead><tr><th>User</th><th>Role</th><th>Scope</th><th>Status</th><th>View as</th><th>Security</th><th>Active</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td><strong>{user.name}</strong><small>{user.email}</small></td><td><select value={user.role} onChange={(event) => { const role = event.target.value as Role; setUsers((current) => current.map((item) => item.id === user.id ? { ...item, role } : item)); toast.success('Role updated in demo user table.') }} aria-label={`Role for ${user.name}`}>{Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select></td><td>{user.location}</td><td><RiskBadge value={user.active ? 'Active' : 'Deactivated'} /></td><td><Button variant="ghost" size="sm" disabled={activeRole !== 'super_admin'} onClick={() => { setViewAsRole(user.role); toast.success(`Now viewing the app as ${roleLabels[user.role]}.`) }}>View<ChevronRight size={14} /></Button></td><td><Button variant="ghost" size="sm" onClick={() => toast.success(`One-time demo password reset link generated for ${user.email}.`)}><KeyRound size={14} />Reset</Button></td><td><button className={user.active ? 'toggle active' : 'toggle'} role="switch" aria-checked={user.active} aria-label={`${user.active ? 'Deactivate' : 'Activate'} ${user.name}`} onClick={() => setUsers((current) => current.map((item) => item.id === user.id ? { ...item, active: !item.active } : item))}><span /></button></td></tr>)}</tbody></table></div></Panel> : null}

    {tab === 'approvals' ? <Panel flush><PanelHeader title="Staff approval queue" description="Citizens activate immediately; staff require area-scoped approval" /><div className="approval-list">{pending.map((user) => <article key={user.id}><div className="approval-icon"><UserCheck size={22} /></div><div><h3>{user.name}</h3><p>{user.email} · {roleLabels[user.role]}</p><span>{user.location}</span></div><div><Button size="sm" onClick={() => { setUsers((current) => [...current, { ...user, active: true }]); setPending((current) => current.filter((item) => item.id !== user.id)); toast.success(`${user.name} approved with ${user.location} scope.`) }}><Check size={15} />Approve</Button><Button size="sm" variant="secondary" onClick={() => setPending((current) => current.filter((item) => item.id !== user.id))}><X size={15} />Reject</Button></div></article>)}{!pending.length ? <div className="success-state"><CheckCircle2 size={28} /><h3>Approval queue clear</h3><p>New staff sign-ups will appear here for review.</p></div> : null}</div></Panel> : null}

    {tab === 'permissions' ? <Panel flush><PanelHeader title="Role & permission matrix" description="UI representation only; production enforcement belongs on every API and database policy" /><div className="table-scroll"><table className="data-table permission-table"><thead><tr><th>Capability</th>{Object.values(roleLabels).map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{permissionRows.map((row) => <tr key={row[0]}><td>{row[0]}</td>{row.slice(1).map((allowed, index) => <td key={index}>{allowed ? <CheckCircle2 size={17} className="text-ok" aria-label="Allowed" /> : <span aria-label="Not allowed">—</span>}</td>)}</tr>)}</tbody></table></div><div className="security-callout"><ShieldCheck size={20} /><div><strong>Production security boundary</strong><p>This static demo does not claim database RLS. The rollout architecture requires Postgres row-level security by role and LGD location scope, signed sessions and server-side checks on every mutation.</p></div></div></Panel> : null}

    {tab === 'content' ? <div className="admin-content-grid"><Panel flush><PanelHeader title="Public content" description="Helplines, schemes, lesson packs and FAQs" /><div className="content-list">{[['Emergency helplines', '112 · 108 · 181 · 1098'], ['Government schemes', 'BSKY · Subhadra · PMKVY · DDU-GKY · NRLM'], ['Offline lesson packs', 'Odia literacy · Numeracy · Health & nutrition'], ['Frequently asked questions', 'Offline sync · referrals · water alerts · SOS']].map(([title, detail]) => <button key={title} onClick={() => toast.success(`${title} editor opened in demo mode.`)}><span><strong>{title}</strong><small>{detail}</small></span><ChevronRight size={16} /></button>)}</div></Panel><Panel flush><PanelHeader title="Translation review" description="Draft/machine strings require human review" /><div className="translation-review-list">{languageOptions.slice(0, 12).map((language) => { const reviewed = reviewedLanguages.has(language.code) || !language.reviewNeeded; return <div key={language.code}><span><strong>{language.nativeName}</strong><small>{language.englishName}</small></span><StatusBadge severity={reviewed ? 'ok' : 'attention'}>{reviewed ? 'Reviewed' : 'Needs review'}</StatusBadge>{!reviewed ? <Button variant="ghost" size="sm" onClick={() => setReviewedLanguages((current) => new Set([...current, language.code]))}>Mark reviewed</Button> : null}</div>})}</div></Panel></div> : null}

    {tab === 'health' ? <div className="health-grid"><div className="summary-cards three"><div><span>Event queue</span><strong>{data.outbox.length}</strong><small>{data.outbox.filter((item) => item.status === 'delivered').length} delivered</small></div><div><span>Pending sync</span><strong>{pendingSync}</strong><small>Offline uploads on this device</small></div><div><span>Service health</span><strong>3/3</strong><small>Demo web · worker · AI adapter</small></div></div><Panel flush><PanelHeader title="Service endpoints" description="Illustrative health adapters; no external infrastructure claimed" /><div className="service-health-list">{[['PWA & offline store', 'healthy', 'Browser localStorage available'], ['Transactional outbox demo', 'healthy', `${data.outbox.length} idempotent events`], ['FastAPI AI adapter', 'mock', 'Not connected in static preview'], ['SMS / IVR gateway', 'mock', 'Messages stored as demo alerts'], ['Postgres + PostGIS', 'deployment', 'Production architecture only']].map(([service, status, detail]) => <div key={service}><Cloud size={18} /><span><strong>{service}</strong><small>{detail}</small></span><RiskBadge value={status} /></div>)}</div><div className="padded-actions"><Button onClick={syncNow}><RefreshCw size={16} />Sync outbox now</Button><Button variant="secondary" onClick={() => setResetOpen(true)}>Reset demo seed</Button></div></Panel><Panel flush><PanelHeader title="Error & retry log" description="No secrets or health payloads logged" /><div className="error-log">{errorLog.map((entry) => <div key={entry}><CircleAlert size={15} /><code>{entry}</code></div>)}</div><div className="padded-actions"><Button variant="secondary" size="sm" onClick={() => setErrorLog([])}>Clear demo log</Button></div></Panel><Panel flush><PanelHeader title="Support desk" description={`${data.tickets.filter((item) => item.status !== 'Resolved').length} open tickets`} /><div className="support-admin-list">{data.tickets.slice(0, 5).map((ticket) => <div key={ticket.id}><span><strong>{ticket.category}</strong><small>{ticket.requester} · {ticket.page}</small></span><RiskBadge value={ticket.status} />{ticket.status !== 'Resolved' ? <Button size="sm" variant="ghost" onClick={() => resolveTicket(ticket.id)}>Resolve</Button> : null}</div>)}</div></Panel></div> : null}

    {tab === 'audit' ? <Panel flush><PanelHeader title="Browser-local demo audit trail" description="Who, what, when and where · mutable on this device; production requires an append-only server log" /><div className="table-scroll"><table className="data-table"><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Location</th></tr></thead><tbody>{data.audit.slice(0, 40).map((entry) => <tr key={entry.id}><td>{new Date(entry.createdAt).toLocaleString('en-IN')}</td><td>{entry.actor}</td><td>{entry.action}</td><td>{entry.target}</td><td>{entry.location}</td></tr>)}</tbody></table></div></Panel> : null}

    {createOpen ? <Modal title="Create staff account" description="Directly activated by the state demo admin." onClose={() => setCreateOpen(false)}><form className="stack-form" onSubmit={createUser}><Field label="Full name"><input value={newUser.name} onChange={(event) => setNewUser((current) => ({ ...current, name: event.target.value }))} required minLength={3} maxLength={100} autoFocus /></Field><Field label="Email"><input type="email" value={newUser.email} onChange={(event) => setNewUser((current) => ({ ...current, email: event.target.value }))} required maxLength={254} /></Field><Field label="Role"><select value={newUser.role} onChange={(event) => setNewUser((current) => ({ ...current, role: event.target.value as Role }))}>{Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select></Field><Field label="Location scope"><select value={newUser.location} onChange={(event) => setNewUser((current) => ({ ...current, location: event.target.value }))}><option>Odisha · State</option><option>Khordha · District</option><option>Khordha · Jatni</option><option>Khordha · Balipatna</option><option>Khordha · Begunia</option></select></Field><div className="form-actions"><Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button><Button type="submit">Create active account</Button></div></form></Modal> : null}
    {resetOpen ? <Modal title="Reset all demo records?" description="This replaces every browser-local change with the original synthetic seed. It cannot be undone." onClose={() => setResetOpen(false)}><div className="form-actions"><Button variant="secondary" onClick={() => setResetOpen(false)}>Keep current records</Button><Button variant="danger" onClick={() => { resetDemo(); setResetOpen(false) }}>Reset demo records</Button></div></Modal> : null}
  </div>
}
