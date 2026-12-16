import { describe, expect, it } from 'vitest'
import { createSeedData } from '../data/seed'
import type { AppData, WaterReadings } from '../types'
import { appendEvent, applyWaterTest } from './eventEngine'

const safeReadings: WaterReadings = { ph: 7.1, tds: 420, fluoride: 0.6, arsenic: 0.004, iron: 0.3, ecoli: 0 }
const unsafeReadings: WaterReadings = { ph: 7.1, tds: 420, fluoride: 2.4, arsenic: 0.004, iron: 0.3, ecoli: 4 }

function emptyOperationalState(): AppData {
  return { ...createSeedData(), events: [], alerts: [], outbox: [], audit: [] }
}

describe('transactional event outbox', () => {
  it('creates one timeline event, outbox entry and audit entry', () => {
    const state = emptyOperationalState()
    const next = appendEvent(state, {
      type: 'ReferralCreated', module: 'health', title: 'Referral created', detail: 'PHC referral', severity: 'attention', idempotencyKey: 'referral-1',
    })
    expect(next.events).toHaveLength(1)
    expect(next.outbox).toHaveLength(1)
    expect(next.outbox[0]?.status).toBe('queued')
    expect(next.outbox[0]?.event.id).toBe(next.events[0]?.id)
    expect(next.audit).toHaveLength(1)
    expect(next.alerts).toHaveLength(1)
  })

  it('is idempotent when the same event key is delivered twice', () => {
    const state = emptyOperationalState()
    const input = {
      type: 'DisasterAlertIssued' as const, module: 'disaster' as const, title: 'Cyclone alert', detail: 'Shelter ready', severity: 'urgent' as const, idempotencyKey: 'disaster-1',
    }
    const once = appendEvent(state, input)
    const twice = appendEvent(once, input)
    expect(twice).toBe(once)
    expect(twice.events).toHaveLength(1)
    expect(twice.outbox).toHaveLength(1)
    expect(twice.alerts).toHaveLength(1)
    expect(twice.audit).toHaveLength(1)
  })

  it('adds SAM screening to the ASHA follow-up alert queue', () => {
    const next = appendEvent(emptyOperationalState(), {
      type: 'ChildClassifiedSAM', module: 'nutrition', title: 'SAM screening recorded', detail: 'MUAC 10.9 cm', severity: 'urgent', idempotencyKey: 'sam-1', householdId: 'hh-test',
    })
    expect(next.alerts).toHaveLength(2)
    expect(next.alerts.some((alert) => alert.title.includes('ASHA'))).toBe(true)
    expect(next.alerts.every((alert) => alert.householdId === 'hh-test')).toBe(true)
  })
})

describe('water-test subscribers', () => {
  it('fans a failed test out only to households linked to the source', () => {
    const state = emptyOperationalState()
    const source = state.waterSources[0]!
    const next = applyWaterTest(state, source.id, unsafeReadings)
    expect(next.events).toHaveLength(source.linkedHouseholdIds.length)
    expect(next.outbox).toHaveLength(source.linkedHouseholdIds.length)
    expect(next.alerts).toHaveLength(source.linkedHouseholdIds.length)
    expect(new Set(next.events.map((event) => event.householdId))).toEqual(new Set(source.linkedHouseholdIds))
    expect(next.events.every((event) => event.type === 'WaterTestFailed')).toBe(true)
    expect(next.waterSources.find((item) => item.id === source.id)?.status).toBe('unsafe')
  })

  it('does not duplicate targeted alerts when a reading packet is retried', () => {
    const state = emptyOperationalState()
    const source = state.waterSources[0]!
    const once = applyWaterTest(state, source.id, unsafeReadings)
    const twice = applyWaterTest(once, source.id, unsafeReadings)
    expect(twice.events).toHaveLength(once.events.length)
    expect(twice.alerts).toHaveLength(once.alerts.length)
    expect(twice.outbox).toHaveLength(once.outbox.length)
    expect(new Set(twice.events.map((event) => event.idempotencyKey)).size).toBe(twice.events.length)
  })

  it('records a passing result as WaterTestPassed without failure alerts', () => {
    const state = emptyOperationalState()
    const source = state.waterSources[0]!
    const next = applyWaterTest(state, source.id, safeReadings)
    expect(next.events).toHaveLength(1)
    expect(next.events[0]?.type).toBe('WaterTestPassed')
    expect(next.events[0]?.severity).toBe('ok')
    expect(next.alerts).toHaveLength(0)
    expect(next.waterSources.find((item) => item.id === source.id)?.status).toBe('safe')
  })
})
