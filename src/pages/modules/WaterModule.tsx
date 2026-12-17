import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { BellRing, CheckCircle2, Droplets, FlaskConical, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button, EmptyState, Field, Modal, PageHeader, Panel, PanelHeader, RiskBadge, StatusBadge } from '../../components/ui'
import { assessWater } from '../../lib/health'
import { errorMessage } from '../../lib/api'
import type { OfflineQueueResult } from '../../lib/offline-queue'
import { useCreateWaterTest, useWaterSources } from '../../modules/water/api'
import type { WaterSourceItem, WaterTestResult } from '../../modules/water/types'
import type { WaterReadings } from '../../types'

const readingFields: Array<{
  key: keyof WaterReadings
  label: string
  step: string
  limit: string
  failure: string
  max: number
}> = [
  { key: 'ph', label: 'pH', step: '0.01', limit: '6.5–8.5', failure: 'pH', max: 14 },
  { key: 'tds', label: 'TDS (mg/L)', step: '0.01', limit: '≤ 500 acceptable', failure: 'TDS', max: 100000 },
  { key: 'fluoride', label: 'Fluoride (mg/L)', step: '0.001', limit: '≤ 1.0', failure: 'Fluoride', max: 100 },
  { key: 'arsenic', label: 'Arsenic (mg/L)', step: '0.0001', limit: '≤ 0.01', failure: 'Arsenic', max: 10 },
  { key: 'iron', label: 'Iron (mg/L)', step: '0.001', limit: '≤ 1.0', failure: 'Iron', max: 100 },
  { key: 'ecoli', label: 'E. coli (CFU/100 mL)', step: '1', limit: '0 / not detectable', failure: 'E. coli', max: 1000000 },
]

const defaultReadings: WaterReadings = { ph: 7, tds: 0, fluoride: 0, arsenic: 0, iron: 0, ecoli: 0 }

function WaterHeader() {
  return <PageHeader eyebrow="MODULE 05 · DRINKING WATER" title="Source register & household alerts" description="Kit readings are checked against BIS IS 10500 field-screening limits. Each saved test and its household fan-out remain linked through the transactional outbox." />
}

export function WaterModule() {
  const water = useWaterSources()
  const [testing, setTesting] = useState<WaterSourceItem | null>(null)
  const [queuedWrite, setQueuedWrite] = useState<string | null>(null)

  if (water.isError) {
    return <div className="page"><WaterHeader /><Panel><EmptyState title="Water register unavailable" description={errorMessage(water.error)} actionLabel="Retry" onAction={() => void water.refetch()} /></Panel></div>
  }
  if (water.isLoading || !water.data) {
    return <div className="page"><WaterHeader /><Panel><EmptyState title="Loading water sources…" description="Reading the source register, latest tests and persisted household fan-out." /></Panel></div>
  }

  const data = water.data
  const onSaved = (result: WaterTestResult | OfflineQueueResult) => {
    if ('queued' in result) {
      setQueuedWrite(result.queueKey)
      toast.info('Network unavailable. The test is queued on this device and has not been saved to the server.')
      setTesting(null)
      return
    }
    const { test, idempotent } = result
    const fanout = test.outbox
      ? `${test.outbox.householdTimelineEntries}/${test.outbox.linkedHouseholdCount} household timeline entries persisted; outbox ${test.outbox.status}.`
      : 'No outbox event was found for this test.'
    const summary = test.passed ? 'All screening checks passed.' : `${test.failures.join(', ')} failed.`
    toast[test.passed ? 'success' : 'error'](`${idempotent ? 'Existing test returned.' : 'Test saved.'} ${summary} ${fanout}`)
    setTesting(null)
  }

  return <div className="page">
    <WaterHeader />
    <div className="summary-cards four">
      <div><span>Registered sources</span><strong>{data.summary.sources}</strong><small>Scoped to your assigned location</small></div>
      <div><span>Unsafe now</span><strong>{data.summary.unsafe}</strong><small>Latest persisted screening result</small></div>
      <div><span>Linked households</span><strong>{data.summary.linkedHouseholds}</strong><small>Computed from source links</small></div>
      <div><span>Recent household entries</span><strong>{data.summary.recentHouseholdTimelineEntries}</strong><small>Persisted for the latest eight tests</small></div>
    </div>
    {queuedWrite ? <div className="form-note" role="status"><strong>Offline water test queued on this device.</strong> Queue key {queuedWrite}. It was not server-saved when queued; its test and outbox event appear only after synchronization is acknowledged. Reconnect and use “Sync now” in the offline banner.</div> : null}
    <div className="water-layout">
      <Panel flush>
        <PanelHeader title="Village source register" description="Fluoride, iron, arsenic and microbial screening in one persistent record" />
        {data.items.length ? <div className="source-register">{data.items.map((source) => {
          const latest = source.latestTest
          return <article key={source.id} className={`source-record ${source.status}`}>
            <div className="source-main">
              <div className="source-title"><Droplets size={20} /><div><h3>{source.name}</h3><p>{source.type} · {source.location.village} · {source.code}</p></div></div>
              <RiskBadge value={source.status} />
            </div>
            <div className="reading-grid">{readingFields.map((field) => <div key={field.key} className={latest?.failures.includes(field.failure) ? 'reading-failed' : ''}>
              <span>{field.label}</span><strong>{latest ? latest.readings[field.key] : '—'}</strong><small>{field.limit}</small>
            </div>)}</div>
            <div className="source-footer">
              <span>{latest ? `Tested ${new Date(latest.testedAt).toLocaleDateString('en-IN')}` : 'No test recorded'}</span>
              <span>{source.linkedHouseholdCount} linked households</span>
              {source.canTest ? <Button size="sm" variant="secondary" onClick={() => setTesting(source)}><FlaskConical size={15} />Record test</Button> : <small>Read only</small>}
            </div>
            {source.status === 'unsafe' ? <div className="affected-households">
              <ShieldAlert size={16} /><span>Household fan-out:</span>
              <span>{latest?.outbox ? `${latest.outbox.householdTimelineEntries}/${source.linkedHouseholdCount} timeline entries · ${latest.outbox.status}` : 'Outbox event not available'}</span>
              {source.linkedHouseholds.slice(0, 5).map((household) => <Link key={household.id} to={`/households/${household.id}`}>{household.headName}</Link>)}
              {source.linkedHouseholds.length > 5 ? <b>+{source.linkedHouseholds.length - 5} more</b> : null}
            </div> : null}
          </article>
        })}</div> : <EmptyState title="No water sources in this scope" description="Sources appear here after they are registered in a location you can access." />}
      </Panel>
      <div className="module-side-stack">
        <Panel flush>
          <PanelHeader title="Screening & event chain" description="Server-enforced readings and transparent asynchronous processing" />
          <div className="api-block">
            <div><span className="method">OUTBOX</span><code>WaterTestFailed / WaterTestPassed</code></div>
            <pre>{`1. Validate all six readings\n2. Insert test + event + audit atomically\n3. Resolve linked households from the event\n4. Persist timeline entries and in-app alerts\n\nOutbox status and timeline counts below\nare read back from the database.`}</pre>
          </div>
        </Panel>
        <Panel flush>
          <PanelHeader title="BIS field-screening limits" description="A screening aid, not laboratory confirmation" />
          <div className="reading-grid">{readingFields.map((field) => <div key={field.key}><span>{field.label}</span><strong>{field.limit}</strong></div>)}</div>
          <p className="form-note">A passing result does not by itself clear a source for consumption. Field verification, laboratory confirmation and local public-health guidance remain necessary.</p>
        </Panel>
      </div>
    </div>
    <Panel flush>
      <PanelHeader title="Household alert chain" description="Recent real tests with persisted outbox status and household timeline fan-out" />
      {data.recentTests.length ? <div className="compact-event-list two-column-list">{data.recentTests.map((test) => <div key={test.id}>
        <span className={`event-marker ${test.passed ? 'ok' : 'urgent'}`} />
        <div>
          <strong>{test.outbox?.eventType ?? 'Water test'} · {test.waterSourceName}</strong>
          <p>{test.passed ? 'All configured screening checks passed.' : `Failed: ${test.failures.join(', ')}`} · {test.waterSourceCode}</p>
          <small>{new Date(test.testedAt).toLocaleString('en-IN')} · {test.idempotencyKey.slice(0, 20)}…</small>
          <small>{test.outbox ? `${test.outbox.householdTimelineEntries}/${test.outbox.linkedHouseholdCount} household timeline entries · outbox ${test.outbox.status}` : 'No persisted outbox event linked to this test'}</small>
        </div>
      </div>)}</div> : <EmptyState title="No water tests recorded" description="Record a test from an authorized source to create the first persisted event and household fan-out." />}
    </Panel>
    {testing ? <WaterTestModal source={testing} onClose={() => setTesting(null)} onSaved={onSaved} /> : null}
  </div>
}

function WaterTestModal({ source, onClose, onSaved }: {
  source: WaterSourceItem
  onClose: () => void
  onSaved: (result: WaterTestResult | OfflineQueueResult) => void
}) {
  const mutation = useCreateWaterTest()
  const [readings, setReadings] = useState<WaterReadings>({ ...(source.latestTest?.readings ?? defaultReadings) })
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const [saveError, setSaveError] = useState<string | null>(null)
  const complete = Object.values(readings).every((value) => Number.isFinite(value))
  const failures = complete ? assessWater(readings) : []

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!complete) return
    setSaveError(null)
    try {
      const result = await mutation.mutateAsync({ waterSourceId: source.id, readings, idempotencyKey })
      onSaved(result)
    } catch (error) {
      // Keep the same key so a retry after a network failure is idempotent.
      setSaveError(errorMessage(error))
    }
  }

  return <Modal title={`Test · ${source.name}`} description={`The committed outbox event resolves ${source.linkedHouseholdCount} currently linked households. Persisted fan-out is shown after save.`} onClose={onClose} wide>
    <form onSubmit={submit}>
      <div className="form-grid three">{readingFields.map((field) => <Field key={field.key} label={field.label} hint={field.limit}>
        <input
          type="number"
          min="0"
          max={field.max}
          step={field.step}
          value={Number.isFinite(readings[field.key]) ? readings[field.key] : ''}
          onChange={(event) => setReadings((current) => ({ ...current, [field.key]: event.target.valueAsNumber }))}
          required
        />
      </Field>)}</div>
      <div className={failures.length ? 'water-test-preview failed' : 'water-test-preview passed'}>
        {failures.length ? <BellRing size={22} /> : <CheckCircle2 size={22} />}
        <div>
          <strong>{!complete ? 'Enter all six readings' : failures.length ? `${failures.length} screening failure${failures.length > 1 ? 's' : ''}: ${failures.join(', ')}` : 'All checks within screening limits'}</strong>
          <p>{!complete ? 'A test cannot be queued or saved until every numeric reading is present.' : failures.length ? 'Saving commits WaterTestFailed. Linked-household fan-out is processed from the persisted event.' : 'Saving commits WaterTestPassed. The source remains subject to field and laboratory verification.'}</p>
        </div>
        <StatusBadge severity={!complete ? 'attention' : failures.length ? 'urgent' : 'ok'}>{!complete ? 'Incomplete' : failures.length ? 'Queue household alerts' : 'Screening passed'}</StatusBadge>
      </div>
      <div className="form-note">BIS IS 10500 values are applied as configured field-screening limits. pH and TDS readings are not a complete safety assessment; never clear a source for consumption on this screening alone.</div>
      {saveError ? <p className="field-error" role="alert">{saveError}. The same idempotency key will be reused if you retry.</p> : null}
      <div className="form-actions">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={mutation.isPending} disabled={!complete} variant={failures.length ? 'danger' : 'primary'}>Save test & queue event</Button>
      </div>
    </form>
  </Modal>
}
