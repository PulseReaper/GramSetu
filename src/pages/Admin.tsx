import { useState } from 'react'
import { RefreshCw, ShieldCheck, UserCheck } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button, Modal, PageHeader, Panel, PanelHeader } from '../components/ui'
import { errorMessage } from '../lib/api'
import { useDemoReset } from '../modules/admin/api'

export default function Admin() {
  const navigate = useNavigate()
  const reset = useDemoReset()
  const [resetOpen, setResetOpen] = useState(false)
  const [result, setResult] = useState<Record<string, number> | null>(null)

  const confirmReset = async () => {
    try {
      const response = await reset.mutateAsync()
      setResult(response.restored)
      setResetOpen(false)
    } catch {
      setResetOpen(false)
    }
  }

  return <div className="page">
    <PageHeader eyebrow="STATE PROGRAMME ADMINISTRATION" title="Admin control centre" description="Only operations backed by the live server are shown here. Staff approval has its own scoped queue." actions={<Button onClick={() => navigate('/approvals')}><UserCheck size={16} />Open staff approvals</Button>} />
    <div className="dashboard-bottom-grid">
      <Panel flush><PanelHeader title="Staff administration" description="Approve or reject applicants and assign their actual operational scope" /><div className="padded-actions"><Button onClick={() => navigate('/approvals')}><UserCheck size={16} />Review staff requests</Button></div></Panel>
      <Panel flush><PanelHeader title="Demo data reset" description="Restores deterministic seed-owned records and judge accounts, clears stale demo authentication state, and preserves unrelated sign-ups and the append-only audit trail" /><div className="padded-actions"><Button variant="secondary" onClick={() => setResetOpen(true)}><RefreshCw size={16} />Reset demo data</Button></div></Panel>
    </div>
    {result ? <div className="data-notice"><ShieldCheck size={16} /><span>Reset complete: {result.households} households, {result.members} members, {result.waterSources} water sources, {result.demoAccounts} judge accounts.</span></div> : null}
    {reset.error ? <div className="form-error-banner">{errorMessage(reset.error)}</div> : null}
    {resetOpen ? <Modal title="Reset seed-owned demo data?" description="This restores seed values and revokes other demo sessions. It does not drop the database, remove unrelated public sign-ups, or erase audit history." onClose={() => !reset.isPending && setResetOpen(false)}><div className="form-actions"><Button variant="secondary" onClick={() => setResetOpen(false)} disabled={reset.isPending}>Keep current records</Button><Button variant="danger" onClick={confirmReset} loading={reset.isPending}>Reset demo data</Button></div></Modal> : null}
  </div>
}
