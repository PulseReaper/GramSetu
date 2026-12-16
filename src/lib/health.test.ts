import { describe, it, expect } from 'vitest'
import {
  calculateEdd,
  calculateGaWeeks,
  assessPregnancy,
  assessWater,
  classifyNutrition,
  calculateReadiness,
} from './health'

describe('calculateEdd', () => {
  it('returns EDD 280 days after LMP', () => {
    expect(calculateEdd('2026-01-01')).toBe('2026-10-08')
  })

  it('handles leap year correctly', () => {
    expect(calculateEdd('2024-02-29')).toBe('2024-12-05')
  })

  it('throws on invalid date', () => {
    expect(() => calculateEdd('not-a-date')).toThrow('Invalid LMP date')
  })

  it('works for a mid-year date', () => {
    expect(calculateEdd('2026-06-15')).toBe('2027-03-22')
  })
})

describe('calculateGaWeeks', () => {
  it('returns 0 weeks on LMP date', () => {
    expect(calculateGaWeeks('2026-01-01', '2026-01-01')).toBe(0)
  })

  it('returns 4 weeks after 28 days', () => {
    expect(calculateGaWeeks('2026-01-01', '2026-01-29')).toBe(4)
  })

  it('returns 40 weeks after 280 days', () => {
    expect(calculateGaWeeks('2026-01-01', '2026-10-08')).toBe(40)
  })

  it('throws on invalid dates', () => {
    expect(() => calculateGaWeeks('bad', '2026-01-01')).toThrow('Invalid date')
  })
})

describe('assessPregnancy', () => {
  it('returns low risk for healthy young adult', () => {
    const result = assessPregnancy({
      age: 24,
      systolic: 110,
      diastolic: 70,
      hb: 12,
      pastComplications: [],
    })
    expect(result.risk).toBe('low')
    expect(result.reasons).toContain('No risk indicators detected')
  })

  it('flags age below 18 as refer', () => {
    const result = assessPregnancy({
      age: 17,
      systolic: 110,
      diastolic: 70,
      hb: 12,
      pastComplications: [],
    })
    expect(result.risk).toBe('refer')
    expect(result.reasons.some((r) => r.includes('below 18'))).toBe(true)
  })

  it('flags age above 35 as refer', () => {
    const result = assessPregnancy({
      age: 36,
      systolic: 110,
      diastolic: 70,
      hb: 12,
      pastComplications: [],
    })
    expect(result.risk).toBe('refer')
    expect(result.reasons.some((r) => r.includes('above 35'))).toBe(true)
  })

  it('flags elevated BP as urgent', () => {
    const result = assessPregnancy({
      age: 28,
      systolic: 145,
      diastolic: 92,
      hb: 11,
      pastComplications: [],
    })
    expect(result.risk).toBe('urgent')
    expect(result.reasons.some((r) => r.includes('Blood pressure'))).toBe(true)
  })

  it('flags severe anaemia as urgent', () => {
    const result = assessPregnancy({
      age: 28,
      systolic: 110,
      diastolic: 70,
      hb: 6.5,
      pastComplications: [],
    })
    expect(result.risk).toBe('urgent')
    expect(result.reasons.some((r) => r.includes('Severe anaemia'))).toBe(true)
  })

  it('flags mild anaemia as refer', () => {
    const result = assessPregnancy({
      age: 28,
      systolic: 110,
      diastolic: 70,
      hb: 10,
      pastComplications: [],
    })
    expect(result.risk).toBe('refer')
    expect(result.reasons.some((r) => r.includes('Mild anaemia'))).toBe(true)
  })

  it('includes past complications', () => {
    const result = assessPregnancy({
      age: 28,
      systolic: 110,
      diastolic: 70,
      hb: 12,
      pastComplications: ['Pre-eclampsia', 'Gestational diabetes'],
    })
    expect(result.risk).toBe('refer')
    expect(result.reasons.some((r) => r.includes('Pre-eclampsia'))).toBe(true)
  })

  it('combines multiple risk factors correctly', () => {
    const result = assessPregnancy({
      age: 16,
      systolic: 150,
      diastolic: 95,
      hb: 6,
      pastComplications: ['Preterm labour'],
    })
    expect(result.risk).toBe('urgent')
    expect(result.reasons.length).toBeGreaterThanOrEqual(4)
  })
})

describe('assessWater', () => {
  it('returns empty for fully safe water', () => {
    expect(
      assessWater({ ph: 7.2, tds: 200, fluoride: 0.5, arsenic: 0.005, iron: 0.3, ecoli: 0 })
    ).toEqual([])
  })

  it('flags high pH', () => {
    const failed = assessWater({
      ph: 9.0,
      tds: 200,
      fluoride: 0.5,
      arsenic: 0.005,
      iron: 0.3,
      ecoli: 0,
    })
    expect(failed).toContain('pH')
  })

  it('flags low pH', () => {
    const failed = assessWater({
      ph: 6.0,
      tds: 200,
      fluoride: 0.5,
      arsenic: 0.005,
      iron: 0.3,
      ecoli: 0,
    })
    expect(failed).toContain('pH')
  })

  it('flags high TDS', () => {
    const failed = assessWater({
      ph: 7.2,
      tds: 600,
      fluoride: 0.5,
      arsenic: 0.005,
      iron: 0.3,
      ecoli: 0,
    })
    expect(failed).toContain('TDS')
  })

  it('flags high fluoride', () => {
    const failed = assessWater({
      ph: 7.2,
      tds: 200,
      fluoride: 1.5,
      arsenic: 0.005,
      iron: 0.3,
      ecoli: 0,
    })
    expect(failed).toContain('Fluoride')
  })

  it('flags high arsenic', () => {
    const failed = assessWater({
      ph: 7.2,
      tds: 200,
      fluoride: 0.5,
      arsenic: 0.02,
      iron: 0.3,
      ecoli: 0,
    })
    expect(failed).toContain('Arsenic')
  })

  it('flags high iron', () => {
    const failed = assessWater({
      ph: 7.2,
      tds: 200,
      fluoride: 0.5,
      arsenic: 0.005,
      iron: 1.5,
      ecoli: 0,
    })
    expect(failed).toContain('Iron')
  })

  it('flags E. coli presence', () => {
    const failed = assessWater({
      ph: 7.2,
      tds: 200,
      fluoride: 0.5,
      arsenic: 0.005,
      iron: 0.3,
      ecoli: 5,
    })
    expect(failed).toContain('E. coli')
  })

  it('flags multiple failures', () => {
    const failed = assessWater({
      ph: 9.0,
      tds: 700,
      fluoride: 2.0,
      arsenic: 0.05,
      iron: 2.0,
      ecoli: 10,
    })
    expect(failed).toEqual(['pH', 'TDS', 'Fluoride', 'Arsenic', 'Iron', 'E. coli'])
  })

  it('handles borderline values as passing', () => {
    expect(
      assessWater({ ph: 6.5, tds: 500, fluoride: 1.0, arsenic: 0.01, iron: 1.0, ecoli: 0 })
    ).toEqual([])
  })
})

describe('classifyNutrition', () => {
  // Under-five MUAC-first
  it('classifies SAM for MUAC < 11.5 cm under five', () => {
    const result = classifyNutrition({ weightKg: 8, heightCm: 80, muacCm: 11.0, ageYears: 3 })
    expect(result.status).toBe('SAM')
    expect(result.reason).toContain('MUAC')
  })

  it('classifies MAM for MUAC 11.5–12.4 cm under five', () => {
    const result = classifyNutrition({ weightKg: 9, heightCm: 82, muacCm: 12.0, ageYears: 3 })
    expect(result.status).toBe('MAM')
    expect(result.reason).toContain('MUAC')
  })

  it('classifies Normal for MUAC >= 12.5 cm under five', () => {
    const result = classifyNutrition({ weightKg: 12, heightCm: 90, muacCm: 13.0, ageYears: 3 })
    expect(result.status).toBe('Normal')
    expect(result.reason).toContain('MUAC')
  })

  it('falls back to weight-for-height when MUAC normal but weight very low', () => {
    // expectedWeight = (80 - 100) * 0.7 + 5 = -9; negative expected, skip fallback
    // Use height 110: expected = (110 - 100) * 0.7 + 5 = 12; weight 7 => ratio 0.58
    const result = classifyNutrition({ weightKg: 7, heightCm: 110, muacCm: 13.0, ageYears: 4 })
    expect(result.status).toBe('SAM')
    expect(result.reason).toContain('Weight')
  })

  it('uses weight-for-height MAM fallback when ratio is 70–79%', () => {
    // height 110 => expected 12; weight 8.5 => ratio 0.708
    const result = classifyNutrition({ weightKg: 8.5, heightCm: 110, muacCm: 13.0, ageYears: 4 })
    expect(result.status).toBe('MAM')
    expect(result.reason).toContain('Weight')
  })

  it('classifies Normal for under five when both MUAC and weight OK', () => {
    const result = classifyNutrition({ weightKg: 12, heightCm: 110, muacCm: 13.0, ageYears: 4 })
    expect(result.status).toBe('Normal')
  })

  // Edge: exactly 11.5
  it('classifies MAM at exactly 11.5 cm', () => {
    const result = classifyNutrition({ weightKg: 8, heightCm: 80, muacCm: 11.5, ageYears: 2 })
    expect(result.status).toBe('MAM')
  })

  // Age >= 5
  it('classifies SAM for severe BMI-like wasting at age 6', () => {
    const result = classifyNutrition({ weightKg: 12, heightCm: 110, muacCm: 14.0, ageYears: 6 })
    expect(result.status).toBe('SAM')
    expect(result.reason).toContain('BMI')
  })

  it('classifies MAM for moderate BMI-like wasting at age 6', () => {
    const result = classifyNutrition({ weightKg: 18, heightCm: 110, muacCm: 14.0, ageYears: 6 })
    expect(result.status).toBe('MAM')
    expect(result.reason).toContain('BMI')
  })

  it('classifies Normal for adequate BMI-like at age 6', () => {
    const result = classifyNutrition({ weightKg: 22, heightCm: 110, muacCm: 14.0, ageYears: 6 })
    expect(result.status).toBe('Normal')
    expect(result.reason).toContain('BMI')
  })
})

describe('calculateReadiness', () => {
  it('returns 100 for perfect inputs', () => {
    const result = calculateReadiness({
      trainingAttendance: 100,
      stockAvailability: 100,
      communicationTest: 100,
      evacuationDrillScore: 100,
      firstAidKit: 100,
      volunteerCount: 10,
    })
    expect(result.score).toBe(100)
  })

  it('returns 0 for all zero inputs', () => {
    const result = calculateReadiness({
      trainingAttendance: 0,
      stockAvailability: 0,
      communicationTest: 0,
      evacuationDrillScore: 0,
      firstAidKit: 0,
      volunteerCount: 0,
    })
    expect(result.score).toBe(0)
  })

  it('caps volunteerCount at 100 equivalent', () => {
    const result = calculateReadiness({
      trainingAttendance: 0,
      stockAvailability: 0,
      communicationTest: 0,
      evacuationDrillScore: 0,
      firstAidKit: 0,
      volunteerCount: 20,
    })
    expect(result.breakdown['Volunteer readiness (15%)']).toBe(15)
  })

  it('clamps negative inputs to 0', () => {
    const result = calculateReadiness({
      trainingAttendance: -50,
      stockAvailability: 50,
      communicationTest: 50,
      evacuationDrillScore: 50,
      firstAidKit: 50,
      volunteerCount: 5,
    })
    expect(result.breakdown['Training attendance (20%)']).toBe(0)
  })

  it('clamps inputs above 100', () => {
    const result = calculateReadiness({
      trainingAttendance: 150,
      stockAvailability: 50,
      communicationTest: 50,
      evacuationDrillScore: 50,
      firstAidKit: 50,
      volunteerCount: 5,
    })
    expect(result.breakdown['Training attendance (20%)']).toBe(20)
  })

  it('produces transparent breakdown summing near score', () => {
    const result = calculateReadiness({
      trainingAttendance: 80,
      stockAvailability: 60,
      communicationTest: 70,
      evacuationDrillScore: 90,
      firstAidKit: 50,
      volunteerCount: 6,
    })
    const sum = Object.values(result.breakdown).reduce((a, b) => a + b, 0)
    expect(Math.abs(sum - result.score)).toBeLessThanOrEqual(3)
  })
})
