import { useMemo, useState } from 'react'
import { BadgeCheck, BriefcaseBusiness, ExternalLink, Filter, ShieldCheck, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button, PageHeader, Panel, PanelHeader, RiskBadge } from '../../components/ui'
import { useApp } from '../../store/AppContext'

const opportunities = [
  { title: 'Tailoring & enterprise cohort', scheme: 'Mission Shakti · NRLM', location: 'Jatni', skills: ['Tailoring', 'Weaving'], women: true, duration: '6-week SHG cohort' },
  { title: 'Solar pump maintenance assistant', scheme: 'PMKVY', location: 'Khordha', skills: ['Agriculture', 'Driving'], women: false, duration: '240-hour course' },
  { title: 'Healthcare support trainee', scheme: 'DDU-GKY', location: 'Bhubaneswar', skills: ['Midwifery', 'Teaching'], women: true, duration: 'Residential placement track' },
  { title: 'Mandia food-processing unit', scheme: 'Mission Shakti · NRLM', location: 'Begunia', skills: ['Agriculture', 'Cattle rearing'], women: true, duration: 'SHG enterprise support' },
]

export function SkillsModule() {
  const { data } = useApp()
  const [womenOnly, setWomenOnly] = useState(false)
  const [scheme, setScheme] = useState('all')
  const [verified, setVerified] = useState<Set<string>>(() => new Set())
  const people = useMemo(() => data.households.flatMap((household) => household.members.filter((member) => member.skills.length).map((member) => ({ household, member }))).filter(({ member }) => !womenOnly || member.sex === 'female').slice(0, 20), [data.households, womenOnly])
  const visibleJobs = opportunities.filter((job) => (!womenOnly || job.women) && (scheme === 'all' || job.scheme.includes(scheme)))

  return <div className="page">
    <PageHeader eyebrow="MODULE 08 · SKILL DEVELOPMENT" title="Skill passports & local work" description="Verified micro-credentials, local opportunities and scheme matching. Women and SHG filters use the same household member record." />
    <div className="filter-bar standalone"><label className="check-field"><input type="checkbox" checked={womenOnly} onChange={(event) => setWomenOnly(event.target.checked)} /><span><Users size={15} />Women & SHG opportunities only</span></label><label className="filter-select"><Filter size={15} /><select value={scheme} onChange={(event) => setScheme(event.target.value)} aria-label="Scheme filter"><option value="all">All schemes</option><option>PMKVY</option><option>DDU-GKY</option><option>NRLM</option><option>Mission Shakti</option></select></label></div>
    <div className="module-two-column wide-left">
      <Panel flush><PanelHeader title="Village skill passports" description="Credentials are demo verification states, not government certificates" /><div className="skill-passports">{people.map(({ household, member }) => <article key={member.id}><div className="passport-head"><div><strong>{member.name}</strong><span>{household.location.village} · {member.age} years</span></div>{verified.has(member.id) ? <RiskBadge value="Verified" /> : <Button variant="secondary" size="sm" onClick={() => { setVerified((current) => new Set([...current, member.id])); toast.success(`Demo credential verified for ${member.name}.`) }}><BadgeCheck size={14} />Verify credential</Button>}</div><div className="skill-tags">{member.skills.map((skill) => <span key={skill}>{skill}</span>)}</div><div className="credential-row"><ShieldCheck size={15} /><span>{member.skills[0]} micro-credential · GS-DEMO-{member.id.slice(-4).toUpperCase()}</span></div></article>)}</div></Panel>
      <Panel flush><PanelHeader title="Matched opportunities" description={`${visibleJobs.length} matches · location and skill based`} /><div className="opportunity-list">{visibleJobs.map((job) => {
        const matches = people.filter(({ member }) => member.skills.some((skill) => job.skills.includes(skill))).length
        return <article key={job.title}><div className="opportunity-scheme">{job.scheme}</div><h3>{job.title}</h3><p>{job.location} · {job.duration}</p><div className="skill-tags">{job.skills.map((skill) => <span key={skill}>{skill}</span>)}</div><div className="opportunity-foot"><span><BriefcaseBusiness size={15} />{matches} passport matches</span><Button size="sm" onClick={() => toast.success(`Interest recorded for ${job.title}. A programme officer would verify eligibility.`)}>Record interest<ExternalLink size={14} /></Button></div></article>
      })}</div></Panel>
    </div>
  </div>
}
