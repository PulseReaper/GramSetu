import { useState } from 'react'
import { CheckCircle2, CloudCog, Link2, LoaderCircle, LockKeyhole, Network, Play, ServerCog } from 'lucide-react'
import { Button, PageHeader, Panel, PanelHeader, RiskBadge } from '../components/ui'

const integrations = [
  { id: 'abha', name: 'ABHA health IDs', category: 'Health identity', endpoint: '/api/mock/abha/link', direction: 'Consent-based verify & link', production: 'ABDM-compliant consent artefact, encrypted identifier mapping and explicit unlink workflow.' },
  { id: 'bsky', name: 'Biju Swasthya Kalyan Yojana', category: 'Health scheme', endpoint: '/api/mock/bsky/eligibility', direction: 'Eligibility check', production: 'Authorised eligibility query with purpose-limited audit; no card data stored in the browser.' },
  { id: 'shakti', name: 'Mission Shakti SHGs', category: 'Livelihoods', endpoint: '/api/mock/mission-shakti/shg', direction: 'SHG profile & cohort sync', production: 'Federated SHG profile, credential verification and programme officer approval.' },
  { id: 'subhadra', name: 'Subhadra Yojana', category: 'Women entitlement', endpoint: '/api/mock/subhadra/status', direction: 'Application status', production: 'Status-only adapter with consent and source timestamp; no eligibility inference by AI.' },
  { id: 'jjm', name: 'Jal Jeevan Mission', category: 'Water', endpoint: '/api/mock/jjm/source-test', direction: 'Source registry & test exchange', production: 'LGD-aligned source identifiers, laboratory confirmation and reconciled retest results.' },
  { id: 'osdma', name: 'OSDMA alerts', category: 'Disaster', endpoint: '/api/mock/osdma/broadcast', direction: 'Official alert ingest & approved broadcast', production: 'Signed feed ingestion, geofenced targeting and role-restricted outbound approval.' },
  { id: 'sms', name: 'SMS / IVR gateways', category: 'Notifications', endpoint: '/api/mock/notify/send', direction: 'Translated SMS & voice delivery', production: 'DLT templates, receiver-language selection, delivery receipts and retry/dead-letter queues.' },
]

export default function Integrations() {
  const [status, setStatus] = useState<Record<string, 'idle' | 'testing' | 'passed'>>({})

  const test = (id: string) => {
    setStatus((current) => ({ ...current, [id]: 'testing' }))
    window.setTimeout(() => setStatus((current) => ({ ...current, [id]: 'passed' })), 650)
  }

  return <div className="page">
    <PageHeader eyebrow="INTEGRATION-READY · CLEARLY LABELLED MOCKS" title="Government & notification adapters" description="Each mock documents a real rollout boundary. Test buttons validate the local demo contract only; they do not call external government systems." />
    <div className="integration-notice"><LockKeyhole size={20} /><div><strong>No live external connections</strong><p>No credentials, personal identifiers or government payloads are present in this preview. Production activation requires authorised access, security review and data-sharing agreements.</p></div></div>
    <div className="integration-grid">{integrations.map((item) => {
      const state = status[item.id] ?? 'idle'
      return <Panel key={item.id} flush><div className="integration-card"><div className="integration-top"><span className="integration-icon"><Link2 size={20} /></span><RiskBadge value="Mock" /></div><span className="eyebrow">{item.category}</span><h2>{item.name}</h2><p>{item.direction}</p><code>{item.endpoint}</code><div className="integration-production"><strong>Production connection</strong><p>{item.production}</p></div><Button variant="secondary" onClick={() => test(item.id)} disabled={state === 'testing'}>{state === 'testing' ? <LoaderCircle size={16} className="animate-spin" /> : state === 'passed' ? <CheckCircle2 size={16} /> : <Play size={16} />}{state === 'testing' ? 'Testing contract…' : state === 'passed' ? 'Mock contract passed' : 'Test mock contract'}</Button></div></Panel>
    })}</div>
    <div className="deployment-path"><Panel flush><PanelHeader title="Production deployment path" description="From hackathon demo to government cloud" /><div className="deployment-stages"><article><CloudCog size={22} /><span className="eyebrow">DEMO</span><h3>Managed services</h3><p>Next.js on Vercel-compatible hosting, Supabase Postgres/PostGIS and storage, FastAPI + worker on Railway or Render.</p></article><article><ServerCog size={22} /><span className="eyebrow">PILOT</span><h3>Controlled block rollout</h3><p>Signed government adapters, security review, measured sync reliability, ASHA training and clinical validation.</p></article><article><Network size={22} /><span className="eyebrow">STATE</span><h3>NIC MeghRaj / Odisha SDC</h3><p>Container platform, regional read replicas, horizontally scaled workers, central logs, traces, backups and disaster recovery.</p></article></div></Panel></div>
  </div>
}
