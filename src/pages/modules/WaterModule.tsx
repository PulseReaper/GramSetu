import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { BellRing, CheckCircle2, Droplets, FlaskConical, RadioTower, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { OdishaMap } from '../../components/OdishaMap'
import { Button, Field, Modal, PageHeader, Panel, PanelHeader, RiskBadge, StatusBadge } from '../../components/ui'
import { districts } from '../../data/districts'
import { assessWater } from '../../lib/health'
import { useApp } from '../../store/AppContext'
import type { WaterReadings, WaterSource } from '../../types'

const readingFields: Array<{ key: keyof WaterReadings; label: string; step: string; limit: string }> = [
  { key: 'ph', label: 'pH', step: '0.1', limit: '6.5–8.5' },
  { key: 'tds', label: 'TDS (mg/L)', step: '1', limit: '≤ 500 acceptable' },
  { key: 'fluoride', label: 'Fluoride (mg/L)', step: '0.01', limit: '≤ 1.0' },
  { key: 'arsenic', label: 'Arsenic (mg/L)', step: '0.001', limit: '≤ 0.01' },
  { key: 'iron', label: 'Iron (mg/L)', step: '0.01', limit: '≤ 1.0' },
  { key: 'ecoli', label: 'E. coli (CFU/100 mL)', step: '1', limit: '0 / not detectable' },
]

export function WaterModule() {
  const { data, recordWaterTest } = useApp()
  const [testing, setTesting] = useState<WaterSource | null>(null)
  const [selectedDistrictCode, setSelectedDistrictCode] = useState('362')
  const unsafeByDistrict = useMemo(() => Object.fromEntries(districts.map((item) => [item.code, item.unsafeWater])), [])
  const selectedDistrict = districts.find((item) => item.code === selectedDistrictCode) ?? districts[14]
  const waterEvents = data.events.filter((item) => item.type === 'WaterTestFailed' || item.type === 'WaterTestPassed').slice(0, 8)

  return <div className="page">
    <PageHeader eyebrow="MODULE 05 · DRINKING WATER" title="Source register & household alerts" description="Kit readings are checked against demo BIS IS 10500 screening limits. A failure targets only the households linked to that source." actions={<Button variant="secondary" onClick={() => { navigator.clipboard.writeText('POST /api/mock/water/iot-ingest'); toast.success('Mock IoT endpoint copied.') }}><RadioTower size={16} />IoT ingest API</Button>} />
    <div className="summary-cards four"><div><span>Registered sources</span><strong>{data.waterSources.length}</strong><small>Detailed Khordha seed</small></div><div><span>Unsafe now</span><strong>{data.waterSources.filter((item) => item.status === 'unsafe').length}</strong><small>Text + colour status</small></div><div><span>Linked households</span><strong>{new Set(data.waterSources.flatMap((item) => item.linkedHouseholdIds)).size}</strong><small>Targeted without manual lists</small></div><div><span>Water alerts sent</span><strong>{data.alerts.filter((item) => item.module === 'water').length}</strong><small>In-app and mock SMS</small></div></div>
    <div className="water-layout">
      <Panel flush><PanelHeader title="Village source register" description="Fluoride, iron, arsenic and microbial screening in one record" /><div className="source-register">{data.waterSources.map((source) => {
        const failures = assessWater(source.readings)
        return <article key={source.id} className={`source-record ${source.status}`}><div className="source-main"><div className="source-title"><Droplets size={20} /><div><h3>{source.name}</h3><p>{source.type} · {source.location.village} · {source.id}</p></div></div><RiskBadge value={source.status} /></div><div className="reading-grid">{readingFields.map((field) => <div key={field.key} className={failures.includes(field.key === 'ph' ? 'pH' : field.key === 'tds' ? 'TDS' : field.key === 'ecoli' ? 'E. coli' : field.label.split(' ')[0]) ? 'reading-failed' : ''}><span>{field.label}</span><strong>{source.readings[field.key]}</strong><small>{field.limit}</small></div>)}</div><div className="source-footer"><span>Tested {new Date(source.lastTested).toLocaleDateString('en-IN')}</span><span>{source.linkedHouseholdIds.length} linked households</span><Button size="sm" variant="secondary" onClick={() => setTesting(source)}><FlaskConical size={15} />Record test</Button></div>{source.status === 'unsafe' ? <div className="affected-households"><ShieldAlert size={16} /><span>Alerting:</span>{data.households.filter((item) => source.linkedHouseholdIds.includes(item.id)).slice(0, 5).map((household) => <Link key={household.id} to={`/households/${household.id}`}>{household.headName}</Link>)}{source.linkedHouseholdIds.length > 5 ? <b>+{source.linkedHouseholdIds.length - 5} more</b> : null}</div> : null}</article>
      })}</div></Panel>
      <div className="module-side-stack">
        <Panel flush><PanelHeader title="State unsafe-source map" description="Synthetic district rollup" /><div className="small-map"><OdishaMap values={unsafeByDistrict} selectedCode={selectedDistrictCode} onSelect={setSelectedDistrictCode} label="Unsafe water sources" /><p className="map-selection-summary"><strong>{selectedDistrict.name}</strong><span>{selectedDistrict.unsafeWater} unsafe sources · LGD {selectedDistrict.code}</span></p></div></Panel>
        <Panel flush><PanelHeader title="Mock IoT ingest" description="Gateway-ready contract; no live device connected" /><div className="api-block"><div><span className="method">POST</span><code>/api/mock/water/iot-ingest</code></div><pre>{`{\n  "sourceId": "${data.waterSources[0]?.id}",\n  "ph": 7.1,\n  "tds": 420,\n  "fluoride": 0.6,\n  "arsenic": 0.004,\n  "iron": 0.3,\n  "ecoli": 0\n}`}</pre><Button size="sm" variant="secondary" onClick={() => { const source = data.waterSources[0]; if (source) recordWaterTest(source.id, { ph: 7.1, tds: 420, fluoride: 0.6, arsenic: 0.004, iron: 0.3, ecoli: 0 }); toast.success('Validated mock IoT packet processed.') }}><CheckCircle2 size={15} />Simulate safe packet</Button></div></Panel>
      </div>
    </div>
    <Panel flush><PanelHeader title="Household alert chain" description="Every row links back to the shared household timeline" /><div className="compact-event-list two-column-list">{waterEvents.map((event) => <Link key={event.id} to={event.householdId ? `/households/${event.householdId}` : '/modules/water'}><span className={`event-marker ${event.severity}`} /><div><strong>{event.title}</strong><p>{event.detail}</p><small>{new Date(event.occurredAt).toLocaleString('en-IN')} · {event.idempotencyKey.slice(0, 20)}…</small></div></Link>)}</div></Panel>
    {testing ? <WaterTestModal source={testing} onClose={() => setTesting(null)} onSave={(readings) => { recordWaterTest(testing.id, readings); const failures = assessWater(readings); toast[failures.length ? 'error' : 'success'](failures.length ? `${failures.join(', ')} failed. ${testing.linkedHouseholdIds.length} linked households alerted.` : 'All screening checks passed. Source marked safe.'); setTesting(null) }} /> : null}
  </div>
}

function WaterTestModal({ source, onClose, onSave }: { source: WaterSource; onClose: () => void; onSave: (readings: WaterReadings) => void }) {
  const [readings, setReadings] = useState<WaterReadings>({ ...source.readings })
  const [saving, setSaving] = useState(false)
  const failures = assessWater(readings)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    await new Promise((resolve) => window.setTimeout(resolve, 400))
    onSave(readings)
  }
  return <Modal title={`Test · ${source.name}`} description={`${source.linkedHouseholdIds.length} households will be notified automatically if a screening limit fails.`} onClose={onClose} wide><form onSubmit={submit}><div className="form-grid three">{readingFields.map((field) => <Field key={field.key} label={field.label} hint={field.limit}><input type="number" min="0" step={field.step} value={readings[field.key]} onChange={(event) => setReadings((current) => ({ ...current, [field.key]: Number(event.target.value) }))} required /></Field>)}</div><div className={failures.length ? 'water-test-preview failed' : 'water-test-preview passed'}>{failures.length ? <BellRing size={22} /> : <CheckCircle2 size={22} />}<div><strong>{failures.length ? `${failures.length} screening failure${failures.length > 1 ? 's' : ''}: ${failures.join(', ')}` : 'All checks within demo limits'}</strong><p>{failures.length ? `Saving publishes WaterTestFailed for each of ${source.linkedHouseholdIds.length} linked households, with mock SMS and timeline entries.` : 'The source will be marked safe. Field verification and laboratory confirmation remain necessary.'}</p></div><StatusBadge severity={failures.length ? 'urgent' : 'ok'}>{failures.length ? 'Alert households' : 'Safe'}</StatusBadge></div><div className="form-note">BIS IS 10500 values here are configured for demonstration. pH and TDS field readings are not a complete safety assessment; never clear a source for consumption on this demo alone.</div><div className="form-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={saving} variant={failures.length ? 'danger' : 'primary'}>Save test & run subscribers</Button></div></form></Modal>
}
