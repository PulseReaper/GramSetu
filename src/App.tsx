import { Component, Suspense, lazy, type ReactNode } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router'
import { Toaster } from 'sonner'
import { AppShell } from './components/AppShell'
import { canAccessModule, canReadProgrammePages, canReviewStaff } from './lib/access'
import { AppProvider } from './store/AppContext'
import { SessionProvider } from './modules/auth/SessionProvider'
import { homeForUser, useSession } from './modules/auth/session'
import type { ModuleKey, Role } from './types'
import Login from './pages/Login'
import NotFound from './pages/system/NotFound'
import NoAccess from './pages/system/NoAccess'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Households = lazy(() => import('./pages/Households'))
const HouseholdDetail = lazy(() => import('./pages/HouseholdDetail'))
const Admin = lazy(() => import('./pages/Admin'))
const Approvals = lazy(() => import('./pages/Approvals'))
const Integrations = lazy(() => import('./pages/Integrations'))
const Scale = lazy(() => import('./pages/Scale'))
const Quiet = lazy(() => import('./pages/Quiet'))
const About = lazy(() => import('./pages/About'))
const Support = lazy(() => import('./pages/Support'))
const ModulePage = lazy(() => import('./pages/ModulePage'))

class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) {
    console.error('GramSetu view rendering failed:', error.name)
  }
  render() {
    if (this.state.failed) return <main className="fatal-error"><h1>GramSetu could not open this view</h1><p>No record was changed by this rendering failure. Reload the app to retry.</p><button onClick={() => window.location.reload()}>Reload application</button></main>
    return this.props.children
  }
}

function PageLoader() {
  return <div className="page-loader" aria-label="Loading page"><span /><span /><span /></div>
}

function ProtectedShell() {
  const { user, isLoading, error } = useSession()
  if (isLoading) return <PageLoader />
  if (error && !user) return <main className="system-page"><h1>Session service unavailable</h1><p>Your session could not be checked. No offline identity was assumed.</p><button className="button button-primary" onClick={() => window.location.reload()}>Retry</button></main>
  return user ? <AppShell /> : <Navigate to="/login" replace />
}

function HomeRedirect() {
  const { user, isLoading } = useSession()
  if (isLoading) return <PageLoader />
  return <Navigate to={homeForUser(user)} replace />
}

function RoleGuard({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useSession()
  return user && roles.includes(user.role) ? children : <NoAccess />
}

function ProgrammeGuard({ children }: { children: ReactNode }) {
  const { user } = useSession()
  return user && canReadProgrammePages(user.role) ? children : <NoAccess />
}

function ApprovalGuard() {
  const { user } = useSession()
  return user && canReviewStaff(user.role) ? <Approvals /> : <NoAccess />
}

function ModuleGuard() {
  const { user } = useSession()
  const { module } = useParams<{ module: string }>()
  const moduleKeys: ModuleKey[] = ['health', 'maternal', 'telemed', 'sanitation', 'water', 'nutrition', 'education', 'skills', 'safety', 'disaster']
  if (!moduleKeys.includes(module as ModuleKey)) return <NotFound />
  return user && canAccessModule(user.role, module as ModuleKey) ? <ModulePage /> : <NoAccess />
}

export default function App() {
  return <AppErrorBoundary><SessionProvider><AppProvider><Suspense fallback={<PageLoader />}><Routes>
    <Route path="/" element={<HomeRedirect />} />
    <Route path="/login" element={<Login />} />
    <Route path="/quiet" element={<Quiet />} />
    <Route element={<ProtectedShell />}>
      <Route path="/dashboard" element={<RoleGuard roles={['super_admin', 'district_officer', 'block_officer', 'panchayat_officer', 'doctor', 'asha', 'teacher']}><Dashboard /></RoleGuard>} />
      <Route path="/households" element={<RoleGuard roles={['super_admin', 'asha']}><Households /></RoleGuard>} />
      <Route path="/households/:householdId" element={<RoleGuard roles={['super_admin', 'asha', 'citizen']}><HouseholdDetail /></RoleGuard>} />
      <Route path="/modules/:module" element={<ModuleGuard />} />
      <Route path="/approvals" element={<ApprovalGuard />} />
      <Route path="/admin" element={<RoleGuard roles={['super_admin']}><Admin /></RoleGuard>} />
      <Route path="/about" element={<About />} />
      <Route path="/support" element={<Support />} />
      <Route path="/integrations" element={<ProgrammeGuard><Integrations /></ProgrammeGuard>} />
      <Route path="/scale" element={<ProgrammeGuard><Scale /></ProgrammeGuard>} />
    </Route>
    <Route path="*" element={<NotFound />} />
  </Routes></Suspense><Toaster position="bottom-left" closeButton toastOptions={{ className: 'gramsetu-toast' }} /></AppProvider></SessionProvider></AppErrorBoundary>
}
