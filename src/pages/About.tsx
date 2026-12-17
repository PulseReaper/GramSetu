import { Link } from 'react-router'
import { ArrowRight, CheckCircle2, DatabaseZap, Languages, Network, ShieldCheck, Smartphone, Workflow } from 'lucide-react'
import { PageHeader, Panel, PanelHeader } from '../components/ui'
import { homeForUser, useSession } from '../modules/auth/session'

const architectureStages = [
  { title: 'PWA client', subtitle: 'Odia-first field experience', items: ['Role-based screens', 'Offline outbox and sync states', 'Service-worker app shell'] },
  { title: 'Modular monolith', subtitle: 'Production Next.js target', items: ['Ten domain modules', 'Role and location checks', 'Validated API contracts'] },
  { title: 'PostgreSQL + PostGIS', subtitle: 'Shared system of record', items: ['Household and member records', 'Transactional outbox', 'RLS by role and location'] },
  { title: 'Workers and adapters', subtitle: 'Independent scale-out', items: ['pg-boss retries and idempotency', 'SMS · IVR · push · in-app', 'FastAPI AI and signed storage'] },
]

const differentiators = [
  ['One connected household record', 'Ten service areas write to the same family and member records. Events create links automatically instead of ten parallel village registers.'],
  ['Offline first for field work', 'ASHA workflows use an installable PWA, an on-device outbox and explicit sync states. Medical conflicts require review in the production design.'],
  ['Store-and-forward telemedicine', 'Vitals, photos and voice notes form an asynchronous case packet; a doctor can reply without a live video call.'],
  ['A disaster list that builds itself', 'Pregnancy, disability, age and nutrition risks flow into the vulnerable-person register automatically.'],
  ['Water alerts with exact recipients', 'Source-to-household links turn one failed test into targeted in-app and SMS alerts with auditable event chains.'],
  ['Family maternal reminders', 'ANC reminders include a family contact as well as the pregnant woman, visible directly in her record.'],
  ['Privacy-first women’s safety', 'Silent SOS, anonymous incident reports and a neutral quick-exit screen are designed around discretion.'],
  ['Odisha-wide administrative drill-down', 'All 30 districts use LGD-derived codes, with state → district → block → GP → village → household navigation.'],
  ['Odia and tribal-language access', 'Odia is the default, with scheduled languages, Santali/Ol Chiki options, script-aware layout and voice fallbacks.'],
  ['Explainable AI boundaries', 'Every score displays reasons and is labelled screening support—not a diagnosis. External AI is separated from personal health data.'],
]

export default function About() {
  const { user } = useSession()
  return <div className="page about-page">
    <PageHeader eyebrow="KIIT 4TH HACKATHON 2027 · TRACK 1" title="One village platform. Not ten disconnected tools." description="GramSetu connects Healthy & Empowered Villages through a shared household record, typed events and offline-first field work—designed for Odisha and the Viksit Bharat 2047 context." actions={<Link className="button button-primary" to={homeForUser(user)}>Open my workspace<ArrowRight size={16} /></Link>} />
    <div className="about-proof-strip"><div><Network size={22} /><strong>10 modules</strong><span>one household record</span></div><div><Smartphone size={22} /><strong>Offline first</strong><span>local outbox + PWA</span></div><div><Languages size={22} /><strong>27 language options</strong><span>Odia default · voice</span></div><div><ShieldCheck size={22} /><strong>Explainable</strong><span>risk reasons always visible</span></div></div>
    <div className="about-layout">
      <Panel flush><PanelHeader title="Why GramSetu is different" description="A judge’s guide to the product decisions" /><div className="differentiator-list">{differentiators.map(([title, detail], index) => <article key={title}><span>{String(index + 1).padStart(2, '0')}</span><div><h3>{title}</h3><p>{detail}</p></div></article>)}</div></Panel>
      <div className="module-side-stack">
        <Panel flush><PanelHeader title="The technical heart" description="One event, multiple linked consequences" /><div className="event-explainer"><div><DatabaseZap size={20} /><span><strong>WaterTestFailed</strong><small>Source + readings saved with outbox event in one transaction</small></span></div><i>↓</i><div><Workflow size={20} /><span><strong>Subscriber resolves source links</strong><small>Finds exact households; idempotency key prevents repeats</small></span></div><i>↓</i><div><CheckCircle2 size={20} /><span><strong>Alerts + timelines update</strong><small>In-app, SMS demo, audit and district rollup</small></span></div></div><Link className="text-link padded-link" to="/modules/water">Try the water event chain<ArrowRight size={15} /></Link></Panel>
        <Panel flush><PanelHeader title="Honest demo boundary" /><div className="demo-boundary"><p>This delivered preview is a browser-local functional prototype. It does not claim live government integrations, production authentication, database RLS or clinical validation.</p><ul><li>District and household programme numbers are synthetic.</li><li>SMS, IVR, ABHA, BSKY and OSDMA adapters are mocks.</li><li>Nutrition uses transparent screening heuristics, not certified WHO z-scores.</li><li>The production architecture below is the rollout target.</li></ul></div></Panel>
      </div>
    </div>
    <Panel flush><PanelHeader title="Production architecture" description="Target rollout: modular monolith + transactional outbox + independently scalable AI service" /><div className="padded"><ol className="grid list-none gap-3 p-0 lg:grid-cols-4" aria-label="Production architecture flow">{architectureStages.map((stage, index) => <li key={stage.title} className="relative border-l-2 border-[#1F5F3F] bg-[#FAFAF7] px-4 py-3"><span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1F5F3F]">Stage {index + 1}</span><h3 className="mb-1">{stage.title}</h3><p className="mb-3 text-xs text-[#57534e]">{stage.subtitle}</p><ul className="m-0 list-none space-y-1.5 p-0 text-xs text-[#1A1A1A]">{stage.items.map((item) => <li key={item} className="border-l-0 bg-transparent px-0 py-0">{item}</li>)}</ul>{index < architectureStages.length - 1 ? <ArrowRight size={17} className="absolute -right-[15px] top-1/2 z-10 hidden bg-[#FAFAF7] text-[#1F5F3F] lg:block" aria-hidden="true" /> : null}</li>)}</ol><p className="mb-0 mt-4 text-xs text-[#57534e]">The current preview implements the client event model with browser-local storage. Server, database, RLS, worker, external AI and government adapters shown here are deployment targets, not live connections.</p></div></Panel>
    <div className="deployment-grid"><Panel flush><PanelHeader title="Rollout deployment" /><div className="plain-prose"><p><strong>Demo:</strong> Vercel/compatible frontend, Supabase Postgres and storage, Railway/Render worker and FastAPI.</p><p><strong>Production path:</strong> NIC MeghRaj or Odisha State Data Centre containers, regional read replicas, horizontally scaled event workers, central observability and signed storage URLs.</p></div></Panel><Panel flush><PanelHeader title="Privacy & accountability" /><div className="plain-prose"><p>DPDP Act 2023 design: consent capture, purpose limitation, export/deletion requests, encryption for health and SOS fields, scoped access and audit logs.</p><p>No personal health data should leave for an external AI provider without consent and anonymisation.</p></div></Panel></div>
  </div>
}
