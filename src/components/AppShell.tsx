import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import {
  Activity,
  Bell,
  BookOpenCheck,
  ChevronDown,
  CircleHelp,
  CloudOff,
  GraduationCap,
  HandCoins,
  HeartPulse,
  House,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Network,
  Search,
  Settings2,
  ShieldAlert,
  Stethoscope,
  Users,
  Waves,
  Wifi,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { demoAccounts, roleLabels } from '../data/accounts'
import { useApp } from '../store/AppContext'
import { getLanguage, languageOptions, translate, type LanguageCode } from '../i18n'
import { roleModules } from '../lib/access'
import type { ModuleKey, Role } from '../types'
import { HelpDrawer } from './HelpDrawer'
import { cx, Modal, StatusBadge } from './ui'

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

export function AppShell() {
  const {
    data, account, activeRole, viewAsRole, language, effectiveOnline, demoOffline,
    pendingSync, setLanguage, setDemoOffline, syncNow, setViewAsRole, logout, markAlertRead,
  } = useApp()
  const [mobileNav, setMobileNav] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const t = (key: Parameters<typeof translate>[1]) => translate(language, key)
  const currentLanguage = getLanguage(language)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
      if (event.key === 'Escape') {
        setMobileNav(false)
        setNotificationsOpen(false)
        setProfileOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const moduleItems = roleModules[activeRole]
  const normalizedQuery = query.trim().toLowerCase()
  const searchResults = normalizedQuery ? [
    ...data.households
      .filter((item) => `${item.headName} ${item.code} ${item.location.village}`.toLowerCase().includes(normalizedQuery))
      .slice(0, 5)
      .map((item) => ({ id: item.id, title: item.headName, meta: `${item.location.village} · ${item.code}`, to: `/households/${item.id}` })),
    ...moduleItems
      .filter((item) => t(item).toLowerCase().includes(normalizedQuery))
      .map((item) => ({ id: item, title: t(item), meta: 'Village service module', to: `/modules/${item}` })),
  ].slice(0, 8) : []

  const unread = data.alerts.filter((item) => !item.read).length

  const readAloud = () => {
    if (!('speechSynthesis' in window)) {
      toast.error('Read aloud is not available in this browser.')
      return
    }
    window.speechSynthesis.cancel()
    const text = `${document.querySelector('main')?.innerText.slice(0, 1800) ?? ''}`
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = language === 'or' ? 'or-IN' : language === 'hi' ? 'hi-IN' : 'en-IN'
    window.speechSynthesis.speak(utterance)
    toast.success('Reading the current screen aloud.')
  }

  return (
    <div className={cx('app-shell', currentLanguage.rtl && 'rtl-shell')}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {!effectiveOnline ? (
        <div className="offline-banner" role="status">
          <CloudOff size={16} aria-hidden="true" />
          <strong>{t('offline')}</strong>
          <span>{pendingSync} {t('pendingSync')} · writes remain on this device</span>
          <button onClick={syncNow}>{t('syncNow')}</button>
        </div>
      ) : null}
      {viewAsRole ? (
        <div className="view-as-banner" role="status">
          <ShieldAlert size={16} />
          Viewing as <strong>{roleLabels[viewAsRole]}</strong>. Data is still demo data.
          <button onClick={() => setViewAsRole(null)}>Exit view as</button>
        </div>
      ) : null}

      <aside id="primary-sidebar" className={cx('sidebar', mobileNav && 'sidebar-open')} aria-label="Primary navigation" onClick={(event) => { if ((event.target as HTMLElement).closest('a')) { setMobileNav(false); setNotificationsOpen(false); setProfileOpen(false) } }}>
        <div className="brand-row">
          <Link to="/dashboard" className="brand" aria-label="GramSetu dashboard">
            <Network size={26} strokeWidth={1.5} aria-hidden="true" />
            <span><strong>GramSetu</strong><small>ଗ୍ରାମସେତୁ · Odisha</small></span>
          </Link>
          <button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={20} /></button>
        </div>
        <nav className="sidebar-nav">
          <div className="nav-section-label">Workspace</div>
          <NavLink to="/dashboard" className={({ isActive }) => cx('nav-link', isActive && 'active')}><LayoutDashboard size={18} />{t('dashboard')}</NavLink>
          <NavLink to="/households" className={({ isActive }) => cx('nav-link', isActive && 'active')}><Users size={18} />{t('households')}<span className="nav-count">{data.households.length}</span></NavLink>
          <div className="nav-section-label">Village services</div>
          {moduleItems.map((module) => {
            const Icon = moduleIcons[module]
            return <NavLink key={module} to={`/modules/${module}`} className={({ isActive }) => cx('nav-link', isActive && 'active')}><Icon size={18} />{t(module)}</NavLink>
          })}
          <div className="nav-section-label">Programme</div>
          {activeRole === 'super_admin' ? <NavLink to="/admin" className={({ isActive }) => cx('nav-link', isActive && 'active')}><Settings2 size={18} />{t('admin')}</NavLink> : null}
          <NavLink to="/support" className={({ isActive }) => cx('nav-link', isActive && 'active')}><CircleHelp size={18} />{t('support')}</NavLink>
          <NavLink to="/about" className={({ isActive }) => cx('nav-link', isActive && 'active')}><BookOpenCheck size={18} />{t('about')}</NavLink>
          <NavLink to="/integrations" className={({ isActive }) => cx('nav-link', isActive && 'active')}><Network size={18} />{t('integrations')}</NavLink>
          <NavLink to="/scale" className={({ isActive }) => cx('nav-link', isActive && 'active')}><Activity size={18} />{t('scaleImpact')}</NavLink>
        </nav>
        <div className="sidebar-foot">
          <span className="demo-marker">DEMO WORKSPACE</span>
          <p>Synthetic records · browser-local storage</p>
        </div>
      </aside>
      {mobileNav ? <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} /> : null}

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button menu-button" onClick={() => { setMobileNav(true); setNotificationsOpen(false); setProfileOpen(false) }} aria-label="Open navigation" aria-expanded={mobileNav} aria-controls="primary-sidebar"><Menu size={21} /></button>
            <button className="search-trigger" onClick={() => setSearchOpen(true)}><Search size={17} /><span>{t('search')} households, modules…</span><kbd>⌘ K</kbd></button>
          </div>
          <div className="topbar-actions">
            <button className="connection-button" onClick={() => setDemoOffline(!demoOffline)} title="Toggle demo offline mode">
              {effectiveOnline ? <Wifi size={16} /> : <CloudOff size={16} />}
              <span>{effectiveOnline ? t('online') : t('offline')}</span>
              {pendingSync > 0 ? <b>{pendingSync}</b> : null}
            </button>
            <button className="icon-button read-aloud" onClick={readAloud} aria-label={t('readAloud')} title={t('readAloud')}><BookOpenCheck size={18} /></button>
            <label className="language-control">
              <span className="sr-only">{t('language')}</span>
              <select value={language} onChange={(event) => setLanguage(event.target.value as LanguageCode)} aria-label={t('language')}>
                {languageOptions.map((option) => <option key={option.code} value={option.code}>{option.nativeName}</option>)}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            <div className="popover-anchor">
              <button className="icon-button" onClick={() => { setNotificationsOpen(!notificationsOpen); setProfileOpen(false) }} aria-label={`${t('notifications')}, ${unread} unread`} aria-expanded={notificationsOpen}>
                <Bell size={19} />{unread ? <span className="notification-dot">{unread > 9 ? '9+' : unread}</span> : null}
              </button>
              {notificationsOpen ? (
                <div className="popover notifications-popover">
                  <div className="popover-title"><strong>{t('notifications')}</strong><span>{unread} unread</span></div>
                  <div className="notification-list">
                    {data.alerts.slice(0, 8).map((alert) => (
                      <button key={alert.id} className={cx('notification-item', !alert.read && 'unread')} onClick={() => { markAlertRead(alert.id); setNotificationsOpen(false); if (alert.householdId) navigate(`/households/${alert.householdId}`); else navigate(`/modules/${alert.module}`) }}>
                        <StatusBadge severity={alert.severity}>{alert.channel}</StatusBadge>
                        <strong>{alert.title}</strong>
                        <span>{alert.detail}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            <div className="popover-anchor">
              <button className="profile-trigger" onClick={() => { setProfileOpen(!profileOpen); setNotificationsOpen(false) }} aria-expanded={profileOpen} aria-label="Account and role menu">
                <span className="avatar">{account?.name.split(' ').slice(0, 2).map((part) => part[0]).join('') ?? 'GS'}</span>
                <span className="profile-copy"><strong>{account?.name}</strong><small>{roleLabels[activeRole]}</small></span>
                <ChevronDown size={14} />
              </button>
              {profileOpen ? (
                <div className="popover profile-popover">
                  <div className="profile-summary"><strong>{account?.email}</strong><span>{account?.location}</span></div>
                  {account?.role === 'super_admin' ? <label className="profile-role-select">View as role
                    <select value={activeRole} onChange={(event) => { const role = event.target.value as Role; setViewAsRole(role === 'super_admin' ? null : role); setProfileOpen(false) }}>
                      {demoAccounts.map((demo) => <option key={demo.role} value={demo.role}>{roleLabels[demo.role]}</option>)}
                    </select>
                  </label> : null}
                  <button onClick={() => navigate('/login')}>Open demo account page</button>
                  <button onClick={() => { logout(); navigate('/login') }}>{t('logout')}</button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main id="main-content" className="main-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>

      <button className="help-fab" onClick={() => setHelpOpen(true)}><CircleHelp size={20} /><span>{t('help')}</span></button>
      <HelpDrawer open={helpOpen} onClose={() => setHelpOpen(false)} />

      {searchOpen ? (
        <Modal title="Search GramSetu" description="Find a household or jump to an available village service." onClose={() => { setSearchOpen(false); setQuery('') }}>
          <div className="command-search"><Search size={18} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try “Mamata”, “water” or a household code" aria-label="Search query" /></div>
          <div className="command-results">
            {query && !searchResults.length ? <p className="muted">No matching records. Try a village, name, or module.</p> : null}
            {!query ? <p className="muted">Search across the shared household record and your role’s modules.</p> : null}
            {searchResults.map((result) => <button key={result.id} onClick={() => { navigate(result.to); setSearchOpen(false); setQuery('') }}><span><strong>{result.title}</strong><small>{result.meta}</small></span><span>↗</span></button>)}
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
