import { FileQuestion } from 'lucide-react'
import { Link } from 'react-router'
import { homeForUser, useSession } from '../../modules/auth/session'

export default function NotFound() {
  const { user } = useSession()
  return <main className="system-page"><FileQuestion size={36} /><span className="eyebrow">404 · NOT FOUND</span><h1>This GramSetu page does not exist</h1><p>Check the address or return to your role’s workspace. No record was changed.</p><Link className="button button-primary" to={homeForUser(user)}>Return to my workspace</Link></main>
}
