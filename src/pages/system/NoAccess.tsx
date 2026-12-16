import { ShieldX } from 'lucide-react'
import { Link } from 'react-router'
import { homeForUser, useSession } from '../../modules/auth/session'
import { roleLabels } from '../../data/accounts'

export default function NoAccess() {
  const { user } = useSession()
  return <main className="system-page"><ShieldX size={36} /><span className="eyebrow">403 · NO ACCESS</span><h1>This record or page is outside your scope</h1><p>{user ? `${roleLabels[user.role]} permissions and your assigned location do not include this destination.` : 'Sign in to check access.'}</p><Link className="button button-primary" to={homeForUser(user)}>Return to my workspace</Link></main>
}
