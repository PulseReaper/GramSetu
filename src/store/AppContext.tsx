import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import { accountForRole, demoAccounts } from '../data/accounts'
import { createSeedData } from '../data/seed'
import { getLanguage, type LanguageCode } from '../i18n'
import { appendEvent, applyWaterTest, type EventInput } from './eventEngine'
import type {
  AppData,
  Complaint,
  DemoAccount,
  Household,
  NutritionRecord,
  PregnancyRecord,
  Role,
  SupportTicket,
  TelemedicineCase,
  WaterReadings,
} from '../types'

const STORAGE_KEY = 'gramsetu-demo-data-v1'
const SESSION_KEY = 'gramsetu-demo-session-v1'
const LANGUAGE_KEY = 'gramsetu-language-v1'

interface NewHouseholdInput {
  headName: string
  phone: string
  village: string
  block: string
  gp: string
  waterSourceId?: string
}

interface NewTicketInput {
  category: string
  description: string
  page: string
}

interface AppContextValue {
  data: AppData
  account: DemoAccount | null
  activeRole: Role
  viewAsRole: Role | null
  language: LanguageCode
  effectiveOnline: boolean
  demoOffline: boolean
  pendingSync: number
  login: (email: string, password?: string) => boolean
  loginAsRole: (role: Role) => void
  logout: () => void
  setLanguage: (language: LanguageCode) => void
  setViewAsRole: (role: Role | null) => void
  setDemoOffline: (offline: boolean) => void
  syncNow: () => void
  publishEvent: (input: EventInput) => void
  addHousehold: (input: NewHouseholdInput) => string
  registerPregnancy: (householdId: string, memberId: string, record: PregnancyRecord) => void
  recordNutrition: (householdId: string, memberId: string, record: NutritionRecord) => void
  recordWaterTest: (sourceId: string, readings: WaterReadings) => void
  addTelemedicineCase: (input: Omit<TelemedicineCase, 'id' | 'createdAt' | 'status'>) => void
  replyTelemedicineCase: (caseId: string, reply: string) => void
  addComplaint: (input: Pick<Complaint, 'category' | 'description' | 'village' | 'householdId' | 'photoName'>) => void
  resolveComplaint: (complaintId: string, resolutionPhotoName?: string) => void
  addSupportTicket: (input: NewTicketInput) => void
  resolveTicket: (ticketId: string) => void
  markAlertRead: (alertId: string) => void
  resetDemo: () => void
}

const AppContext = createContext<AppContextValue | null>(null)

function loadData(): AppData {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) return JSON.parse(stored) as AppData
  } catch {
    // A fresh in-memory seed keeps the demo usable if browser storage is unavailable.
  }
  return createSeedData()
}

interface DemoSession {
  email: string
  expiresAt: number
}

function loadAccount(): DemoAccount | null {
  try {
    const stored = localStorage.getItem(SESSION_KEY)
    if (!stored || stored === 'null') return null
    const parsed = JSON.parse(stored) as Partial<DemoSession> & { role?: Role }
    if (parsed.expiresAt !== undefined && parsed.expiresAt <= Date.now()) return null
    // Older demo sessions stored the full account; only the email is trusted as a lookup key.
    const email = typeof parsed.email === 'string' ? parsed.email : ''
    return demoAccounts.find((item) => item.email === email) ?? null
  } catch {
    return null
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function auditFor(actor: string, action: string, target: string, location = 'Odisha') {
  return {
    id: makeId('audit'),
    actor,
    action,
    target,
    location,
    createdAt: new Date().toISOString(),
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(loadData)
  const [account, setAccount] = useState<DemoAccount | null>(loadAccount)
  const [viewAsRole, setViewAsRoleState] = useState<Role | null>(null)
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    return (localStorage.getItem(LANGUAGE_KEY) as LanguageCode | null) ?? 'or'
  })
  const [browserOnline, setBrowserOnline] = useState(() => navigator.onLine)
  const [demoOffline, setDemoOffline] = useState(false)
  const effectiveOnline = browserOnline && !demoOffline
  const activeRole = viewAsRole ?? account?.role ?? 'citizen'

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      // Storage limits do not interrupt field entry in this demo.
    }
  }, [data])

  useEffect(() => {
    try {
      const session: DemoSession | null = account
        ? { email: account.email, expiresAt: Date.now() + 8 * 60 * 60 * 1000 }
        : null
      localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    } catch {
      // The explicit demo sign-in remains usable when browser storage is unavailable.
    }
  }, [account])

  useEffect(() => {
    try {
      localStorage.setItem(LANGUAGE_KEY, language)
    } catch {
      // Language selection still applies for the current page session.
    }
    document.documentElement.lang = language
    document.documentElement.dir = getLanguage(language).rtl ? 'rtl' : 'ltr'
  }, [language])

  useEffect(() => {
    const online = () => setBrowserOnline(true)
    const offline = () => setBrowserOnline(false)
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [])

  useEffect(() => {
    if (!effectiveOnline || !data.outbox.some((item) => item.status === 'queued')) return
    const timer = window.setTimeout(() => {
      setData((current) => ({
        ...current,
        outbox: current.outbox.map((item) =>
          item.status === 'queued' ? { ...item, status: 'delivered', attempts: item.attempts + 1 } : item,
        ),
      }))
    }, 1400)
    return () => window.clearTimeout(timer)
  }, [effectiveOnline, data.outbox])

  const login = useCallback((email: string, password?: string) => {
    const found = demoAccounts.find((item) => item.email.toLowerCase() === email.trim().toLowerCase())
    if (!found || (password !== undefined && password !== found.password)) return false
    setAccount(found)
    setViewAsRoleState(null)
    setData((current) => ({ ...current, audit: [auditFor(found.name, 'Login', found.role, found.location), ...current.audit] }))
    return true
  }, [])

  const loginAsRole = useCallback((role: Role) => {
    const next = accountForRole(role)
    setAccount(next)
    setViewAsRoleState(null)
    setData((current) => ({ ...current, audit: [auditFor(next.name, 'Demo login', role, next.location), ...current.audit] }))
  }, [])

  const logout = useCallback(() => {
    setAccount(null)
    setViewAsRoleState(null)
  }, [])

  const setLanguage = useCallback((next: LanguageCode) => setLanguageState(next), [])
  const setViewAsRole = useCallback((role: Role | null) => setViewAsRoleState(role), [])

  const publishEvent = useCallback((input: EventInput) => {
    setData((current) => appendEvent(current, input))
  }, [])

  const syncNow = useCallback(() => {
    if (!effectiveOnline) {
      toast.error('Still offline. Entries remain safely queued on this device.')
      return
    }
    setData((current) => ({
      ...current,
      outbox: current.outbox.map((item) =>
        item.status === 'queued' || item.status === 'failed'
          ? { ...item, status: 'delivered', attempts: item.attempts + 1 }
          : item,
      ),
    }))
    toast.success('Demo outbox synced. Idempotency keys prevent duplicate events.')
  }, [effectiveOnline])

  const addHousehold = useCallback((input: NewHouseholdInput) => {
    const id = makeId('hh')
    const number = String(Date.now()).slice(-6)
    const household: Household = {
      id,
      code: `OD-KH-DEMO-${number}`,
      headName: input.headName,
      phone: input.phone,
      language: 'Odia',
      location: {
        stateCode: '21',
        districtCode: '362',
        district: 'Khordha',
        blockCode: `DEMO-B-${input.block.toUpperCase().replaceAll(' ', '-')}`,
        block: input.block,
        gpCode: `DEMO-GP-${input.gp.toUpperCase().replaceAll(' ', '-')}`,
        gp: input.gp,
        villageCode: `DEMO-V-${input.village.toUpperCase().replaceAll(' ', '-')}`,
        village: input.village,
      },
      members: [
        {
          id: makeId('member'),
          name: input.headName,
          age: 35,
          sex: 'other',
          relation: 'Head of household',
          vulnerabilities: [],
          skills: [],
        },
      ],
      waterSourceIds: input.waterSourceId ? [input.waterSourceId] : [],
      coordinates: [85.68, 20.16],
      updatedAt: new Date().toISOString(),
    }
    setData((current) => {
      let next: AppData = {
        ...current,
        households: [household, ...current.households],
        waterSources: current.waterSources.map((source) =>
          source.id === input.waterSourceId
            ? { ...source, linkedHouseholdIds: [...source.linkedHouseholdIds, id] }
            : source,
        ),
      }
      next = appendEvent(next, {
        householdId: id,
        type: 'HouseholdRegistered',
        module: 'admin',
        title: `Household registered · ${input.headName}`,
        detail: `${input.village}, ${input.gp} GP · shared record created`,
        severity: 'ok',
        actor: 'ASHA demo',
      })
      return next
    })
    return id
  }, [])

  const registerPregnancy = useCallback((householdId: string, memberId: string, record: PregnancyRecord) => {
    setData((current) => {
      let next: AppData = {
        ...current,
        households: current.households.map((household) =>
          household.id === householdId
            ? {
                ...household,
                updatedAt: new Date().toISOString(),
                members: household.members.map((member) =>
                  member.id === memberId
                    ? {
                        ...member,
                        pregnancy: record,
                        vulnerabilities: Array.from(
                          new Set([...member.vulnerabilities, record.highRisk ? 'High-risk pregnancy' : 'Pregnancy']),
                        ),
                      }
                    : member,
                ),
              }
            : household,
        ),
      }
      const member = next.households.find((item) => item.id === householdId)?.members.find((item) => item.id === memberId)
      next = appendEvent(next, {
        householdId,
        type: 'PregnancyRegistered',
        module: 'maternal',
        title: `${record.highRisk ? 'High-risk pregnancy' : 'Pregnancy'} registered · ${member?.name ?? 'Household member'}`,
        detail: `${record.reasons.join('; ') || 'Routine ANC schedule created'}. Family reminder contact: ${record.familyContact}. Automatically added to disaster vulnerability list.`,
        severity: record.highRisk ? 'urgent' : 'attention',
        linkedRecordIds: [memberId],
        idempotencyKey: `pregnancy-${householdId}-${memberId}-${record.lmp}`,
      })
      return next
    })
  }, [])

  const recordNutrition = useCallback((householdId: string, memberId: string, record: NutritionRecord) => {
    setData((current) => {
      let next: AppData = {
        ...current,
        households: current.households.map((household) =>
          household.id === householdId
            ? {
                ...household,
                members: household.members.map((member) =>
                  member.id === memberId
                    ? {
                        ...member,
                        nutrition: record,
                        vulnerabilities: record.status === 'Normal'
                          ? member.vulnerabilities.filter((item) => item !== 'SAM' && item !== 'MAM')
                          : Array.from(new Set([...member.vulnerabilities, record.status])),
                      }
                    : member,
                ),
              }
            : household,
        ),
      }
      if (record.status !== 'Normal') {
        const member = next.households.find((item) => item.id === householdId)?.members.find((item) => item.id === memberId)
        next = appendEvent(next, {
          householdId,
          type: record.status === 'SAM' ? 'ChildClassifiedSAM' : 'ChildClassifiedMAM',
          module: 'nutrition',
          title: `${record.status} screening recorded · ${member?.name ?? 'Child'}`,
          detail: `MUAC ${record.muacCm} cm · ${record.status === 'SAM' ? 'Referral and ASHA follow-up created automatically.' : 'Growth monitoring scheduled.'} Screening support, not a diagnosis.`,
          severity: record.status === 'SAM' ? 'urgent' : 'attention',
          linkedRecordIds: [memberId],
          idempotencyKey: `nutrition-${householdId}-${memberId}-${record.status}-${record.muacCm}-${record.weightKg}-${record.heightCm}`,
        })
      }
      return next
    })
  }, [])

  const recordWaterTest = useCallback((sourceId: string, readings: WaterReadings) => {
    setData((current) => applyWaterTest(current, sourceId, readings))
  }, [])

  const addTelemedicineCase = useCallback((input: Omit<TelemedicineCase, 'id' | 'createdAt' | 'status'>) => {
    const id = makeId('case')
    setData((current) => {
      const item: TelemedicineCase = { ...input, id, createdAt: new Date().toISOString(), status: 'Awaiting doctor' }
      const next = { ...current, telemedicineCases: [item, ...current.telemedicineCases] }
      return appendEvent(next, {
        householdId: input.householdId,
        type: 'TelemedicinePacketSent',
        module: 'telemed',
        title: 'Store-and-forward case packet queued',
        detail: `${input.chiefComplaint} · Vitals: ${input.vitals}. Doctor can respond without a live call.`,
        severity: 'attention',
        linkedRecordIds: [id],
      })
    })
  }, [])

  const replyTelemedicineCase = useCallback((caseId: string, reply: string) => {
    setData((current) => ({
      ...current,
      telemedicineCases: current.telemedicineCases.map((item) =>
        item.id === caseId ? { ...item, status: 'Advice received', doctorReply: reply } : item,
      ),
      audit: [auditFor('Dr. Ananya Mohanty', 'Telemedicine reply', caseId), ...current.audit],
    }))
  }, [])

  const addComplaint = useCallback((input: Pick<Complaint, 'category' | 'description' | 'village' | 'householdId' | 'photoName'>) => {
    const id = makeId('complaint')
    setData((current) => {
      const complaint: Complaint = {
        ...input,
        id,
        status: 'Open',
        slaHours: 48,
        createdAt: new Date().toISOString(),
      }
      const next = { ...current, complaints: [complaint, ...current.complaints] }
      return appendEvent(next, {
        householdId: input.householdId,
        type: 'ComplaintFiled',
        module: 'sanitation',
        title: `${input.category} complaint filed`,
        detail: `${input.description} · ${input.village} · 48-hour panchayat SLA started.`,
        severity: 'attention',
        linkedRecordIds: [id],
      })
    })
  }, [])

  const resolveComplaint = useCallback((complaintId: string, resolutionPhotoName?: string) => {
    setData((current) => ({
      ...current,
      complaints: current.complaints.map((item) =>
        item.id === complaintId ? { ...item, status: 'Resolved', resolutionPhotoName } : item,
      ),
      audit: [auditFor('Panchayat demo', 'Complaint resolved', complaintId), ...current.audit],
    }))
  }, [])

  const addSupportTicket = useCallback((input: NewTicketInput) => {
    const id = makeId('ticket')
    setData((current) => {
      const ticket: SupportTicket = {
        ...input,
        id,
        status: 'Open',
        requester: account?.name ?? 'Demo user',
        createdAt: new Date().toISOString(),
      }
      const next = { ...current, tickets: [ticket, ...current.tickets] }
      return appendEvent(next, {
        type: 'SupportTicketCreated',
        module: 'support',
        title: `Support ticket · ${input.category}`,
        detail: `${input.description} · Device/page metadata attached automatically.`,
        severity: 'info',
        linkedRecordIds: [id],
        actor: account?.name ?? 'Demo user',
      })
    })
  }, [account?.name])

  const resolveTicket = useCallback((ticketId: string) => {
    setData((current) => ({
      ...current,
      tickets: current.tickets.map((item) => item.id === ticketId ? { ...item, status: 'Resolved' } : item),
      audit: [auditFor('Support admin', 'Ticket resolved', ticketId), ...current.audit],
    }))
  }, [])

  const markAlertRead = useCallback((alertId: string) => {
    setData((current) => ({
      ...current,
      alerts: current.alerts.map((item) => item.id === alertId ? { ...item, read: true } : item),
    }))
  }, [])

  const resetDemo = useCallback(() => {
    const fresh = createSeedData()
    setData(fresh)
    setViewAsRoleState(null)
    toast.success('Demo records restored to the original seed.')
  }, [])

  const value = useMemo<AppContextValue>(() => ({
    data,
    account,
    activeRole,
    viewAsRole,
    language,
    effectiveOnline,
    demoOffline,
    pendingSync: data.outbox.filter((item) => item.status === 'queued' || item.status === 'failed').length,
    login,
    loginAsRole,
    logout,
    setLanguage,
    setViewAsRole,
    setDemoOffline,
    syncNow,
    publishEvent,
    addHousehold,
    registerPregnancy,
    recordNutrition,
    recordWaterTest,
    addTelemedicineCase,
    replyTelemedicineCase,
    addComplaint,
    resolveComplaint,
    addSupportTicket,
    resolveTicket,
    markAlertRead,
    resetDemo,
  }), [
    data, account, activeRole, viewAsRole, language, effectiveOnline, demoOffline,
    login, loginAsRole, logout, setLanguage, setViewAsRole, syncNow, publishEvent,
    addHousehold, registerPregnancy, recordNutrition, recordWaterTest,
    addTelemedicineCase, replyTelemedicineCase, addComplaint, resolveComplaint,
    addSupportTicket, resolveTicket, markAlertRead, resetDemo,
  ])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}
