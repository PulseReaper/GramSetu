import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { ArrowRight, CheckCircle2, Languages, Network, ShieldCheck, UserRound, WifiOff } from 'lucide-react'
import { Button, Field, SegmentedControl } from '../components/ui'
import { LocationPicker, type LocationQueryStatus, type LocationSelection } from '../components/location/LocationPicker'
import { ThemeToggle } from '../components/ThemeToggle'
import { roleLabels } from '../data/accounts'
import { languageOptions, translate, type LanguageCode } from '../i18n'
import { apiFetch, errorMessage } from '../lib/api'
import { homeForUser, useDemoAccounts, useSession, type LoginResponse } from '../modules/auth/session'
import { useUiStore } from '../store/ui'
import type { Role } from '../types'

interface OtpChallenge {
  challengeId: string
  expiresAt: string
  resendAfter: string
  delivery: 'sent' | 'demo_not_sent'
  provider: string
  demoCode?: string
  notice?: string
}

function secondsUntil(isoDate?: string): number {
  return isoDate ? Math.max(0, Math.ceil((new Date(isoDate).getTime() - Date.now()) / 1000)) : 0
}

function OtpFlow({ channel, identifier, purpose, onVerified }: {
  channel: 'email' | 'phone'
  identifier: string
  purpose: 'login' | 'sign_up'
  onVerified: (result: LoginResponse) => void
}) {
  const { verifyOtpLogin } = useSession()
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    if (!challenge) return
    const update = () => setSeconds(secondsUntil(challenge.resendAfter))
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [challenge])

  const requestCode = async () => {
    setBusy(true)
    setError('')
    try {
      const result = await apiFetch<OtpChallenge>('/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ channel, identifier, purpose }),
      })
      setChallenge(result)
      setCode('')
      setSeconds(secondsUntil(result.resendAfter))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const verify = async (event: FormEvent) => {
    event.preventDefault()
    if (!challenge || !/^\d{6}$/.test(code)) return
    setBusy(true)
    setError('')
    try {
      onVerified(await verifyOtpLogin(challenge.challengeId, code))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  if (!challenge) {
    return <div className="otp-start"><p className="muted">A six-digit code is required. Email delivery uses the configured server provider; reserved demo phones never send SMS.</p>{error ? <div className="form-error-banner">{error}</div> : null}<Button onClick={requestCode} loading={busy}>Send verification code<ArrowRight size={16} /></Button></div>
  }

  return <form onSubmit={verify} className="stack-form">
    {challenge.notice ? <div className="data-notice"><ShieldCheck size={16} /><span>{challenge.notice}{challenge.demoCode ? ` · code ${challenge.demoCode}` : ''}</span></div> : <p className="muted">Verification code sent through {challenge.provider}. It expires at {new Date(challenge.expiresAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}.</p>}
    <Field label="Six-digit OTP" error={error}><input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} required autoFocus /></Field>
    <Button type="submit" loading={busy} disabled={code.length !== 6}>Verify and continue<ArrowRight size={16} /></Button>
    <Button type="button" variant="ghost" onClick={requestCode} disabled={busy || seconds > 0}>{seconds > 0 ? `Resend available in ${seconds}s` : 'Resend code'}</Button>
  </form>
}

export default function Login() {
  const { user, passwordLogin } = useSession()
  const { language, setLanguage } = useUiStore()
  const demo = useDemoAccounts()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password')
  const [channel, setChannel] = useState<'email' | 'phone'>('email')
  const [email, setEmail] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [quickEmail, setQuickEmail] = useState('')

  if (user) return <Navigate to={homeForUser(user)} replace />

  const signIn = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await passwordLogin(email, password)
      navigate(homeForUser(result.user))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const quickLogin = async (accountEmail: string) => {
    if (!demo.data?.password) return
    setQuickEmail(accountEmail)
    setError('')
    try {
      const result = await passwordLogin(accountEmail, demo.data.password)
      navigate(homeForUser(result.user))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setQuickEmail('')
    }
  }

  return <div className="login-page">
    <header className="login-header">
      <Link to="/login" className="brand" aria-label="GramSetu sign in"><Network size={27} /><span><strong>GramSetu</strong><small>ଗ୍ରାମସେତୁ · Odisha</small></span></Link>
      <div className="login-header-actions">
        <span className="login-header-note"><ShieldCheck size={16} />Secure, role-scoped access</span>
        <ThemeToggle />
        <label className="login-language"><Languages size={18} /><span className="sr-only">{translate(language, 'language')}</span><select value={language} onChange={(event) => setLanguage(event.target.value as LanguageCode)} aria-label="Choose another language">{languageOptions.map((option) => <option key={option.code} value={option.code}>{option.nativeName} · {option.englishName}</option>)}</select></label>
      </div>
    </header>
    <main className="login-main">
      <section className="login-story" aria-labelledby="login-story-title">
        <div>
          <span className="login-story-kicker">ODISHA · VILLAGE SERVICE WORKSPACE</span>
          <h1 id="login-story-title">One careful record.<br /><em>Every next step clear.</em></h1>
          <p>Household details, field follow-up and authorised review in one workspace designed around the realities of village service delivery.</p>
        </div>
        <div className="login-story-points">
          <div><strong>From household to follow-up</strong><span>Keep related service work connected to the right record.</span></div>
          <div><strong>Scoped by role and place</strong><span>Each account sees only the work its assignment permits.</span></div>
        </div>
        <div className="login-field-note"><WifiOff size={22} /><div><strong>When the signal drops</strong><p>New writes stay queued on the device. Nothing is presented as server-saved until the server acknowledges it.</p></div></div>
      </section>

      <section className="login-card" aria-labelledby="login-card-title">
        <div className="login-card-heading"><span className="eyebrow">YOUR WORKSPACE</span><h2 id="login-card-title">{mode === 'login' ? 'Welcome back' : 'Request an account'}</h2><p>{mode === 'login' ? 'Sign in with your staff or citizen account.' : 'Create a citizen account or request staff approval.'}</p></div>
        <div className="login-mode-tabs" role="group" aria-label="Account access"><button className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError('') }} aria-pressed={mode === 'login'}>Sign in</button><button className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError('') }} aria-pressed={mode === 'signup'}>Create account</button></div>
        {mode === 'signup' ? <SignUpForm /> : <>
          <SegmentedControl value={loginMethod} onChange={setLoginMethod} label="Sign-in method" options={[{ value: 'password', label: 'Password' }, { value: 'otp', label: 'Email / phone OTP' }]} />
          {loginMethod === 'password' ? <form onSubmit={signIn} className="stack-form"><Field label="Email"><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required /></Field><Field label="Password" error={error}><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></Field><Button type="submit" loading={busy}>Sign in<ArrowRight size={16} /></Button></form> : <div className="stack-form"><SegmentedControl value={channel} onChange={(value) => { setChannel(value); setIdentifier('') }} label="OTP channel" options={[{ value: 'email', label: 'Email' }, { value: 'phone', label: 'Phone' }]} /><Field label={channel === 'email' ? 'Registered email' : 'Registered mobile'}><input type={channel === 'email' ? 'email' : 'tel'} inputMode={channel === 'phone' ? 'numeric' : undefined} value={identifier} onChange={(event) => setIdentifier(channel === 'phone' ? event.target.value.replace(/\D/g, '').slice(0, 10) : event.target.value)} required /></Field>{identifier ? <OtpFlow key={`${channel}-${identifier}`} channel={channel} identifier={identifier} purpose="login" onVerified={(result) => navigate(homeForUser(result.user))} /> : null}</div>}
          {demo.data ? <details className="demo-accounts"><summary><span>Judge & demo access</span><small>{demo.data.accounts.length} seeded roles</small></summary><div className="demo-account-list">{demo.data.accounts.map((account) => <button key={account.role} onClick={() => quickLogin(account.email)} disabled={Boolean(quickEmail)}><span className="demo-account-icon"><UserRound size={17} /></span><span><strong>{roleLabels[account.role]}</strong><small>{account.fullName} · {account.email}</small></span><ArrowRight size={15} /></button>)}</div><p>Shared judge password: <code>{demo.data.password}</code></p></details> : null}
          {demo.isLoading ? <p className="muted">Checking whether demo access is available…</p> : null}
          {error && loginMethod === 'otp' ? <div className="form-error-banner">{error}</div> : null}
        </>}
      </section>
    </main>
    <footer className="login-footer"><span>Demonstration environment · Synthetic records · Not for clinical or operational use</span><span>Privacy-aware by design</span></footer>
  </div>
}

function SignUpForm() {
  const navigate = useNavigate()
  const [channel, setChannel] = useState<'email' | 'phone'>('email')
  const [fullName, setFullName] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('citizen')
  const [location, setLocation] = useState<LocationSelection>({})
  const [locationStatus, setLocationStatus] = useState<LocationQueryStatus>({ loading: true, unavailable: false })
  const [consent, setConsent] = useState(false)
  const [stage, setStage] = useState<'form' | 'verify' | 'done'>('form')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const deepestLevel = role === 'district_officer' ? 'district' : role === 'block_officer' ? 'block' : role === 'panchayat_officer' ? 'gp' : 'village'

  const createAccount = async (event: FormEvent) => {
    event.preventDefault()
    if (locationStatus.unavailable) {
      setError('The location service is unavailable. Retry loading locations before creating an account.')
      return
    }
    if (locationStatus.loading) {
      setError('Wait for the location directory to finish loading before creating an account.')
      return
    }
    const locationCode = location[`${deepestLevel}Code` as keyof LocationSelection]
    if (!locationCode) {
      setError(`Select the ${deepestLevel === 'gp' ? 'Gram Panchayat' : deepestLevel} from the LGD location picker.`)
      return
    }
    if (!consent) {
      setError('Consent is required to create the account and enforce role-scoped services.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await apiFetch('/api/auth/sign-up', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          channel,
          identifier,
          ...(password ? { password } : {}),
          role,
          ...location,
          consentAccepted: true,
        }),
      })
      setStage('verify')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  if (stage === 'done') return <div className="success-state"><CheckCircle2 size={32} /><h2>Contact verified; approval pending</h2><p>Your {roleLabels[role]} request is now visible to the correctly scoped district or state reviewer. You cannot sign in until it is approved.</p><Button variant="secondary" onClick={() => window.location.assign('/login')}>Back to sign in</Button></div>

  if (stage === 'verify') return <div className="stack-form"><div className="data-notice"><ShieldCheck size={16} /><span>Account created with pending status. Verify {identifier} to continue.</span></div><OtpFlow channel={channel} identifier={identifier} purpose="sign_up" onVerified={(result) => { if (result.staffApprovalRequired) setStage('done'); else navigate(homeForUser(result.user)) }} /><Button variant="ghost" onClick={() => setStage('form')}>Change account details</Button></div>

  return <form onSubmit={createAccount} className="stack-form">
    <SegmentedControl value={channel} onChange={(value) => { setChannel(value); setIdentifier('') }} label="Contact method" options={[{ value: 'email', label: 'Email' }, { value: 'phone', label: 'Phone' }]} />
    <Field label="Full name"><input value={fullName} onChange={(event) => setFullName(event.target.value)} minLength={2} maxLength={120} autoComplete="name" required /></Field>
    <Field label={channel === 'email' ? 'Email' : 'Mobile number'} hint={channel === 'phone' ? 'Reserved numbers 9000000001–9000000099 use the labelled demo OTP.' : undefined}><input type={channel === 'email' ? 'email' : 'tel'} inputMode={channel === 'phone' ? 'numeric' : undefined} value={identifier} onChange={(event) => setIdentifier(channel === 'phone' ? event.target.value.replace(/\D/g, '').slice(0, 10) : event.target.value)} autoComplete={channel === 'email' ? 'email' : 'tel'} required /></Field>
    <Field label="Password for future sign-ins" hint="Optional · at least 10 characters"><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={password ? 10 : undefined} maxLength={128} autoComplete="new-password" /></Field>
    <Field label="Account type"><select value={role} onChange={(event) => { setRole(event.target.value as Role); setLocation({}) }}>{Object.entries(roleLabels).filter(([value]) => value !== 'super_admin').map(([value, label]) => <option key={value} value={value}>{label}{value === 'citizen' ? ' · activates after OTP' : ' · approval required'}</option>)}</select></Field>
    <LocationPicker value={location} onChange={setLocation} deepestLevel={deepestLevel} onStatusChange={setLocationStatus} />
    {locationStatus.unavailable ? <div className="form-error-banner" role="alert">Account creation is paused until the location directory is available. Use Retry above; your other entries will stay on this page.</div> : null}
    <label className="check-field"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required /><span>I consent to account creation, contact verification, role and location scoping, and the services I request. Purpose limitation applies under the DPDP Act 2023.</span></label>
    {error ? <div className="form-error-banner">{error}</div> : null}
    <Button type="submit" loading={busy} disabled={locationStatus.loading || locationStatus.unavailable}>Create {role === 'citizen' ? 'citizen account' : 'staff approval request'}<ArrowRight size={16} /></Button>
  </form>
}
