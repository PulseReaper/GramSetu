import { Database, KeyRound, LockKeyhole, RefreshCw, ShieldCheck } from 'lucide-react'
import { PageHeader, Panel, PanelHeader } from '../components/ui'

const connections = [
  {
    name: 'ABHA health IDs',
    category: 'Health identity',
    purpose: 'Consent-based verification, linking and explicit unlinking.',
    requirement: 'Requires authorised ABDM access, approved consent artefacts and an identifier-protection review.',
  },
  {
    name: 'Biju Swasthya Kalyan Yojana',
    category: 'Health scheme',
    purpose: 'Authorised eligibility queries with a purpose-limited audit trail.',
    requirement: 'Requires programme approval and a documented interface. No eligibility result is inferred locally.',
  },
  {
    name: 'Mission Shakti SHGs',
    category: 'Livelihoods',
    purpose: 'Federated SHG profiles and officer-approved cohort updates.',
    requirement: 'Requires credential verification, field ownership rules and a programme-approved data agreement.',
  },
  {
    name: 'Subhadra Yojana',
    category: 'Women entitlement',
    purpose: 'Consent-based application status with a source timestamp.',
    requirement: 'Requires an authorised status interface. GramSetu does not determine entitlement.',
  },
  {
    name: 'Jal Jeevan Mission',
    category: 'Water',
    purpose: 'Source-registry exchange and laboratory-confirmed test reconciliation.',
    requirement: 'Requires approved source identifiers and a laboratory data-sharing interface.',
  },
  {
    name: 'OSDMA alerts',
    category: 'Disaster readiness',
    purpose: 'Verified alert intake and role-restricted local dissemination.',
    requirement: 'Requires a signed official feed, geofencing rules and an outbound approval policy.',
  },
  {
    name: 'SMS and voice gateways',
    category: 'Notifications',
    purpose: 'Receiver-language messages with delivery receipts and retry handling.',
    requirement: 'Requires an approved provider, registered templates and a delivery-retention policy.',
  },
]

const foundations = [
  { icon: Database, title: 'Relational persistence', text: 'Scoped application records use the built-in MySQL database and Drizzle.' },
  { icon: KeyRound, title: 'Server verification', text: 'Expiring email OTP challenges and secure server sessions protect account access.' },
  { icon: RefreshCw, title: 'Offline continuity', text: 'Writes remain on the device until the server acknowledges them.' },
  { icon: ShieldCheck, title: 'Auditable follow-up', text: 'Committed domain changes create durable events for authorised follow-up.' },
]

export default function Integrations() {
  return <div className="page programme-page">
    <PageHeader eyebrow="INTEGRATION REGISTER" title="Working services, honest connection boundaries" description="The application core is available in this build. Optional government and notification adapters stay explicitly separated until authorised credentials and a verified server interface exist." />

    <div className="integration-notice integration-ready"><ShieldCheck size={20} /><div><strong>Built-in application services are available</strong><p>MySQL persistence, server verification, offline acknowledgement and durable event processing are part of the working application. No external programme data exchange is claimed.</p></div></div>

    <section className="internal-foundations" aria-labelledby="foundations-title">
      <div className="section-heading"><span className="eyebrow">AVAILABLE IN THIS BUILD</span><h2 id="foundations-title">A useful local foundation, already switched on.</h2></div>
      <div className="foundation-grid">{foundations.map(({ icon: Icon, title, text }) => <article key={title}><div className="foundation-title"><Icon size={20} /><span className="foundation-status"><span aria-hidden="true" />Built in</span></div><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>

    <Panel flush className="connection-panel">
      <PanelHeader title="Optional programme adapters" description="Planned interfaces and their activation requirements · no remote connection or data exchange is active" />
      <ul className="connection-list">
        {connections.map((item) => <li key={item.name} className="connection-row">
          <div className="connection-name"><span>{item.category}</span><h2>{item.name}</h2></div>
          <div className="connection-purpose"><p>{item.purpose}</p><small>{item.requirement}</small></div>
          <div className="connection-status"><LockKeyhole size={13} aria-hidden="true" />Authorization required</div>
        </li>)}
      </ul>
    </Panel>

    <section className="activation-section" aria-labelledby="activation-title">
      <div className="section-heading"><span className="eyebrow">ACTIVATION PATH</span><h2 id="activation-title">Four checks before any connection goes live.</h2></div>
      <div className="activation-list">
        <article><span>Authorise</span><p>Confirm the programme owner, permitted purpose, data fields and retention period in writing.</p></article>
        <article><span>Connect</span><p>Keep credentials on the server and exchange only the minimum approved data.</p></article>
        <article><span>Verify</span><p>Test scoped authorisation, failure handling, duplicate delivery and audit evidence in a controlled environment.</p></article>
        <article><span>Roll out</span><p>Enable one bounded pilot, monitor real delivery outcomes and pause the adapter if its evidence is incomplete.</p></article>
      </div>
    </section>
  </div>
}
