import { Component, Suspense, lazy, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { AppShell } from './components/AppShell'
import { AppProvider, useApp } from './store/AppContext'
import Login from './pages/Login'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Households = lazy(() => import('./pages/Households'))
const HouseholdDetail = lazy(() => import('./pages/HouseholdDetail'))
const Admin = lazy(() => import('./pages/Admin'))
const Support = lazy(() => import('./pages/Support'))
const Integrations = lazy(() => import('./pages/Integrations'))
const Scale = lazy(() => import('./pages/Scale'))
const Quiet = lazy(() => import('./pages/Quiet'))
const About = lazy(() => import('./pages/About'))
const ModulePage = lazy(() => import('./pages/ModulePage'))

class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) {
    // Keep record payloads out of logs; production should forward scrubbed diagnostics centrally.
    console.error('GramSetu view rendering failed:', error.name)
  }
  render() {
    if (this.state.failed) return <main className="fatal-error"><h1>GramSetu could not open this view</h1><p>Your offline entries remain on this device. Reload the app to retry.</p><button onClick={() => window.location.reload()}>Reload application</button></main>
    return this.props.children
  }
}

function ProtectedShell() {
  const { account } = useApp()
  return account ? <AppShell /> : <Navigate to="/login" replace />
}

function HomeRedirect() {
  const { account } = useApp()
  return <Navigate to={account ? '/dashboard' : '/login'} replace />
}

function AdminGuard() {
  const { activeRole } = useApp()
  return activeRole === 'super_admin' ? <Admin /> : <Navigate to="/dashboard" replace />
}

function PageLoader() {
  return <div className="page-loader" aria-label="Loading page"><span /><span /><span /></div>
}

export default function App() {
  return <AppErrorBoundary><AppProvider><Suspense fallback={<PageLoader />}><Routes>
    <Route path="/" element={<HomeRedirect />} />
    <Route path="/login" element={<Login />} />
    <Route path="/quiet" element={<Quiet />} />
    <Route element={<ProtectedShell />}>
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/households" element={<Households />} />
      <Route path="/households/:householdId" element={<HouseholdDetail />} />
      <Route path="/modules/:module" element={<ModulePage />} />
      <Route path="/admin" element={<AdminGuard />} />
      <Route path="/support" element={<Support />} />
      <Route path="/about" element={<About />} />
      <Route path="/integrations" element={<Integrations />} />
      <Route path="/scale" element={<Scale />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense><Toaster position="bottom-left" closeButton toastOptions={{ className: 'gramsetu-toast' }} /></AppProvider></AppErrorBoundary>
}
