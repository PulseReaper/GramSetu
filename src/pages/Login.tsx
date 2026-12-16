import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowRight, CheckCircle2, Languages, LockKeyhole, Network, Phone, ShieldCheck, UserRound } from 'lucide-react'
import { Button, Field, SegmentedControl } from '../components/ui'
import { demoAccounts, roleLabels } from '../data/accounts'
import { languageOptions, translate, type LanguageCode } from '../i18n'
import { useApp } from '../store/AppContext'
import type { Role } from '../types'

const DEMO_ACCOUNTS_ENABLED = import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS !== 'false'

export default function Login() {
  const { language, setLanguage, login, loginAsRole } = useApp()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [failedAttempts, setFailedAttempts] = useState(0)
  const [lockedUntil, setLockedUntil] = useState(0)
  const [signupMethod, setSignupMethod] = useState<'phone' | 'email'>('phone')
  const [phone, setPhone] = useState('')
  const [signupEmail, setSignupEmail] = useState('')
  const [signupPassword, setSignupPassword] = useState('')
  const [role, setRole] = useState<Role>('citizen')
  const [location, setLocation] = useState('Khordha · Jatni · Chhanaghar')
  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [signupDone, setSignupDone] = useState(false)

  const signIn = (event: FormEvent) => {
    event.preventDefault()
    if (Date.now() < lockedUntil) {
      setError('Too many failed demo sign-in attempts. Wait 30 seconds, or use a one-click demo account.')
      return
    }
    if (!login(email, password)) {
      const attempts = failedAttempts + 1
      if (attempts >= 5) {
        setFailedAttempts(0)
        setLockedUntil(Date.now() + 30_000)
        setError('Too many failed demo sign-in attempts. Try again in 30 seconds. Production rate limits must be enforced by the server.')
      } else {
        setFailedAttempts(attempts)
        setError(`Email or password does not match a demo account. ${5 - attempts} attempts remain before a short demo cooldown.`)
      }
      return
    }
    setFailedAttempts(0)
    setLockedUntil(0)
    setError('')
    navigate('/dashboard')
  }

  const signUp = (event: FormEvent) => {
    event.preventDefault()
    if (signupMethod === 'phone' && !/^[6-9]\d{9}$/.test(phone)) { setError('Enter a valid 10-digit Indian mobile number.'); return }
    if (signupMethod === 'email' && (!signupEmail.includes('@') || signupPassword.length < 8)) { setError('Use a valid email and a password of at least 8 characters.'); return }
    if (signupMethod === 'phone' && (!otpSent || otp !== '246810')) { setOtpSent(true); setError('Demo OTP sent: 246810. Enter it to continue.'); return }
    setError('')
    if (role === 'citizen') { loginAsRole('citizen'); navigate('/dashboard'); return }
    localStorage.setItem('gramsetu-pending-signup', JSON.stringify({ name: 'New staff applicant', email: signupEmail || `${phone}@phone.demo`, role, location }))
    setSignupDone(true)
  }

  return <div className="login-page">
    <header className="login-header"><Link to="/dashboard" className="brand"><Network size={27} /><span><strong>GramSetu</strong><small>ଗ୍ରାମସେତୁ · Odisha</small></span></Link><div className="login-header-note"><ShieldCheck size={16} />KIIT 4th Hackathon 2027 · Track 1</div></header>
    <main className="login-main">
      <section className="login-story"><span className="eyebrow">VIKSIT BHARAT 2047 · HEALTHY & EMPOWERED VILLAGES</span><h1>Every village record.<br />One connected platform.</h1><p>Health, water, nutrition, safety and disaster readiness linked through a single household record—built for offline ASHA workflows and Odisha-scale administration.</p><div className="login-proof"><div><strong>30</strong><span>LGD-coded districts</span></div><div><strong>60</strong><span>detailed households</span></div><div><strong>10</strong><span>linked service modules</span></div></div><div className="login-event-demo"><span>WATER TEST FAILED</span><i>→</i><span>12 LINKED HOUSEHOLDS</span><i>→</i><span>ALERT + TIMELINE</span></div></section>
      <section className="login-card">
        <div className="language-onboarding"><div><Languages size={20} /><span><strong>{translate(language, 'language')}</strong><small>Odia is the Odisha default · change anytime</small></span></div><div className="language-quick-grid">{languageOptions.slice(0, 6).map((option) => <button key={option.code} className={language === option.code ? 'active' : ''} onClick={() => setLanguage(option.code)}><strong>{option.nativeName}</strong><span>{option.englishName}</span></button>)}</div><select value={language} onChange={(event) => setLanguage(event.target.value as LanguageCode)} aria-label="Choose another language">{languageOptions.map((option) => <option key={option.code} value={option.code}>{option.nativeName} · {option.englishName}</option>)}</select></div>
        <div className="login-mode-tabs"><button className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError('') }}>Sign in</button><button className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError(''); setSignupDone(false) }}>Create account</button></div>
        {mode === 'login' ? <>
          <form onSubmit={signIn} className="stack-form"><Field label="Email"><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required /></Field><Field label="Password" error={error}><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></Field><Button type="submit">Sign in to demo workspace<ArrowRight size={16} /></Button></form>
          {DEMO_ACCOUNTS_ENABLED ? <div className="demo-accounts"><div className="demo-accounts-title"><span>Demo accounts</span><small>One-click sign-in · production panel can be disabled</small></div><div>{demoAccounts.map((account) => <button key={account.role} onClick={() => { loginAsRole(account.role); navigate('/dashboard') }}><span className="demo-account-icon"><UserRound size={17} /></span><span><strong>{roleLabels[account.role]}</strong><small>{account.email}</small></span><ArrowRight size={15} /></button>)}</div><p>Shared password for all demo accounts: <code>Demo@123</code></p></div> : null}
        </> : signupDone ? <div className="success-state"><CheckCircle2 size={32} /><h2>Approval request queued</h2><p>A {roleLabels[role]} account at {location} requires approval from the district officer or state admin. Citizens activate immediately.</p><Button variant="secondary" onClick={() => { setMode('login'); setSignupDone(false) }}>Back to sign in</Button></div> : <form onSubmit={signUp} className="stack-form"><SegmentedControl value={signupMethod} onChange={setSignupMethod} label="Sign-up method" options={[{ value: 'phone', label: 'Phone + OTP' }, { value: 'email', label: 'Email + password' }]} />{signupMethod === 'phone' ? <><Field label="Mobile number"><div className="input-with-icon"><Phone size={16} /><input inputMode="numeric" maxLength={10} value={phone} onChange={(event) => { setPhone(event.target.value.replace(/\D/g, '')); setOtpSent(false) }} placeholder="10-digit mobile" /></div></Field>{otpSent ? <Field label="Demo OTP" hint="Use 246810"><input inputMode="numeric" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))} /></Field> : null}</> : <><Field label="Email"><input type="email" value={signupEmail} onChange={(event) => setSignupEmail(event.target.value)} /></Field><Field label="Password" hint="At least 8 characters"><input type="password" value={signupPassword} onChange={(event) => setSignupPassword(event.target.value)} /></Field></>}<Field label="Role"><select value={role} onChange={(event) => setRole(event.target.value as Role)}>{Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field><Field label="Location"><select value={location} onChange={(event) => setLocation(event.target.value)}><option>Khordha · Jatni · Chhanaghar</option><option>Khordha · Balipatna · Balipatna</option><option>Khordha · Begunia · Begunia</option><option>Odisha · State</option></select></Field>{error ? <div className="form-error-banner">{error}</div> : null}<Button type="submit">{signupMethod === 'phone' && !otpSent ? 'Send demo OTP' : role === 'citizen' ? 'Create citizen account' : 'Submit for approval'}<ArrowRight size={16} /></Button><div className="privacy-note"><LockKeyhole size={15} />Demo only: no real OTP is sent and no password leaves this browser.</div></form>}
      </section>
    </main>
    <footer className="login-footer">Synthetic demonstration data · Not for clinical or operational use <Link to="/about">Architecture & demo boundaries</Link></footer>
  </div>
}
