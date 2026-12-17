import { useState } from 'react'
import { useNavigate } from 'react-router'
import { homeForUser, useSession } from '../modules/auth/session'

export default function Quiet() {
  const [notes, setNotes] = useState('')
  const navigate = useNavigate()
  const { user } = useSession()
  return <main className="quiet-page"><header><h1>Notes</h1><span>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</span></header><textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Write a note…" aria-label="Notes" /><button onClick={() => navigate(homeForUser(user), { replace: true })}>Close notes</button></main>
}
