import { useEffect, useState, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import {
  Activity, BookOpenCheck, ChevronDown, CircleHelp, CloudOff, GraduationCap,
  CloudUpload, HandCoins, HeartPulse, House, LayoutDashboard, Menu, MessageSquareText,
  Network, Search, Settings2, ShieldAlert, Stethoscope, UserCheck, Users, Waves, X,
} from 'lucide-react'
import { toast } from 'sonner'
import { roleLabels } from '../data/accounts'
import { getLanguage, languageOptions, translate, type LanguageCode } from '../i18n'
import { canReadProgrammePages, canReviewStaff, canUseDashboard, canUseHouseholdRegister, roleModules } from '../lib/access'
import { homeForUser, useSession } from '../modules/auth/session'
import { useHouseholds } from '../modules/households/api'
import { usePendingOfflineMutations } from '../modules/offline/hooks'
import { syncOfflineMutations } from '../lib/offline-queue'
import { useUiStore } from '../store/ui'
import type { ModuleKey } from '../types'
import { HelpDrawer } from './HelpDrawer'
import { ThemeToggle } from './ThemeToggle'
import { cx, Modal } from './ui'

const moduleIcons: Record<ModuleKey, typeof HeartPulse> = {
  health: Activity,
  maternal: HeartPulse,
  telemed: Stethoscope,
  sanitation: MessageSquareText,
  water: Waves,
  nutrition: House,
  education: GraduationCap,
  skills: HandCoins,
  safety: ShieldAlert,
  disaster: CloudOff,
}

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback)
  window.addEventListener('offline', callback)
  return () => {
    window.removeEventListener('online', callback)
    window.removeEventListener('offline', callback)
  }
}

export function AppShell() {
  const { user, logout } = useSession()
  const { language, setLanguage } = useUiStore()
  const [mobileNav, setMobileNav] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [helpHiddenOnPath, setHelpHiddenOnPath] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const pendingOffline = usePendingOfflineMutations()
  const location = useLocation()
  const helpVisible = helpHiddenOnPath !== location.pathname
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)
  const t = (key: Parameters<typeof translate>[1]) => translate(language, key)
  const currentLanguage = getLanguage(language)
  const role = user!.role
  const moduleItems = roleModules[role]
  const normalizedQuery = query.trim().toLowerCase()
  const canSearchHouseholds = role === 'super_admin' || role === 'asha' || role === 'citizen'
  const householdSearch = useHouseholds({ q: normalizedQuery || undefined, limit: 5 }, searchOpen && canSearchHouseholds && normalizedQuery.length > 0)
  const searchResults = normalizedQuery ? [
    ...(householdSearch.data?.items ?? []).map((item) => ({ id: item.id, title: item.headName, meta: `${item.location.village} · ${item.code}`, to: `/households/${item.id}` })),
    ...moduleItems.filter((item) => t(item).toLowerCase().includes(normalizedQuery)).map((item) => ({ id: item, title: t(item), meta: 'Village service module', to: `/modules/${item}` })),
  ].slice(0, 8) : []

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
      if (event.key === 'Escape') {
        setMobileNav(false)
        setProfileOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    let lastY = window.scrollY
    let ticking = false
    const update = () => {
      const currentY = window.scrollY
      if (Math.abs(currentY - lastY) > 8) {
        setHelpHiddenOnPath(currentY <= 64 || currentY < lastY ? null : location.pathname)
        lastY = currentY
      }
      ticking = false
    }
    const onScroll = () => {
      if (!ticking) {
        ticking = true
        window.requestAnimationFrame(update)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [location.pathname])

  const readAloud = () => {
    if (!('speechSynthesis' in window)) {
      toast.error('Read aloud is not available in this browser.')
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(document.querySelector('main')?.innerText.slice(0, 1800) ?? '')
    utterance.lang = language === 'or' ? 'or-IN' : language === 'hi' ? 'hi-IN' : 'en-IN'
    window.speechSynthesis.speak(utterance)
  }

  const syncQueuedWrites = async () => {
    setSyncing(true)
    try {
      const result = await syncOfflineMutations(true)
      if (result.sent) {
        await queryClient.invalidateQueries()
        toast.success(`${result.sent} queued ${result.sent === 1 ? 'write' : 'writes'} acknowledged by the server.`)
      }
      if (result.failed) toast.error(`${result.failed} queued ${result.failed === 1 ? 'write needs' : 'writes need'} attention before retrying.`)
      if (!result.sent && !result.failed && result.remaining) toast.error('The server could not be reached. Your writes remain queued.')
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Offline synchronization failed')
    } finally {
      setSyncing(false)
    }
  }

  const signOut = async () => {
    setLoggingOut(true)
    try {
      await logout()
      navigate('/login')
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Logout failed')
      setLoggingOut(false)
    }
  }

  return (
    <div className={cx('app-shell', currentLanguage.rtl && 'rtl-shell')}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {!online || pendingOffline ? <div className="offline-banner" role="status">{online ? <CloudUpload size={16} /> : <CloudOff size={16} />}<strong>{online ? `${pendingOffline} pending server ${pendingOffline === 1 ? 'write' : 'writes'}` : t('offline')}</strong><span>{online ? 'Queued on this device. Nothing is marked delivered until the server acknowledges it.' : `${pendingOffline} queued ${pendingOffline === 1 ? 'write' : 'writes'} · reconnect to synchronize.`}</span>{pendingOffline ? <button className="offline-sync" disabled={syncing || !online} onClick={syncQueuedWrites}>{syncing ? 'Syncing…' : 'Sync now'}</button> : null}</div> : null}
      <aside id="primary-sidebar" className={cx('sidebar', mobileNav && 'sidebar-open')} aria-label="Primary navigation" onClick={(event) => { if ((event.target as HTMLElement).closest('a')) { setMobileNav(false); setProfileOpen(false) } }}>
        <div className="brand-row"><Link to={homeForUser(user)} className="brand" aria-label="GramSetu home"><Network size={26} strokeWidth={1.5} /><span><strong>GramSetu</strong><small>ଗ୍ରାମସେତୁ · Odisha</small></span></Link><button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={20} /></button></div>
        <nav className="sidebar-nav">
          <div className="nav-section-label">Workspace</div>
          {canUseDashboard(role) ? <NavLink to="/dashboard" className={({ isActive }) => cx('nav-link', isActive && 'active')}><LayoutDashboard size={18} />{t('dashboard')}</NavLink> : null}
          {canUseHouseholdRegister(role) ? <NavLink to="/households" className={({ isActive }) => cx('nav-link', isActive && 'active')}><Users size={18} />{t('households')}</NavLink> : null}
          <div className="nav-section-label">Village services</div>
          {moduleItems.map((module) => { const Icon = moduleIcons[module]; return <NavLink key={module} to={`/modules/${module}`} className={({ isActive }) => cx('nav-link', isActive && 'active')}><Icon size={18} />{t(module)}</NavLink> })}
          <div className="nav-section-label">Programme</div>
          {canReviewStaff(role) ? <NavLink to="/approvals" className={({ isActive }) => cx('nav-link', isActive && 'active')}><UserCheck size={18} />Staff approvals</NavLink> : null}
          {role === 'super_admin' ? <NavLink to="/admin" className={({ isActive }) => cx('nav-link', isActive && 'active')}><Settings2 size={18} />{t('admin')}</NavLink> : null}
          <NavLink to="/about" className={({ isActive }) => cx('nav-link', isActive && 'active')}><BookOpenCheck size={18} />{t('about')}</NavLink>
          <NavLink to="/support" className={({ isActive }) => cx('nav-link', isActive && 'active')}><MessageSquareText size={18} />Support</NavLink>
          {canReadProgrammePages(role) ? <><NavLink to="/integrations" className={({ isActive }) => cx('nav-link', isActive && 'active')}><Network size={18} />{t('integrations')}</NavLink><NavLink to="/scale" className={({ isActive }) => cx('nav-link', isActive && 'active')}><Activity size={18} />{t('scaleImpact')}</NavLink></> : null}
        </nav>
        <div className="sidebar-foot"><span className="demo-marker">DEMO WORKSPACE</span><p>Live server data · synthetic records</p></div>
      </aside>
      {mobileNav ? <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} /> : null}

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button menu-button" onClick={() => { setMobileNav(true); setProfileOpen(false) }} aria-label="Open navigation" aria-expanded={mobileNav} aria-controls="primary-sidebar"><Menu size={21} /></button><button className="search-trigger" onClick={() => setSearchOpen(true)}><Search size={17} /><span>{t('search')} households, modules…</span><kbd>⌘ K</kbd></button></div>
          <div className="topbar-actions">
            {location.pathname === '/modules/safety' ? <button className="quick-exit" onClick={() => navigate('/quiet', { replace: true })} aria-label="Quick exit to neutral notes" title="Quick exit"><X size={18} /><span>Quick exit</span></button> : null}
            <ThemeToggle />
            <button className="icon-button read-aloud" onClick={readAloud} aria-label={t('readAloud')} title={t('readAloud')}><BookOpenCheck size={18} /></button>
            <label className="language-control"><span className="sr-only">{t('language')}</span><select value={language} onChange={(event) => setLanguage(event.target.value as LanguageCode)} aria-label={t('language')}>{languageOptions.map((option) => <option key={option.code} value={option.code}>{option.nativeName}</option>)}</select><ChevronDown size={14} /></label>
            <div className="popover-anchor">
              <button className="profile-trigger" onClick={() => setProfileOpen(!profileOpen)} aria-expanded={profileOpen} aria-label="Account and role menu" title={`${user!.fullName ?? user!.email} · ${roleLabels[role]}`}><span className="avatar">{user!.fullName?.split(' ').slice(0, 2).map((part) => part[0]).join('') ?? 'GS'}</span><span className="profile-copy"><strong>{user!.fullName ?? user!.email}</strong><small>{roleLabels[role]}</small></span><ChevronDown size={14} /></button>
              {profileOpen ? <div className="popover profile-popover"><div className="profile-summary"><strong>{user!.email}</strong><span>{user!.villageCode ? `Village LGD ${user!.villageCode}` : user!.gpCode ? `GP LGD ${user!.gpCode}` : user!.blockCode ? `Block LGD ${user!.blockCode}` : user!.districtCode ? `District LGD ${user!.districtCode}` : 'Odisha · State 21'}</span></div><button onClick={() => navigate(homeForUser(user))}>Open my workspace</button><button onClick={signOut} disabled={loggingOut}>{loggingOut ? 'Signing out…' : t('logout')}</button></div> : null}
            </div>
          </div>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}><Outlet /></main>
      </div>

      <button className={cx('help-fab', !helpVisible && !helpOpen && 'help-fab-hidden')} onClick={() => { setHelpHiddenOnPath(null); setHelpOpen(true) }} aria-label={t('help')}><CircleHelp size={20} /><span>{t('help')}</span></button>
      <HelpDrawer open={helpOpen} onClose={() => setHelpOpen(false)} />
      {searchOpen ? <Modal title="Search GramSetu" description="Find an authorized household or jump to a module available to your role." onClose={() => { setSearchOpen(false); setQuery('') }}><div className="command-search"><Search size={18} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try a household code, name, village or module" aria-label="Search query" /></div><div className="command-results">{householdSearch.isFetching ? <p className="muted">Searching server records…</p> : null}{query && !searchResults.length && !householdSearch.isFetching ? <p className="muted">No matching authorized records.</p> : null}{!query ? <p className="muted">Search household records and your role’s modules.</p> : null}{searchResults.map((result) => <button key={result.id} onClick={() => { navigate(result.to); setSearchOpen(false); setQuery('') }}><span><strong>{result.title}</strong><small>{result.meta}</small></span><span>↗</span></button>)}</div></Modal> : null}
    </div>
  )
}
