import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ChevronLeft, ChevronRight, MapPin, RotateCcw, ShieldCheck, Users } from 'lucide-react'
import { OdishaMap } from '../components/OdishaMap'
import { DashboardAnalytics, type AttentionMetric } from '../components/DashboardAnalytics'
import { Button, EmptyState, PageHeader, Panel, PanelHeader } from '../components/ui'
import { roleLabels } from '../data/accounts'
import { errorMessage } from '../lib/api'
import { useDashboard } from '../modules/dashboard/api'
import { useSession } from '../modules/auth/session'
import type { DashboardChild } from '@contracts/api'

type Metric = AttentionMetric
type PathItem = { level: 'district' | 'block' | 'gp' | 'village'; code: string; name: string }

const metricConfig: Record<Metric, { label: string; short: string }> = {
  highRiskPregnancies: { label: 'High-risk pregnancies', short: 'High risk' },
  samChildren: { label: 'SAM children', short: 'SAM' },
  unsafeWaterSources: { label: 'Unsafe water sources', short: 'Unsafe' },
  openComplaints: { label: 'Open complaints', short: 'Complaints' },
}

export default function Dashboard() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [metric, setMetric] = useState<Metric>('highRiskPregnancies')
  const [path, setPath] = useState<PathItem[]>([])
  const [cursors, setCursors] = useState<string[]>([])
  const currentScope = path.at(-1)
  const root = useDashboard()
  const current = useDashboard(currentScope ? { level: currentScope.level, code: currentScope.code, cursor: cursors.at(-1), limit: 50 } : { cursor: cursors.at(-1), limit: 50 })
  const data = current.data ?? root.data
  const mapValues = Object.fromEntries((root.data?.children ?? []).map((child) => [child.code, child.metrics[metric]]))
  const canSeeHouseholds = user?.role === 'asha' || user?.role === 'super_admin'

  const drill = (child: DashboardChild) => {
    setPath((currentPath) => [...currentPath, { level: child.level, code: child.code, name: child.nameEn }])
    setCursors([])
  }
  const reset = () => {
    setPath([])
    setCursors([])
  }

  return (
    <div className="page dashboard-page">
      <PageHeader eyebrow={`${roleLabels[user!.role].toUpperCase()} · LIVE DATABASE SCOPE`} title={data ? data.scope.name : 'Programme dashboard'} description="Counts come from scoped database records and scheduled location rollups. Drill through real LGD children; zero-activity locations remain zero." actions={<><Button variant="secondary" onClick={reset}><RotateCcw size={16} />Reset view</Button>{canSeeHouseholds ? <Button onClick={() => navigate('/households')}><Users size={16} />Household register</Button> : null}</>} />
      <div className="data-notice"><ShieldCheck size={16} /><span>{data?.source === 'mixed_rollup_and_live' ? 'Scheduled location rollups with live-query fallback' : 'Live scoped database query'}{data ? ` · refreshed ${new Date(data.refreshedAt).toLocaleTimeString('en-IN')}` : ''}</span></div>

      {user?.role === 'doctor' ? <div className="kpi-strip"><Kpi label="Telemedicine cases" value={data?.metrics.telemedCases} note="Own facility" /><Kpi label="Open referrals" value={data?.metrics.openReferrals} note="Awaiting closure" /></div> : user?.role === 'teacher' ? <div className="kpi-strip"><Kpi label="Students" value={data?.metrics.students} note="Own school" /></div> : <div className="kpi-strip" aria-label="Scoped summary">
        <Kpi label="Households" value={data?.metrics.households} note={data?.scope.name ?? 'Current scope'} />
        <Kpi label="Members" value={data?.metrics.members} note="Linked people" />
        <button className={metric === 'highRiskPregnancies' ? 'kpi-item active' : 'kpi-item'} onClick={() => setMetric('highRiskPregnancies')}><span>High-risk pregnancies</span><strong>{format(data?.metrics.highRiskPregnancies)}</strong><small>Active records</small></button>
        <button className={metric === 'samChildren' ? 'kpi-item active' : 'kpi-item'} onClick={() => setMetric('samChildren')}><span>SAM children</span><strong>{format(data?.metrics.samChildren)}</strong><small>Distinct screened children</small></button>
        <button className={metric === 'unsafeWaterSources' ? 'kpi-item active' : 'kpi-item'} onClick={() => setMetric('unsafeWaterSources')}><span>Unsafe water sources</span><strong>{format(data?.metrics.unsafeWaterSources)}</strong><small>Current source status</small></button>
        <button className={metric === 'openComplaints' ? 'kpi-item active' : 'kpi-item'} onClick={() => setMetric('openComplaints')}><span>Open complaints</span><strong>{format(data?.metrics.openComplaints)}</strong><small>Not resolved</small></button>
      </div>}

      <div className="command-grid">
        {user?.role === 'super_admin' ? <Panel className="map-panel" flush><PanelHeader title="District risk map" description="Every district uses database-backed counts for the selected KPI; select a district to drill down." action={<select className="compact-select" value={metric} onChange={(event) => setMetric(event.target.value as Metric)} aria-label="Map KPI">{Object.entries(metricConfig).map(([key, config]) => <option key={key} value={key}>{config.label}</option>)}</select>} /><div className="map-wrap"><OdishaMap values={mapValues} selectedCode={path[0]?.code ?? ''} onSelect={(code) => { const district = root.data?.children.find((child) => child.code === code); if (district) { setPath([{ level: 'district', code: district.code, name: district.nameEn }]); setCursors([]) } }} label={metricConfig[metric].label} /></div><div className="map-caption"><MapPin size={15} /><span>Districts with no seeded activity have a real zero value.</span></div></Panel> : null}
        <div className="command-rail">
          <Panel flush><PanelHeader title="Current operational scope" description={roleLabels[user!.role]} /><div className="district-spotlight"><div className="district-title"><div><h2>{data?.scope.name ?? 'Loading scope'}</h2><p>{data ? `${data.scope.level.toUpperCase()} · ${data.scope.code}` : 'Loading live data'}</p></div><strong>{format(data?.metrics[metric])}<small>{metricConfig[metric].short}</small></strong></div><div className="district-mini-grid"><div><span>Households</span><strong>{format(data?.metrics.households)}</strong></div><div><span>Members</span><strong>{format(data?.metrics.members)}</strong></div><div><span>Unsafe sources</span><strong>{format(data?.metrics.unsafeWaterSources)}</strong></div><div><span>Open complaints</span><strong>{format(data?.metrics.openComplaints)}</strong></div></div></div></Panel>
        </div>
      </div>

      {user?.role !== 'doctor' && user?.role !== 'teacher' ? <DashboardAnalytics data={data} metric={metric} metricLabel={metricConfig[metric].label} /> : null}

      <Panel className="drilldown-panel" flush>
        <div className="drilldown-header"><div><div className="breadcrumbs" aria-label="Location breadcrumbs"><button onClick={reset}>{root.data?.scope.name ?? 'Assigned scope'}</button>{path.map((item, index) => <span key={`${item.level}-${item.code}`}><ChevronRight size={13} /><button onClick={() => { setPath(path.slice(0, index + 1)); setCursors([]) }}>{item.name}</button></span>)}</div><h2>{data?.children.length ? 'Select the next LGD location' : 'No child locations at this level'}</h2></div><span className="demo-tag">REAL LGD HIERARCHY</span></div>
        {current.isLoading || root.isLoading ? <div className="page-loader" aria-label="Loading dashboard"><span /><span /><span /></div> : null}
        {current.error ? <EmptyState title="Dashboard could not be loaded" description={errorMessage(current.error)} actionLabel="Retry" onAction={() => current.refetch()} /> : null}
        {!current.isLoading && !current.error && data?.children.length ? <div className="location-list">{data.children.map((child) => <button key={`${child.level}-${child.code}`} onClick={() => drill(child)}><span className="location-icon"><MapPin size={18} /></span><span><strong>{child.nameOr ?? child.nameEn}</strong><small>{child.level.toUpperCase()} · LGD {child.code}</small></span><span><strong>{format(child.metrics[metric])}</strong><small>{metricConfig[metric].short}</small></span><span>{child.metrics.households} households</span>{child.level !== 'village' ? <ChevronRight size={18} /> : <span />}</button>)}</div> : null}
        {!current.isLoading && !current.error && data && !data.children.length ? <EmptyState title="No child locations" description={data.scope.level === 'village' ? 'This is a village-level aggregate. Household detail remains separately authorized.' : 'There are no child LGD locations in this scope.'} /> : null}
        <div className="pagination"><span>{data?.children.length ?? 0} locations on this page</span><div><Button variant="secondary" size="sm" disabled={!cursors.length} onClick={() => setCursors((value) => value.slice(0, -1))}><ChevronLeft size={15} />Previous</Button><span>Page {cursors.length + 1}</span><Button variant="secondary" size="sm" disabled={!data?.nextCursor} onClick={() => { if (data?.nextCursor) setCursors((value) => [...value, data.nextCursor!]) }}>Next<ChevronRight size={15} /></Button></div></div>
      </Panel>
    </div>
  )
}

function format(value?: number): string {
  return value === undefined ? '—' : value.toLocaleString('en-IN')
}

function Kpi({ label, value, note }: { label: string; value?: number; note: string }) {
  return <div className="kpi-item"><span>{label}</span><strong>{format(value)}</strong><small>{note}</small></div>
}
