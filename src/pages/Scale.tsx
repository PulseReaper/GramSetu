import { useMemo, useState } from 'react'
import { Download, IndianRupee } from 'lucide-react'
import { Button, Field, PageHeader, Panel, PanelHeader } from '../components/ui'

type AssumptionKey = 'villages' | 'households' | 'workers' | 'setupRate' | 'operationsRate' | 'householdRate' | 'trainingRate'

const exampleAssumptions: Record<AssumptionKey, number> = {
  villages: 10,
  households: 2000,
  workers: 10,
  setupRate: 85_000,
  operationsRate: 24_000,
  householdRate: 18,
  trainingRate: 2_200,
}

const measurementPlan = [
  { area: 'Offline reliability', indicator: 'Queued writes acknowledged after reconnection', source: 'Device queue and server acknowledgements', cadence: 'Baseline, then weekly during pilot' },
  { area: 'Maternal continuity', indicator: 'Due ANC contacts completed within the approved window', source: 'ANC reminders and dated follow-up records', cadence: 'Monthly review' },
  { area: 'Water follow-up', indicator: 'Unsafe screening results with a documented recheck', source: 'Water tests, source links and timeline events', cadence: 'Monthly review' },
  { area: 'Referral completion', indicator: 'Urgent referrals closed with a facility outcome', source: 'Referral and facility records', cadence: 'Monthly review' },
]

function csvCell(value: string | number): string {
  return `"${String(value).replaceAll('"', '""')}"`
}

function formatInr(value: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value)
}

export default function Scale() {
  const [planName, setPlanName] = useState('Block rollout')
  const [assumptions, setAssumptions] = useState(exampleAssumptions)

  const costs = useMemo(() => {
    const setup = assumptions.villages * assumptions.setupRate
    const operations = assumptions.villages * assumptions.operationsRate + assumptions.households * assumptions.householdRate
    const training = assumptions.workers * assumptions.trainingRate
    return { setup, operations, training, total: setup + operations + training }
  }, [assumptions])

  const updateAssumption = (key: AssumptionKey, value: number) => {
    setAssumptions((current) => ({ ...current, [key]: Number.isFinite(value) ? Math.max(0, value) : 0 }))
  }

  const exportEstimate = () => {
    const rows: Array<Array<string | number>> = [
      ['GramSetu planning worksheet', 'Value'],
      ['Plan', planName],
      ...Object.entries(assumptions).map(([key, value]) => [key, value]),
      ['Setup INR', costs.setup],
      ['Annual operations INR', costs.operations],
      ['Training INR', costs.training],
      ['Year-one planning total INR', costs.total],
      ['Boundary', 'Arithmetic from editable example assumptions; not an approved budget, quotation or measured outcome'],
    ]
    const blob = new Blob([rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${planName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'gramsetu-rollout'}-planning.csv`
    document.body.append(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return <div className="page programme-page scale-page">
    <PageHeader eyebrow="SCALE & MEASUREMENT" title="Plan carefully. Report only what is measured." description="Use the worksheet for scenario planning and the measurement framework for a future pilot. No health outcome, budget or coverage figure on this page is presented as an observed result." actions={<Button variant="secondary" onClick={exportEstimate}><Download size={16} />Export planning CSV</Button>} />

    <section className="rollout-section" aria-labelledby="rollout-title">
      <div className="section-heading"><span className="eyebrow">ROLLOUT GATES</span><h2 id="rollout-title">Expansion follows evidence, not a countdown.</h2></div>
      <div className="rollout-line">
        <article><span>Block pilot</span><h3>Make field use dependable</h3><p>Validate consent, offline acknowledgement, role scope and support workflows in daily use.</p></article>
        <article><span>District validation</span><h3>Review the whole service</h3><p>Complete clinical, accessibility and security review with operating evidence from the pilot.</p></article>
        <article><span>Phased expansion</span><h3>Repeat what can be operated</h3><p>Require reproducible training, migrations, backups, monitoring and service ownership before each new district.</p></article>
      </div>
    </section>

    <div className="impact-layout planning-layout">
      <Panel flush>
        <PanelHeader title="Year-one planning worksheet" description="Replace every example assumption with an approved local value before using the arithmetic" />
        <div className="calculator-form">
          <Field label="Plan name"><input value={planName} maxLength={80} onChange={(event) => setPlanName(event.target.value)} /></Field>
          <div className="form-grid three">
            <Field label="Villages"><input type="number" min="0" max="10000" value={assumptions.villages} onChange={(event) => updateAssumption('villages', event.target.valueAsNumber)} /></Field>
            <Field label="Households"><input type="number" min="0" max="10000000" value={assumptions.households} onChange={(event) => updateAssumption('households', event.target.valueAsNumber)} /></Field>
            <Field label="Field workers"><input type="number" min="0" max="100000" value={assumptions.workers} onChange={(event) => updateAssumption('workers', event.target.valueAsNumber)} /></Field>
          </div>
          <div className="assumption-heading"><strong>Editable unit costs</strong><span>Example values only · INR</span></div>
          <div className="form-grid two-costs">
            <Field label="Setup per village"><input type="number" min="0" max="100000000" value={assumptions.setupRate} onChange={(event) => updateAssumption('setupRate', event.target.valueAsNumber)} /></Field>
            <Field label="Annual operations per village"><input type="number" min="0" max="100000000" value={assumptions.operationsRate} onChange={(event) => updateAssumption('operationsRate', event.target.valueAsNumber)} /></Field>
            <Field label="Annual operations per household"><input type="number" min="0" max="1000000" value={assumptions.householdRate} onChange={(event) => updateAssumption('householdRate', event.target.valueAsNumber)} /></Field>
            <Field label="Training per worker"><input type="number" min="0" max="10000000" value={assumptions.trainingRate} onChange={(event) => updateAssumption('trainingRate', event.target.valueAsNumber)} /></Field>
          </div>
          <div className="assumption-box"><strong>No district defaults or synthetic population counts</strong><span>The total changes only through the assumptions you edit here.</span></div>
        </div>
      </Panel>

      <Panel flush className="cost-panel">
        <PanelHeader title={planName.trim() || 'Rollout scenario'} description="Year-one arithmetic · not a budget sanction" />
        <div className="cost-total"><span>Planning total</span><output>{formatInr(costs.total)}</output><small>Setup + annual operations + training</small></div>
        <div className="cost-breakdown"><div><span>Setup</span><strong>{formatInr(costs.setup)}</strong></div><div><span>Annual operations</span><strong>{formatInr(costs.operations)}</strong></div><div><span>Worker training</span><strong>{formatInr(costs.training)}</strong></div></div>
        <div className="cost-boundary"><IndianRupee size={17} /><p>Hardware, connectivity, clinical governance, support and security costs must be itemised before procurement.</p></div>
      </Panel>
    </div>

    <section className="measurement-section" aria-labelledby="measurement-title">
      <div className="section-heading"><span className="eyebrow">IMPACT MEASUREMENT PLAN</span><h2 id="measurement-title">Define the evidence before reporting the result.</h2><p>Each indicator needs a baseline, a measured value and a reviewable source. Those measured values are not available yet.</p></div>
      <div className="table-scroll measurement-table-wrap"><table className="data-table measurement-table"><thead><tr><th>Area</th><th>Indicator</th><th>Evidence source</th><th>Review</th></tr></thead><tbody>{measurementPlan.map((item) => <tr key={item.area}><td><strong>{item.area}</strong></td><td>{item.indicator}</td><td>{item.source}</td><td>{item.cadence}</td></tr>)}</tbody></table></div>
    </section>

    <div className="data-notice"><span>No outcomes are reported on this page. Cost figures are calculations from editable assumptions; impact figures will be shown only after authorised field measurement.</span></div>
  </div>
}
