import { assessWater } from '../lib/health'
import type {
  AlertItem,
  AppData,
  DomainEventType,
  ModuleKey,
  Severity,
  TimelineEvent,
  WaterReadings,
} from '../types'

export interface EventInput {
  householdId?: string
  type: DomainEventType
  module: ModuleKey | 'support' | 'admin'
  title: string
  detail: string
  severity: Severity
  linkedRecordIds?: string[]
  idempotencyKey?: string
  actor?: string
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

export function appendEvent(state: AppData, input: EventInput): AppData {
  const idempotencyKey = input.idempotencyKey ?? makeId('event-key')
  if (state.events.some((event) => event.idempotencyKey === idempotencyKey)) return state

  const event: TimelineEvent = {
    id: makeId('evt'),
    householdId: input.householdId,
    type: input.type,
    module: input.module,
    title: input.title,
    detail: input.detail,
    occurredAt: new Date().toISOString(),
    actor: input.actor ?? 'Demo field worker',
    severity: input.severity,
    linkedRecordIds: input.linkedRecordIds ?? [],
    idempotencyKey,
  }

  const generatedAlerts: AlertItem[] = []
  if (input.severity === 'urgent' || input.severity === 'attention') {
    generatedAlerts.push({
      id: makeId('alert'),
      householdId: input.householdId,
      title: input.title,
      detail: input.detail,
      module: input.module,
      severity: input.severity,
      createdAt: event.occurredAt,
      read: false,
      channel: input.type === 'WaterTestFailed' || input.type === 'PregnancyRegistered' ? 'SMS demo' : 'in-app',
    })
  }

  if (input.type === 'ChildClassifiedSAM') {
    generatedAlerts.push({
      id: makeId('alert'),
      householdId: input.householdId,
      title: 'SAM referral added to ASHA visit list',
      detail: 'Nutrition and disaster records are now linked for follow-up.',
      module: 'nutrition',
      severity: 'urgent',
      createdAt: event.occurredAt,
      read: false,
      channel: 'in-app',
    })
  }

  return {
    ...state,
    events: [event, ...state.events],
    alerts: [...generatedAlerts, ...state.alerts],
    outbox: [{
      id: makeId('outbox'),
      event,
      status: 'queued',
      attempts: 0,
      createdAt: event.occurredAt,
    }, ...state.outbox],
    audit: [{
      id: makeId('audit'),
      actor: event.actor,
      action: `Event · ${event.type}`,
      target: event.title,
      location: 'Odisha',
      createdAt: event.occurredAt,
    }, ...state.audit],
  }
}

export function applyWaterTest(state: AppData, sourceId: string, readings: WaterReadings): AppData {
  const source = state.waterSources.find((item) => item.id === sourceId)
  if (!source) return state
  const failures = assessWater(readings)
  let next: AppData = {
    ...state,
    waterSources: state.waterSources.map((item) =>
      item.id === sourceId
        ? { ...item, readings, status: failures.length ? 'unsafe' : 'safe', lastTested: new Date().toISOString() }
        : item,
    ),
  }
  const readingKey = `${readings.ph}-${readings.tds}-${readings.fluoride}-${readings.arsenic}-${readings.iron}-${readings.ecoli}`
  if (!failures.length) {
    return appendEvent(next, {
      type: 'WaterTestPassed',
      module: 'water',
      title: `Water source cleared · ${source.name}`,
      detail: 'All demo BIS screening checks passed. No household alert was required.',
      severity: 'ok',
      linkedRecordIds: [sourceId],
      idempotencyKey: `water-pass-${sourceId}-${readingKey}`,
    })
  }
  const affected = state.households.filter((household) => source.linkedHouseholdIds.includes(household.id))
  affected.forEach((household) => {
    next = appendEvent(next, {
      householdId: household.id,
      type: 'WaterTestFailed',
      module: 'water',
      title: `Unsafe water alert · ${source.name}`,
      detail: `${failures.join(', ')} outside demo screening limits. ${affected.length} linked households notified by in-app and mock SMS; no manual list entry required.`,
      severity: 'urgent',
      linkedRecordIds: [sourceId],
      idempotencyKey: `water-fail-${sourceId}-${household.id}-${readingKey}`,
    })
  })
  return next
}
