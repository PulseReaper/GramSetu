import { Link } from 'react-router'
import { ArrowRight, CheckCircle2, DatabaseZap, Languages, Network, ShieldCheck, Smartphone, Workflow } from 'lucide-react'
import { PageHeader, Panel, PanelHeader } from '../components/ui'
import { homeForUser, useSession } from '../modules/auth/session'

const architectureStages = [
  { title: 'React PWA client', subtitle: 'Field experience', items: ['Role-based screens', 'IndexedDB write queue', 'Service-worker app shell'] },
  { title: 'Hono API', subtitle: 'Server-enforced application boundary', items: ['Validated REST requests', 'Secure server sessions', 'Central role and location checks'] },
  { title: 'MySQL + Drizzle', subtitle: 'Shared relational system of record', items: ['Household and member records', 'Transactional outbox', 'Audited scoped mutations'] },
  { title: 'Background jobs', subtitle: 'Durable asynchronous follow-up', items: ['Retries and idempotent handlers', 'In-app notifications', 'Dashboard rollups with live fallback'] },
]

const differentiators = [
  ['One connected household record', 'Ten service areas write to the same family and member records. Events create links automatically instead of ten parallel village registers.'],
  ['Offline first for field work', 'ASHA workflows use an installable PWA, an on-device outbox and explicit sync states. Medical conflicts require review in the production design.'],
  ['Store-and-forward telemedicine', 'Symptoms, callback preferences and recorded vitals form an asynchronous case packet; a facility doctor can reply without a live video call. Photo and audio upload is not yet enabled.'],
  ['A disaster list that builds itself', 'Pregnancy, disability, age and nutrition risks flow into the vulnerable-person register automatically.'],
  ['Water alerts with exact recipients', 'Source-to-household links turn one failed test into targeted in-app alerts and timeline entries with an auditable event chain.'],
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
    <div className="about-proof-strip"><div><Network size={22} /><strong>10 modules</strong><span>one household record</span></div><div><Smartphone size={22} /><strong>Offline first</strong><span>local outbox + PWA</span></div><div><Languages size={22} /><strong>27 language options</strong><span>Odia default · shared interface labels</span></div><div><ShieldCheck size={22} /><strong>Explainable</strong><span>risk reasons always visible</span></div></div>
    <div className="about-layout">
      <Panel flush><PanelHeader title="Why GramSetu is different" description="A judge’s guide to the product decisions" /><div className="differentiator-list">{differentiators.map(([title, detail], index) => <article key={title}><span>{String(index + 1).padStart(2, '0')}</span><div><h3>{title}</h3><p>{detail}</p></div></article>)}</div></Panel>
      <div className="module-side-stack">
        <Panel flush><PanelHeader title="The technical heart" description="One event, multiple linked consequences" /><div className="event-explainer"><div><DatabaseZap size={20} /><span><strong>WaterTestFailed</strong><small>Source + readings saved with outbox event in one transaction</small></span></div><i>↓</i><div><Workflow size={20} /><span><strong>Subscriber resolves source links</strong><small>Finds exact households; idempotency key prevents repeats</small></span></div><i>↓</i><div><CheckCircle2 size={20} /><span><strong>Alerts + timelines update</strong><small>In-app, SMS demo, audit and district rollup</small></span></div></div><Link className="text-link padded-link" to="/modules/water">Try the water event chain<ArrowRight size={15} /></Link></Panel>
        <Panel flush><PanelHeader title="Honest demo boundary" /><div className="demo-boundary"><p>The delivered application includes server-backed authentication, scoped MySQL persistence, an IndexedDB write queue and transactional event processing for completed workflows. It is not clinically validated or connected to external government systems.</p><ul><li>District and household programme numbers are synthetic.</li><li>ABHA, BSKY, OSDMA and other external programme adapters are not connected.</li><li>Some modules still require migration from local demo state to scoped server APIs.</li><li>External SMS and voice delivery is not claimed unless a configured provider confirms it.</li></ul></div></Panel>
      </div>
    </div>
    <Panel flush><PanelHeader title="Current application architecture" description="React PWA + Hono API + MySQL/Drizzle + durable background processing" /><div className="padded"><ol className="grid list-none gap-3 p-0 lg:grid-cols-4" aria-label="Production architecture flow">{architectureStages.map((stage, index) => <li key={stage.title} className="relative border-l-2 border-[var(--color-primary)] bg-[var(--color-surface-subtle)] px-4 py-3"><span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--color-primary)]">Stage {index + 1}</span><h3 className="mb-1">{stage.title}</h3><p className="mb-3 text-xs text-[var(--color-text-secondary)]">{stage.subtitle}</p><ul className="m-0 list-none space-y-1.5 p-0 text-xs text-[var(--color-text)]">{stage.items.map((item) => <li key={item} className="border-l-0 bg-transparent px-0 py-0">{item}</li>)}</ul>{index < architectureStages.length - 1 ? <ArrowRight size={17} className="absolute -right-[15px] top-1/2 z-10 hidden bg-[var(--color-surface-subtle)] text-[var(--color-primary)] lg:block" aria-hidden="true" /> : null}</li>)}</ol><p className="mb-0 mt-4 text-xs text-[var(--color-text-secondary)]">Server routes enforce authentication and scoped authorisation. Completed workflows commit domain records, audit entries and outbox events atomically; incomplete modules and external adapters remain explicitly excluded from production claims.</p></div></Panel>
    <div className="deployment-grid"><Panel flush><PanelHeader title="Rollout deployment" /><div className="plain-prose"><p><strong>Current stack:</strong> React and Vite client, Hono server routes, built-in MySQL with Drizzle, server-issued email OTP challenges and scheduled background processing.</p><p><strong>Before a pilot:</strong> Complete module migration, verify backups and restore drills, review accessibility and security, configure authorised storage and validate operating ownership.</p></div></Panel><Panel flush><PanelHeader title="Privacy & accountability" /><div className="plain-prose"><p>DPDP Act 2023 design: consent capture, purpose limitation, export/deletion requests, encryption for health and SOS fields, scoped access and audit logs.</p><p>No personal health data should leave for an external AI provider without consent and anonymisation.</p></div></Panel></div>
  </div>
}
