import type { WaterReadings } from '@/types'

/**
 * Calculate Estimated Date of Delivery (EDD) from Last Menstrual Period (LMP).
 * Adds 280 days (40 weeks) to the LMP date per Naegele's rule.
 */
export function calculateEdd(lmpIso: string): string {
  const lmp = new Date(lmpIso)
  if (Number.isNaN(lmp.getTime())) {
    throw new Error(`Invalid LMP date: ${lmpIso}`)
  }
  const edd = new Date(lmp)
  edd.setDate(edd.getDate() + 280)
  return edd.toISOString().split('T')[0]
}

/**
 * Calculate Gestational Age in weeks from LMP to the given date.
 * Returns a whole number of completed weeks.
 */
export function calculateGaWeeks(lmpIso: string, onDateIso: string): number {
  const lmp = new Date(lmpIso)
  const onDate = new Date(onDateIso)
  if (Number.isNaN(lmp.getTime()) || Number.isNaN(onDate.getTime())) {
    throw new Error(`Invalid date(s): lmp=${lmpIso}, onDate=${onDateIso}`)
  }
  const diffMs = onDate.getTime() - lmp.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  return Math.floor(diffDays / 7)
}

export interface PregnancyAssessmentInput {
  age: number
  systolic: number
  diastolic: number
  hb: number
  pastComplications: string[]
}

export interface PregnancyAssessmentResult {
  risk: 'low' | 'refer' | 'urgent'
  reasons: string[]
}

/**
 * Assess pregnancy risk based on basic maternal indicators.
 * This is a demo screening helper, not a clinical diagnosis.
 */
export function assessPregnancy(
  input: PregnancyAssessmentInput
): PregnancyAssessmentResult {
  const reasons: string[] = []

  if (input.age < 18) reasons.push('Age below 18 years')
  if (input.age > 35) reasons.push('Age above 35 years')
  if (input.systolic >= 140 || input.diastolic >= 90) {
    reasons.push(`Blood pressure elevated (${input.systolic}/${input.diastolic} mmHg)`)
  }
  if (input.hb < 7) {
    reasons.push(`Severe anaemia (Hb ${input.hb} g/dL)`)
  } else if (input.hb < 11) {
    reasons.push(`Mild anaemia (Hb ${input.hb} g/dL)`)
  }
  if (input.pastComplications.length > 0) {
    reasons.push(`Past complications: ${input.pastComplications.join(', ')}`)
  }

  if (reasons.length === 0) {
    return { risk: 'low', reasons: ['No risk indicators detected'] }
  }

  const urgentTriggers = [
    'Severe anaemia',
    'Blood pressure elevated',
  ]
  const isUrgent = urgentTriggers.some((t) =>
    reasons.some((r) => r.includes(t))
  )

  return {
    risk: isUrgent ? 'urgent' : 'refer',
    reasons,
  }
}

/**
 * Assess water quality against BIS IS 10500 demo thresholds.
 * Returns labels of failed parameters.
 */
export function assessWater(readings: WaterReadings): string[] {
  const failed: string[] = []
  if (readings.ph < 6.5 || readings.ph > 8.5) failed.push('pH')
  if (readings.tds > 500) failed.push('TDS')
  if (readings.fluoride > 1.0) failed.push('Fluoride')
  if (readings.arsenic > 0.01) failed.push('Arsenic')
  if (readings.iron > 1.0) failed.push('Iron')
  if (readings.ecoli > 0) failed.push('E. coli')
  return failed
}

export interface NutritionInput {
  weightKg: number
  heightCm: number
  muacCm: number
  ageYears: number
}

export interface NutritionResult {
  status: 'SAM' | 'MAM' | 'Normal'
  reason: string
}

/**
 * Classify child nutrition status using MUAC-first screening.
 *
 * MUAC thresholds (under-five children):
 *   SAM  : < 11.5 cm
 *   MAM  : 11.5 cm to < 12.5 cm
 *   Normal: >= 12.5 cm
 *
 * Weight-for-height fallback (simple demo screening, NOT clinical diagnosis):
 *   Uses a rough median weight-for-height estimate for children 2–5 years:
 *     expectedWeightKg ≈ (heightCm - 100) * 0.7 + 5
 *   If weight is < 70 % of expected  → SAM
 *   If weight is 70–79 % of expected → MAM
 *   Otherwise                         → Normal
 *
 * The fallback is only applied when the child is under five and MUAC is
 * unavailable or borderline; for this demo it runs as a secondary check
 * when MUAC indicates Normal but weight looks very low.
 */
export function classifyNutrition(input: NutritionInput): NutritionResult {
  const isUnderFive = input.ageYears < 5

  if (isUnderFive) {
    if (input.muacCm < 11.5) {
      return { status: 'SAM', reason: `MUAC ${input.muacCm} cm (< 11.5 cm)` }
    }
    if (input.muacCm < 12.5) {
      return { status: 'MAM', reason: `MUAC ${input.muacCm} cm (11.5–12.4 cm)` }
    }

    // MUAC is normal; use simple weight-for-height fallback as extra check
    const expectedWeight = (input.heightCm - 100) * 0.7 + 5
    if (expectedWeight > 0) {
      const ratio = input.weightKg / expectedWeight
      if (ratio < 0.7) {
        return {
          status: 'SAM',
          reason: `Weight ${input.weightKg} kg is < 70 % of expected ${expectedWeight.toFixed(1)} kg`,
        }
      }
      if (ratio < 0.8) {
        return {
          status: 'MAM',
          reason: `Weight ${input.weightKg} kg is 70–79 % of expected ${expectedWeight.toFixed(1)} kg`,
        }
      }
    }

    return { status: 'Normal', reason: `MUAC ${input.muacCm} cm (>= 12.5 cm)` }
  }

  // For children 5 years and older, use a simpler BMI-like heuristic
  const heightM = input.heightCm / 100
  const bmi = input.weightKg / (heightM * heightM)
  if (bmi < 14) {
    return { status: 'SAM', reason: `BMI ${bmi.toFixed(1)} (severe wasting)` }
  }
  if (bmi < 16) {
    return { status: 'MAM', reason: `BMI ${bmi.toFixed(1)} (moderate wasting)` }
  }
  return { status: 'Normal', reason: `BMI ${bmi.toFixed(1)} (within range)` }
}

export interface ReadinessInputs {
  trainingAttendance: number
  stockAvailability: number
  communicationTest: number
  evacuationDrillScore: number
  firstAidKit: number
  volunteerCount: number
}

/**
 * Calculate disaster readiness score (0–100) with transparent weights.
 */
export function calculateReadiness(inputs: ReadinessInputs): {
  score: number
  breakdown: Record<string, number>
} {
  const weights = {
    trainingAttendance: 0.2,
    stockAvailability: 0.2,
    communicationTest: 0.15,
    evacuationDrillScore: 0.2,
    firstAidKit: 0.1,
    volunteerCount: 0.15,
  }

  const clamp = (v: number, min: number, max: number) =>
    Math.max(min, Math.min(max, v))

  const normalized = {
    trainingAttendance: clamp(inputs.trainingAttendance, 0, 100),
    stockAvailability: clamp(inputs.stockAvailability, 0, 100),
    communicationTest: clamp(inputs.communicationTest, 0, 100),
    evacuationDrillScore: clamp(inputs.evacuationDrillScore, 0, 100),
    firstAidKit: clamp(inputs.firstAidKit, 0, 100),
    volunteerCount: Math.min(inputs.volunteerCount * 10, 100), // 10 volunteers = 100
  }

  const score = Math.round(
    normalized.trainingAttendance * weights.trainingAttendance +
      normalized.stockAvailability * weights.stockAvailability +
      normalized.communicationTest * weights.communicationTest +
      normalized.evacuationDrillScore * weights.evacuationDrillScore +
      normalized.firstAidKit * weights.firstAidKit +
      normalized.volunteerCount * weights.volunteerCount
  )

  return {
    score,
    breakdown: {
      'Training attendance (20%)': Math.round(normalized.trainingAttendance * weights.trainingAttendance),
      'Stock availability (20%)': Math.round(normalized.stockAvailability * weights.stockAvailability),
      'Communication test (15%)': Math.round(normalized.communicationTest * weights.communicationTest),
      'Evacuation drill (20%)': Math.round(normalized.evacuationDrillScore * weights.evacuationDrillScore),
      'First aid kit (10%)': Math.round(normalized.firstAidKit * weights.firstAidKit),
      'Volunteer readiness (15%)': Math.round(normalized.volunteerCount * weights.volunteerCount),
    },
  }
}
