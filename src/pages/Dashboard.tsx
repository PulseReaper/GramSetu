import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronRight, MapPin, RotateCcw, ShieldCheck, Users, Waves } from 'lucide-react'
import { OdishaMap } from '../components/OdishaMap'
import { Button, PageHeader, Panel, PanelHeader, RiskBadge, SegmentedControl, StatusBadge } from '../components/ui'
import { DEMO_DATA_NOTE, districts } from '../data/districts'
import { useApp } from '../store/AppContext'

type Metric = 'highRiskPregnancies' | 'samChildren' | 'unsafeWater' | 'openComplaints' | 'disasterReadiness'
type PathItem = { label: string; level: 'district' | 'block' | 'gp' | 'village' }

const metricConfig: Record<Metric, { label: string; short: string; higherIsBetter: boolean }> = {
  highRiskPregnancies: { label: 'High-risk pregnancies', short: 'Pregnancies', higherIsBetter: false },
  samChildren: { label: 'SAM children', short: 'SAM children', higherIsBetter: false },
  unsafeWater: { label: 'Unsafe water sources', short: 'Unsafe water', higherIsBetter: false },
  openComplaints: { label: 'Open complaints', short: 'Complaints', higherIsBetter: false },
  disasterReadiness: { label: 'Disaster readiness', short: 'Readiness', higherIsBetter: true },
}

const khordhaBlocks = ['Jatni', 'Balipatna', 'Begunia']

export default function Dashboard() {
  const { data, account } = useApp()
  const navigate = useNavigate()
  const [metric, setMetric] = useState<Metric>('highRiskPregnancies')
  const [selectedCode, setSelectedCode] = useState('362')
  const [path, setPath] = useState<PathItem[]>([])
  const [period, setPeriod] = useState<'30' | '90'>('30')
  const selectedDistrict = districts.find((item) => item.code === selectedCode) ?? districts[14]
  const values = useMemo(() => Object.fromEntries(districts.map((item) => [item.code, item[metric]])), [metric])
  const totals = useMemo(() => ({
    households: districts.reduce((sum, item) => sum + item.households, 0),
    highRiskPregnancies: districts.reduce((sum, item) => sum + item.highRiskPregnancies, 0),
    samChildren: districts.reduce((sum, item) => sum + item.samChildren, 0),
    unsafeWater: districts.reduce((sum, item) => sum + item.unsafeWater, 0),
    openComplaints: districts.reduce((sum, item) => sum + item.openComplaints, 0),
  }), [])
  const unreadAlerts = data.alerts.filter((item) => !item.read).slice(0, 5)

  const rows = useMemo(() => {
    if (!path.length) return []
    if (path.length === 1) {
      const blocks = selectedDistrict.code === '362' ? khordhaBlocks : [`${selectedDistrict.name} Sadar`, `${selectedDistrict.name} Rural`]
      return blocks.map((name, index) => ({ name, type: 'Block', code: selectedDistrict.code === '362' ? `DEMO-B-${index + 1}` : `DEMO-${selectedDistrict.code}-B${index + 1}`, primary: Math.round(selectedDistrict[metric] / blocks.length), secondary: `${Math.max(2, Math.round(selectedDistrict.households / blocks.length / 100))} villages` }))
    }
    if (path.length === 2) {
      const block = path[1].label
      return [{ name: selectedDistrict.code === '362' ? block : `${block} GP`, type: 'Gram Panchayat', code: `DEMO-GP-${block.toUpperCase().replaceAll(' ', '-')}`, primary: Math.max(1, Math.round(selectedDistrict[metric] / 3)), secondary: '1 detailed demo village' }]
    }
    if (path.length === 3) {
      const block = path[1].label
      const village = selectedDistrict.code === '362' ? (block === 'Jatni' ? 'Chhanaghar' : block) : `${block} village`
      return [{ name: village, type: 'Village', code: `DEMO-V-${village.toUpperCase().replaceAll(' ', '-')}`, primary: data.households.filter((item) => item.location.village === village).length || Math.max(1, Math.round(selectedDistrict[metric] / 4)), secondary: 'Open household register' }]
    }
    return []
  }, [path, selectedDistrict, metric, data.households])

  const visibleHouseholds = useMemo(() => {
    if (path.length < 4) return []
    const village = path[3].label
    return data.households.filter((item) => item.location.village === village || (selectedDistrict.code === '362' && item.location.block === path[1]?.label)).slice(0, 12)
  }, [path, data.households, selectedDistrict.code])

  const selectDistrict = (code: string) => {
    setSelectedCode(code)
    const district = districts.find((item) => item.code === code)
    if (district) setPath([{ label: district.name, level: 'district' }])
  }

  const drillRow = (name: string) => {
    if (path.length === 1) setPath([...path, { label: name, level: 'block' }])
    else if (path.length === 2) setPath([...path, { label: name, level: 'gp' }])
    else if (path.length === 3) setPath([...path, { label: name, level: 'village' }])
  }

  return (
    <div className="page dashboard-page">
      <PageHeader
        eyebrow="ODISHA STATE COMMAND · DEMO ROLLUP"
        title={`Good morning, ${account?.name.split(' ')[0] ?? 'Programme team'}`}
        description="One operational view from state to household. Select a district on the map, then drill through block, GP and village."
        actions={<><Button variant="secondary" onClick={() => { setPath([]); setSelectedCode('362') }}><RotateCcw size={16} />Reset view</Button><Button onClick={() => navigate('/households')}><Users size={16} />Household register</Button></>}
      />
      <div className="data-notice"><ShieldCheck size={16} /><span>{DEMO_DATA_NOTE} District codes are seeded from LGD-derived data; subdistrict codes are explicitly synthetic.</span></div>

      <div className="kpi-strip" aria-label="State summary">
        {([
          ['Households in state rollup', totals.households, '30 districts', 'households'],
          ['High-risk pregnancies', totals.highRiskPregnancies, '+3.2% reporting coverage', 'highRiskPregnancies'],
          ['SAM children', totals.samChildren, 'Referral-linked', 'samChildren'],
          ['Unsafe water sources', totals.unsafeWater, 'Household alerts active', 'unsafeWater'],
          ['Open complaints', totals.openComplaints, 'Panchayat SLA queue', 'openComplaints'],
        ] as const).map(([label, value, note, key]) => (
          <button key={key} className={cxKpi(metric === key)} onClick={() => key !== 'households' && setMetric(key)} disabled={key === 'households'}>
            <span>{label}</span><strong>{value.toLocaleString('en-IN')}</strong><small>{note}</small>
          </button>
        ))}
      </div>

      <div className="command-grid">
        <Panel className="map-panel" flush>
          <PanelHeader
            title="District risk map"
            description="Choropleth uses the selected KPI; every district is keyboard selectable."
            action={<select className="compact-select" value={metric} onChange={(event) => setMetric(event.target.value as Metric)} aria-label="Map KPI">{Object.entries(metricConfig).map(([key, config]) => <option key={key} value={key}>{config.label}</option>)}</select>}
          />
          <div className="map-wrap">
            <OdishaMap values={values} selectedCode={selectedCode} onSelect={selectDistrict} label={metricConfig[metric].label} />
          </div>
          <div className="map-caption"><MapPin size={15} /><span>Click a district to drill down. Coastal and tribal outreach flags remain visible in the comparison table.</span><span>Updated 11:45 IST</span></div>
        </Panel>

        <div className="command-rail">
          <Panel flush>
            <PanelHeader title="Selected district" action={<RiskBadge value={selectedDistrict.coastal ? 'Cyclone exposed' : selectedDistrict.tribal ? 'Language outreach' : 'Standard rollout'} />} />
            <div className="district-spotlight">
              <div className="district-title"><div><h2>{selectedDistrict.name}</h2><p>LGD {selectedDistrict.code} · State 21</p></div><strong>{selectedDistrict[metric].toLocaleString('en-IN')}<small>{metricConfig[metric].short}</small></strong></div>
              <div className="district-mini-grid"><div><span>Households</span><strong>{selectedDistrict.households.toLocaleString('en-IN')}</strong></div><div><span>Readiness</span><strong>{selectedDistrict.disasterReadiness}%</strong></div><div><span>30-day trend</span><strong className={selectedDistrict.trend30 > 0 ? 'text-urgent' : 'text-ok'}>{selectedDistrict.trend30 > 0 ? '+' : ''}{selectedDistrict.trend30}%</strong></div><div><span>90-day trend</span><strong>{selectedDistrict.trend90 > 0 ? '+' : ''}{selectedDistrict.trend90}%</strong></div></div>
              <Button variant="secondary" onClick={() => setPath([{ label: selectedDistrict.name, level: 'district' }])}>Drill into {selectedDistrict.name}<ArrowRight size={16} /></Button>
            </div>
          </Panel>
          <Panel flush>
            <PanelHeader title="Needs attention" description="Cross-module alerts" action={<span className="count-label">{data.alerts.filter((item) => !item.read).length} unread</span>} />
            <div className="rail-alert-list">
              {unreadAlerts.map((alert) => <Link key={alert.id} to={alert.householdId ? `/households/${alert.householdId}` : `/modules/${alert.module}`}><StatusBadge severity={alert.severity}>{alert.module}</StatusBadge><strong>{alert.title}</strong><span>{new Date(alert.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></Link>)}
            </div>
          </Panel>
        </div>
      </div>

      <Panel className="drilldown-panel" flush>
        <div className="drilldown-header">
          <div>
            <div className="breadcrumbs" aria-label="Location breadcrumbs">
              <button onClick={() => setPath([])}>Odisha</button>
              {path.map((item, index) => <span key={`${item.label}-${index}`}><ChevronRight size={13} /><button onClick={() => setPath(path.slice(0, index + 1))}>{item.label}</button></span>)}
            </div>
            <h2>{path.length === 0 ? 'District comparison & rankings' : path.length === 4 ? `${path[3].label} household register` : `Select a ${path.length === 1 ? 'block' : path.length === 2 ? 'Gram Panchayat' : 'village'}`}</h2>
          </div>
          {path.length === 0 ? <SegmentedControl value={period} onChange={setPeriod} label="Trend period" options={[{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} /> : <span className="demo-tag">DETAILED HIERARCHY DEMO</span>}
        </div>
        {path.length === 0 ? (
          <div className="table-scroll"><table className="data-table district-table"><thead><tr><th>Rank / District</th><th>Households</th><th>High-risk pregnancy</th><th>SAM</th><th>Unsafe water</th><th>Complaints</th><th>Readiness</th><th>{period}-day trend</th><th><span className="sr-only">Open</span></th></tr></thead><tbody>
            {[...districts].sort((a, b) => b[metric] - a[metric]).map((district, index) => {
              const trend = period === '30' ? district.trend30 : district.trend90
              const improves = metricConfig[metric].higherIsBetter ? trend > 0 : trend < 0
              return <tr key={district.code} className={district.code === selectedCode ? 'selected-row' : ''}><td><button className="district-link" onClick={() => selectDistrict(district.code)}><span className="rank">{String(index + 1).padStart(2, '0')}</span><span><strong>{district.name}</strong><small>LGD {district.code}{district.coastal ? ' · Coastal' : district.tribal ? ' · Tribal outreach' : ''}</small></span></button></td><td>{district.households.toLocaleString('en-IN')}</td><td>{district.highRiskPregnancies}</td><td>{district.samChildren}</td><td>{district.unsafeWater ? <span className="attention-number">{district.unsafeWater}</span> : 0}</td><td>{district.openComplaints}</td><td><div className="readiness-cell"><span>{district.disasterReadiness}%</span><i><b style={{ width: `${district.disasterReadiness}%` }} /></i></div></td><td><span className={improves ? 'trend-good' : 'trend-bad'}>{trend > 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{Math.abs(trend)}%</span></td><td><button className="icon-button" onClick={() => selectDistrict(district.code)} aria-label={`Open ${district.name}`}><ChevronRight size={17} /></button></td></tr>
            })}
          </tbody></table></div>
        ) : path.length < 4 ? (
          <div className="location-list">{rows.map((row) => <button key={row.name} onClick={() => drillRow(row.name)}><span className="location-icon"><MapPin size={18} /></span><span><strong>{row.name}</strong><small>{row.type} · {row.code}</small></span><span><strong>{row.primary.toLocaleString('en-IN')}</strong><small>{metricConfig[metric].short}</small></span><span>{row.secondary}</span><ChevronRight size={18} /></button>)}</div>
        ) : (
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Household</th><th>Members</th><th>Vulnerability</th><th>Water source</th><th>Language</th><th><span className="sr-only">Open</span></th></tr></thead><tbody>{visibleHouseholds.map((household) => <tr key={household.id}><td><Link to={`/households/${household.id}`}><strong>{household.headName}</strong><small>{household.code}</small></Link></td><td>{household.members.length}</td><td>{household.members.flatMap((member) => member.vulnerabilities).slice(0, 2).map((item) => <RiskBadge key={item} value={item} />)}</td><td>{household.waterSourceIds.length} linked</td><td>{household.language}</td><td><Link className="icon-button" to={`/households/${household.id}`} aria-label={`Open ${household.headName}`}><ChevronRight size={17} /></Link></td></tr>)}</tbody></table>{!visibleHouseholds.length ? <div className="inline-empty">No detailed seed households for this illustrative village. Choose one of Khordha’s three detailed blocks.</div> : null}</div>
        )}
      </Panel>

      <div className="dashboard-bottom-grid">
        <Panel flush><PanelHeader title="Live event chains" description="The same events appear on household timelines" /><div className="compact-event-list">{data.events.slice(0, 5).map((event) => <Link key={event.id} to={event.householdId ? `/households/${event.householdId}` : `/modules/${event.module}`}><span className={`event-marker ${event.severity}`} /><div><strong>{event.title}</strong><p>{event.detail}</p><small>{event.type} · {new Date(event.occurredAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</small></div></Link>)}</div></Panel>
        <Panel flush><PanelHeader title="Field operations" description="Offline and integration status" /><div className="ops-list"><div><Waves size={18} /><span><strong>{data.waterSources.filter((item) => item.status === 'unsafe').length} unsafe sources in detailed seed</strong><small>Household targeting is source-linked</small></span></div><div><Users size={18} /><span><strong>{data.households.length} detailed households</strong><small>3 villages · Khordha district</small></span></div><div><ShieldCheck size={18} /><span><strong>{data.outbox.filter((item) => item.status === 'delivered').length} events delivered exactly once</strong><small>Idempotency keys retained in demo outbox</small></span></div></div></Panel>
      </div>
    </div>
  )
}

function cxKpi(active: boolean): string {
  return active ? 'kpi-item active' : 'kpi-item'
}
