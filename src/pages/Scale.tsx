import { useMemo, useState } from 'react'
import { Download, IndianRupee, MapPinned, TrendingUp, Users } from 'lucide-react'
import { Button, Field, PageHeader, Panel, PanelHeader } from '../components/ui'
import { districts } from '../data/districts'

export default function Scale() {
  const [districtCode, setDistrictCode] = useState('362')
  const district = districts.find((item) => item.code === districtCode) ?? districts[0]
  const [villages, setVillages] = useState(120)
  const [households, setHouseholds] = useState(24000)
  const [asha, setAsha] = useState(120)
  const estimates = useMemo(() => {
    const setup = villages * 85000
    const annual = villages * 24000 + households * 18
    const training = asha * 2200
    const totalYearOne = setup + annual + training
    return { setup, annual, training, totalYearOne, perVillage: Math.round(totalYearOne / Math.max(1, villages)), perHousehold: Math.round(totalYearOne / Math.max(1, households)), followups: Math.round(households * 0.082), alerts: Math.round(households * 0.036), travelHours: Math.round(households * 0.011) }
  }, [villages, households, asha])

  const applyDistrict = (code: string) => {
    setDistrictCode(code)
    const next = districts.find((item) => item.code === code)
    if (next) { setHouseholds(next.households); setVillages(Math.max(40, Math.round(next.households / 200))); setAsha(Math.max(30, Math.round(next.households / 200))) }
  }

  const exportEstimate = () => {
    const rows = [['GramSetu estimate', 'Value'], ['District', district.name], ['Villages', villages], ['Households', households], ['ASHA workers', asha], ['Year-one setup INR', estimates.setup], ['Annual operations INR', estimates.annual], ['Training INR', estimates.training], ['Total year one INR', estimates.totalYearOne], ['Note', 'Planning estimates only; synthetic demo inputs']]
    const url = URL.createObjectURL(new Blob([rows.map((row) => row.join(',')).join('\n')], { type: 'text/csv' }))
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `gramsetu-${district.name.toLowerCase()}-estimate.csv`; anchor.click(); URL.revokeObjectURL(url)
  }

  return <div className="page">
    <PageHeader eyebrow="SCALE & IMPACT · ESTIMATES ONLY" title="A rollout path built around evidence" description="Pilot one block, validate clinical and operational workflows, expand to one district, then scale statewide with shared infrastructure." actions={<Button variant="secondary" onClick={exportEstimate}><Download size={16} />Export estimate CSV</Button>} />
    <div className="rollout-line"><article><span>01</span><div><h3>Pilot · 1 block</h3><p>8–12 weeks</p></div><ul><li>50–100 ASHA workers</li><li>Offline reliability and consent validation</li><li>Clinical review of every screening rule</li></ul></article><article><span>02</span><div><h3>Prove · 1 district</h3><p>6 months</p></div><ul><li>District command dashboard</li><li>Authorised scheme and water adapters</li><li>Independent security and accessibility audit</li></ul></article><article><span>03</span><div><h3>Scale · Odisha</h3><p>Phased districts</p></div><ul><li>30 LGD-coded districts</li><li>Regional language review</li><li>Horizontally scaled event workers</li></ul></article></div>
    <div className="impact-layout">
      <Panel flush><PanelHeader title="District impact calculator" description="Edit assumptions; synthetic district defaults are not official counts" /><div className="calculator-form"><Field label="District"><select value={districtCode} onChange={(event) => applyDistrict(event.target.value)}>{districts.map((item) => <option key={item.code} value={item.code}>{item.name} · LGD {item.code}</option>)}</select></Field><div className="form-grid three"><Field label="Villages"><input type="number" min="1" max="10000" value={villages} onChange={(event) => setVillages(Number(event.target.value))} /></Field><Field label="Households"><input type="number" min="1" max="10000000" value={households} onChange={(event) => setHouseholds(Number(event.target.value))} /></Field><Field label="ASHA workers"><input type="number" min="1" max="100000" value={asha} onChange={(event) => setAsha(Number(event.target.value))} /></Field></div><div className="assumption-box"><strong>Editable planning assumptions in code</strong><span>₹85,000 setup per village · ₹24,000 annual operations per village · ₹18 per household annually · ₹2,200 training per ASHA worker</span></div></div></Panel>
      <Panel flush><PanelHeader title={`${district.name} · year-one estimate`} description="Not a budget sanction or cost quotation" /><div className="cost-total"><span>Estimated year-one cost</span><strong>₹{estimates.totalYearOne.toLocaleString('en-IN')}</strong><small>₹{estimates.perVillage.toLocaleString('en-IN')} per village · ₹{estimates.perHousehold.toLocaleString('en-IN')} per household</small></div><div className="cost-breakdown"><div><span>Setup</span><strong>₹{estimates.setup.toLocaleString('en-IN')}</strong></div><div><span>Annual operations</span><strong>₹{estimates.annual.toLocaleString('en-IN')}</strong></div><div><span>ASHA training</span><strong>₹{estimates.training.toLocaleString('en-IN')}</strong></div></div></Panel>
    </div>
    <div className="summary-cards four impact-cards"><div><Users size={20} /><span>Annual follow-ups coordinated</span><strong>{estimates.followups.toLocaleString('en-IN')}</strong><small>Projection at 8.2% of households</small></div><div><MapPinned size={20} /><span>Targeted alerts delivered</span><strong>{estimates.alerts.toLocaleString('en-IN')}</strong><small>Projection at 3.6% of households</small></div><div><TrendingUp size={20} /><span>Potential travel hours avoided</span><strong>{estimates.travelHours.toLocaleString('en-IN')}</strong><small>Projection at 1.1% of households</small></div><div><IndianRupee size={20} /><span>Cost per projected follow-up</span><strong>₹{Math.round(estimates.totalYearOne / Math.max(1, estimates.followups)).toLocaleString('en-IN')}</strong><small>Year-one estimate; not an impact claim</small></div></div>
    <div className="data-notice"><TrendingUp size={16} /><span>All impact and cost figures on this page are planning estimates from editable assumptions. They are not measured outcomes, official budgets or evidence of causality.</span></div>
  </div>
}
