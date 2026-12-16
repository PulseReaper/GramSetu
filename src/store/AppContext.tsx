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
import { createSeedData } from '../data/seed'
import { getLanguage, type LanguageCode } from '../i18n'
import { useSession } from '../modules/auth/session'
import { useUiStore } from './ui'
import { appendEvent, applyWaterTest, type EventInput } from './eventEngine'
import type {
  AppData,
  Complaint,
  DemoAccount,
  NutritionRecord,
  PregnancyRecord,
  Role,
  SupportTicket,
  TelemedicineCase,
  WaterReadings,
} from '../types'

interface NewTicketInput {
  category: string
  description: string
  page: string
}

interface AppContextValue {
  data: AppData
  account: DemoAccount | null
  activeRole: Role
  language: LanguageCode
  effectiveOnline: boolean
  demoOffline: boolean
  pendingSync: number
  setLanguage: (language: LanguageCode) => void
  setDemoOffline: (offline: boolean) => void
  syncNow: () => void
  publishEvent: (input: EventInput) => void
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
}

const AppContext = createContext<AppContextValue | null>(null)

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
  const [data, setData] = useState<AppData>(createSeedData)
  const { user } = useSession()
  const language = useUiStore((state) => state.language)
  const demoOffline = useUiStore((state) => state.demoOffline)
  const setLanguageStore = useUiStore((state) => state.setLanguage)
  const setDemoOfflineStore = useUiStore((state) => state.setDemoOffline)
  const account = useMemo<DemoAccount | null>(() => user ? {
    role: user.role,
    name: user.fullName ?? user.email ?? 'GramSetu user',
    email: user.email ?? '',
    password: '',
    location: user.villageCode ?? user.gpCode ?? user.blockCode ?? user.districtCode ?? 'Odisha',
  } : null, [user])
  const [browserOnline, setBrowserOnline] = useState(() => navigator.onLine)
  const effectiveOnline = browserOnline && !demoOffline
  const activeRole = account?.role ?? 'citizen'

  useEffect(() => {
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

  const setLanguage = useCallback((next: LanguageCode) => setLanguageStore(next), [setLanguageStore])
  const setDemoOffline = useCallback((offline: boolean) => setDemoOfflineStore(offline), [setDemoOfflineStore])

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

  const value = useMemo<AppContextValue>(() => ({
    data,
    account,
    activeRole,
    language,
    effectiveOnline,
    demoOffline,
    pendingSync: data.outbox.filter((item) => item.status === 'queued' || item.status === 'failed').length,
    setLanguage,
    setDemoOffline,
    syncNow,
    publishEvent,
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
  }), [
    data, account, activeRole, language, effectiveOnline, demoOffline,
    setLanguage, setDemoOffline, syncNow, publishEvent,
    registerPregnancy, recordNutrition, recordWaterTest,
    addTelemedicineCase, replyTelemedicineCase, addComplaint, resolveComplaint,
    addSupportTicket, resolveTicket, markAlertRead,
  ])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}
