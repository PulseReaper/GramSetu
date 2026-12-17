import { describe, it, expect } from 'vitest'
import {
  generateHouseholds,
  validateSeedHouseholds,
  defaultVillages,
  type SeedVillage,
} from './seed-generator'

describe('generateHouseholds', () => {
  it('is deterministic with the same seed', () => {
    const a = generateHouseholds(defaultVillages.slice(0, 2), 5, 12345)
    const b = generateHouseholds(defaultVillages.slice(0, 2), 5, 12345)
    expect(a).toEqual(b)
  })

  it('produces different output with different seeds', () => {
    const a = generateHouseholds(defaultVillages.slice(0, 2), 5, 12345)
    const b = generateHouseholds(defaultVillages.slice(0, 2), 5, 99999)
    expect(a).not.toEqual(b)
  })

  it('generates households for all provided villages', () => {
    const hhs = generateHouseholds(defaultVillages, 4, 1)
    expect(hhs).toHaveLength(defaultVillages.length * 4)
    for (const v of defaultVillages) {
      const vh = hhs.filter((h) => h.village.villageCode === v.villageCode)
      expect(vh).toHaveLength(4)
    }
  })

  it('covers 12 officially mapped districts', () => {
    const hhs = generateHouseholds(defaultVillages, 3, 1)
    const districts = new Set(hhs.map((h) => h.village.districtCode))
    expect(districts.size).toBe(12)
    expect(Array.from(districts).sort()).toEqual([
      '346', '347', '350', '354', '356', '360', '362', '363', '365', '369', '371', '373',
    ].sort())
  })

  it('has no DEMO placeholders in codes or ids', () => {
    const hhs = generateHouseholds(defaultVillages, 3, 1)
    for (const hh of hhs) {
      expect(hh.code).not.toContain('DEMO')
      expect(hh.id).not.toContain('DEMO')
      expect(hh.phone).not.toContain('DEMO')
      for (const m of hh.members) {
        expect(m.id).not.toContain('DEMO')
      }
    }
  })

  it('assigns UUID-like ids', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 2, 1)
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    for (const hh of hhs) {
      expect(hh.id).toMatch(uuidRe)
      for (const m of hh.members) {
        expect(m.id).toMatch(uuidRe)
      }
    }
  })

  it('uses reserved demo phone range starting at 9000000001', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 5, 1)
    for (let i = 0; i < hhs.length; i++) {
      const expected = String(9000000001 + i)
      expect(hhs[i].phone).toBe(expected)
    }
  })

  it('preserves the original 60 household phone assignments after expansion', () => {
    const original = generateHouseholds(defaultVillages.slice(0, 5), 12, 2027)
    const expanded = generateHouseholds(defaultVillages, 20, 2027)
    const expandedPhones = new Map(expanded.map((household) => [household.id, household.phone]))
    for (const household of original) {
      expect(expandedPhones.get(household.id)).toBe(household.phone)
    }
  })

  it('has unique head names per village', () => {
    const hhs = generateHouseholds(defaultVillages, 10, 1)
    for (const v of defaultVillages) {
      const heads = hhs
        .filter((h) => h.village.villageCode === v.villageCode)
        .map((h) => h.headName)
      expect(new Set(heads).size).toBe(heads.length)
    }
  })

  it('has globally unique household ids, member ids, and phones', () => {
    const hhs = generateHouseholds(defaultVillages, 10, 1)
    const ids = new Set<string>()
    const phones = new Set<string>()
    for (const hh of hhs) {
      expect(ids.has(hh.id)).toBe(false)
      ids.add(hh.id)
      expect(phones.has(hh.phone)).toBe(false)
      phones.add(hh.phone)
      for (const m of hh.members) {
        expect(ids.has(m.id)).toBe(false)
        ids.add(m.id)
      }
    }
  })

  it('has globally unique IDs across the full 240-household demo', () => {
    const hhs = generateHouseholds(defaultVillages, 20, 2027)
    const ids = new Set<string>()
    const phones = new Set<string>()
    for (const hh of hhs) {
      expect(ids.has(hh.id)).toBe(false)
      ids.add(hh.id)
      expect(phones.has(hh.phone)).toBe(false)
      phones.add(hh.phone)
      for (const m of hh.members) {
        expect(ids.has(m.id)).toBe(false)
        ids.add(m.id)
      }
    }
    expect(hhs).toHaveLength(240)
    expect(validateSeedHouseholds(hhs)).toEqual([])
  })

  it('rejects generation above the reserved 999-household capacity', () => {
    expect(() => generateHouseholds(defaultVillages, 84, 1)).toThrow('999')
  })

  it('has exactly one Self member per household who is the head', () => {
    const hhs = generateHouseholds(defaultVillages, 5, 1)
    for (const hh of hhs) {
      const selfs = hh.members.filter((m) => m.relation === 'Self')
      expect(selfs).toHaveLength(1)
      expect(selfs[0].name).toBe(hh.headName)
      expect(selfs[0].age).toBeGreaterThanOrEqual(18)
    }
  })

  it('has head sex consistent with gendered name', () => {
    const hhs = generateHouseholds(defaultVillages, 19, 1)
    const maleFirstNames = new Set([
      'Ramakant', 'Suresh', 'Bijay', 'Pradeep', 'Ramesh', 'Ganesh', 'Arun', 'Sanjay',
      'Dilip', 'Manoj', 'Hemanta', 'Prafulla', 'Niranjan', 'Kishore', 'Srikant',
      'Debabrata', 'Prasanna', 'Umakant', 'Bibekananda', 'Satyajit',
    ])
    const femaleFirstNames = new Set([
      'Sunita', 'Pramila', 'Gitanjali', 'Laxmi', 'Sabitri', 'Manjula', 'Pratima',
      'Minati', 'Bharati', 'Sasmita', 'Sanjukta', 'Jayanti', 'Kamala', 'Puspalata',
      'Subhadra', 'Sujata', 'Chandrani', 'Snehalata', 'Priyambada', 'Hemalata',
    ])
    let checked = 0
    for (const hh of hhs) {
      const head = hh.members.find((m) => m.relation === 'Self')
      if (!head) continue
      const firstName = head.name.split(' ')[0]
      if (maleFirstNames.has(firstName)) {
        expect(head.sex).toBe('male')
        checked++
      } else if (femaleFirstNames.has(firstName)) {
        expect(head.sex).toBe('female')
        checked++
      }
    }
    expect(checked).toBeGreaterThan(0)
  })

  it('has adult spouse with plausible age relative to head', () => {
    const hhs = generateHouseholds(defaultVillages, 10, 1)
    for (const hh of hhs) {
      const head = hh.members.find((m) => m.relation === 'Self')
      const spouse = hh.members.find((m) => m.relation === 'Spouse')
      if (head && spouse) {
        expect(spouse.age).toBeGreaterThanOrEqual(18)
        expect(spouse.age).toBeGreaterThanOrEqual(head.age - 15)
        expect(spouse.age).toBeLessThanOrEqual(head.age + 15)
        expect(spouse.sex).not.toBe(head.sex)
      }
    }
  })

  it('has Son members as male and younger than head', () => {
    const hhs = generateHouseholds(defaultVillages, 10, 1)
    for (const hh of hhs) {
      const head = hh.members.find((m) => m.relation === 'Self')
      for (const m of hh.members) {
        if (m.relation === 'Son') {
          expect(m.sex).toBe('male')
          if (head) expect(m.age).toBeLessThan(head.age)
        }
      }
    }
  })

  it('has Daughter members as female and younger than head', () => {
    const hhs = generateHouseholds(defaultVillages, 10, 1)
    for (const hh of hhs) {
      const head = hh.members.find((m) => m.relation === 'Self')
      for (const m of hh.members) {
        if (m.relation === 'Daughter') {
          expect(m.sex).toBe('female')
          if (head) expect(m.age).toBeLessThan(head.age)
        }
      }
    }
  })

  it('has Mother/Father/Mother-in-law older than head by at least 16 years', () => {
    const hhs = generateHouseholds(defaultVillages, 10, 1)
    for (const hh of hhs) {
      const head = hh.members.find((m) => m.relation === 'Self')
      if (!head) continue
      for (const m of hh.members) {
        if (m.relation === 'Mother' || m.relation === 'Father' || m.relation === 'Mother-in-law') {
          expect(m.age).toBeGreaterThanOrEqual(head.age + 16)
        }
      }
    }
  })

  it('has valid ages for all members', () => {
    const hhs = generateHouseholds(defaultVillages, 10, 1)
    for (const hh of hhs) {
      for (const m of hh.members) {
        expect(m.age).toBeGreaterThanOrEqual(0)
        expect(m.age).toBeLessThanOrEqual(120)
      }
    }
  })

  it('assigns pregnancy only to adult females 18-45', () => {
    const hhs = generateHouseholds(defaultVillages, 19, 1)
    let pregnancyCount = 0
    for (const hh of hhs) {
      for (const m of hh.members) {
        if (m.pregnancy) {
          pregnancyCount++
          expect(m.sex).toBe('female')
          expect(m.age).toBeGreaterThanOrEqual(18)
          expect(m.age).toBeLessThanOrEqual(45)
          expect(m.pregnancy.lmp).toMatch(/^\d{4}-\d{2}-\d{2}$/)
          if (m.pregnancy.highRisk) {
            expect(m.pregnancy.reasons.length).toBeGreaterThan(0)
          }
        }
      }
    }
    expect(pregnancyCount).toBeGreaterThan(0)
  })

  it('assigns active pregnancy LMPs within 4-40 weeks of 2026-12-01', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 3), 30, 1)
    const refDate = new Date('2026-12-01T00:00:00Z')
    let checked = 0
    for (const hh of hhs) {
      for (const m of hh.members) {
        if (m.pregnancy) {
          checked++
          const lmpDate = new Date(m.pregnancy.lmp + 'T00:00:00Z')
          const daysDiff = (refDate.getTime() - lmpDate.getTime()) / 86400000
          const weeksDiff = daysDiff / 7
          expect(weeksDiff).toBeGreaterThanOrEqual(4)
          expect(weeksDiff).toBeLessThanOrEqual(40)
        }
      }
    }
    expect(checked).toBeGreaterThan(0)
  })

  it('assigns nutrition only to under-five children', () => {
    const hhs = generateHouseholds(defaultVillages, 19, 1)
    let nutritionCount = 0
    for (const hh of hhs) {
      for (const m of hh.members) {
        if (m.nutrition) {
          nutritionCount++
          expect(m.age).toBeLessThan(5)
          expect(['SAM', 'MAM', 'Normal']).toContain(m.nutrition.status)
          expect(m.nutrition.weightKg).toBeGreaterThan(0)
          expect(m.nutrition.heightCm).toBeGreaterThan(0)
          expect(m.nutrition.muacCm).toBeGreaterThan(0)
        }
      }
    }
    expect(nutritionCount).toBeGreaterThan(0)
  })

  it('does not assign skills to children under 12', () => {
    const hhs = generateHouseholds(defaultVillages, 19, 1)
    for (const hh of hhs) {
      for (const m of hh.members) {
        if (m.age < 12) {
          expect(m.skills).toEqual([])
        }
      }
    }
  })

  it('has unique member names within each household', () => {
    const hhs = generateHouseholds(defaultVillages, 10, 1)
    for (const hh of hhs) {
      const names = hh.members.map((m) => m.name)
      expect(new Set(names).size).toBe(names.length)
    }
  })

  it('uses real Odia name combinations, not Person N placeholders', () => {
    const hhs = generateHouseholds(defaultVillages, 5, 1)
    for (const hh of hhs) {
      for (const m of hh.members) {
        expect(m.name).not.toMatch(/Person\s+\d+/i)
        expect(m.name.split(' ').length).toBeGreaterThanOrEqual(2)
      }
    }
  })

  it('carries real LGD codes and required Odia state name', () => {
    const hhs = generateHouseholds(defaultVillages, 2, 1)
    for (const hh of hhs) {
      expect(hh.village.stateCode).toBe('21')
      expect(hh.village.stateNameOr).toContain('ଓ')
      expect(hh.village.districtCode).toMatch(/^\d+$/)
      expect(hh.village.blockCode).toMatch(/^\d+$/)
      expect(hh.village.gpCode).toMatch(/^\d+$/)
      expect(hh.village.villageCode).toMatch(/^\d+$/)
      expect(hh.village.districtNameEn.length).toBeGreaterThan(0)
      expect(hh.village.blockNameEn.length).toBeGreaterThan(0)
      expect(hh.village.gpNameEn.length).toBeGreaterThan(0)
      expect(hh.village.villageNameEn.length).toBeGreaterThan(0)
    }
  })

  it('sets preferred language to Odia or English', () => {
    const hhs = generateHouseholds(defaultVillages, 10, 1)
    for (const hh of hhs) {
      expect(['Odia', 'English']).toContain(hh.preferredLanguage)
    }
  })

  it('sets water link slot index in valid range', () => {
    const hhs = generateHouseholds(defaultVillages, 10, 1)
    for (const hh of hhs) {
      expect(hh.waterLinkSlotIndex).toBeGreaterThanOrEqual(0)
      expect(hh.waterLinkSlotIndex).toBeLessThanOrEqual(3)
    }
  })

  it('includes dateOfBirth on members', () => {
    const hhs = generateHouseholds(defaultVillages, 3, 1)
    for (const hh of hhs) {
      for (const m of hh.members) {
        expect(m.dateOfBirth).toBeDefined()
        expect(m.dateOfBirth).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      }
    }
  })

  it('keeps age and dateOfBirth consistent on the reference date', () => {
    const hhs = generateHouseholds(defaultVillages, 19, 1)
    const reference = new Date('2026-12-01T00:00:00Z')
    for (const hh of hhs) {
      for (const m of hh.members) {
        const dob = new Date(m.dateOfBirth + 'T00:00:00Z')
        let actualAge = reference.getUTCFullYear() - dob.getUTCFullYear()
        const beforeBirthday =
          reference.getUTCMonth() < dob.getUTCMonth() ||
          (reference.getUTCMonth() === dob.getUTCMonth() && reference.getUTCDate() < dob.getUTCDate())
        if (beforeBirthday) actualAge--
        expect(actualAge).toBe(m.age)
      }
    }
  })
})

describe('validateSeedHouseholds', () => {
  it('returns empty errors for valid generated data', () => {
    const hhs = generateHouseholds(defaultVillages, 5, 1)
    const errors = validateSeedHouseholds(hhs)
    expect(errors).toEqual([])
  })

  it('detects missing household id', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    hhs[0].id = ''
    const errors = validateSeedHouseholds(hhs)
    expect(errors.some((e) => e.includes('missing household id'))).toBe(true)
  })

  it('detects DEMO placeholder in code', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    hhs[0].code = 'DEMO-1234'
    const errors = validateSeedHouseholds(hhs)
    expect(errors.some((e) => e.includes('DEMO'))).toBe(true)
  })

  it('detects phone outside demo range', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    hhs[0].phone = '7000000000'
    const errors = validateSeedHouseholds(hhs)
    expect(errors.some((e) => e.includes('phone') && e.includes('demo'))).toBe(true)
  })

  it('detects phone above demo ceiling', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    hhs[0].phone = '9000001000'
    const errors = validateSeedHouseholds(hhs)
    expect(errors.some((e) => e.includes('phone') && e.includes('demo'))).toBe(true)
  })

  it('detects multiple Self members', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    hhs[0].members.push({ ...hhs[0].members[0], id: 'duplicate-self-id' })
    const errors = validateSeedHouseholds(hhs)
    expect(errors.some((e) => e.includes('Self'))).toBe(true)
  })

  it('detects head age below 18', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    const head = hhs[0].members.find((m) => m.relation === 'Self')!
    head.age = 16
    const errors = validateSeedHouseholds(hhs)
    expect(errors.some((e) => e.includes('head age') && e.includes('18'))).toBe(true)
  })

  it('detects Son with female sex', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    const son = hhs[0].members.find((m) => m.relation === 'Son')
    if (son) {
      son.sex = 'female'
      const errors = validateSeedHouseholds(hhs)
      expect(errors.some((e) => e.includes('Son') && e.includes('sex'))).toBe(true)
    }
  })

  it('detects Daughter with male sex', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    const daughter = hhs[0].members.find((m) => m.relation === 'Daughter')
    if (daughter) {
      daughter.sex = 'male'
      const errors = validateSeedHouseholds(hhs)
      expect(errors.some((e) => e.includes('Daughter') && e.includes('sex'))).toBe(true)
    }
  })

  it('detects Mother younger than head+16', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    const mother = hhs[0].members.find((m) => m.relation === 'Mother')
    if (mother) {
      mother.age = 20
      const errors = validateSeedHouseholds(hhs)
      expect(errors.some((e) => e.includes('Mother') && e.includes('16'))).toBe(true)
    }
  })

  it('detects child older than head', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    const child = hhs[0].members.find((m) => m.relation === 'Son' || m.relation === 'Daughter')
    if (child) {
      const head = hhs[0].members.find((m) => m.relation === 'Self')!
      child.age = head.age + 5
      const errors = validateSeedHouseholds(hhs)
      expect(errors.some((e) => e.includes('should be < head age'))).toBe(true)
    }
  })

  it('detects pregnancy on non-female', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    const head = hhs[0].members.find((m) => m.relation === 'Self')!
    if (head.sex === 'male') {
      head.pregnancy = { lmp: '2026-06-15', highRisk: false, reasons: [] }
      const errors = validateSeedHouseholds(hhs)
      expect(errors.some((e) => e.includes('pregnancy on non-female'))).toBe(true)
    }
  })

  it('detects pregnancy outside 18-45', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    const female = hhs[0].members.find((m) => m.sex === 'female')
    if (female) {
      female.age = 50
      female.pregnancy = { lmp: '2026-06-15', highRisk: false, reasons: [] }
      const errors = validateSeedHouseholds(hhs)
      expect(errors.some((e) => e.includes('pregnancy') && e.includes('18-45'))).toBe(true)
    }
  })

  it('detects LMP outside active gestation range', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    const female = hhs[0].members.find((m) => m.sex === 'female' && m.age >= 18 && m.age <= 45)
    if (female) {
      female.pregnancy = { lmp: '2026-01-01', highRisk: false, reasons: [] }
      const errors = validateSeedHouseholds(hhs)
      expect(errors.some((e) => e.includes('gestation') && e.includes('active range'))).toBe(true)
    }
  })

  it('detects nutrition on age 5+ child', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    const child = hhs[0].members.find((m) => m.relation === 'Son' || m.relation === 'Daughter')
    if (child) {
      child.age = 7
      child.nutrition = { status: 'Normal', weightKg: 15, heightCm: 100, muacCm: 13 }
      const errors = validateSeedHouseholds(hhs)
      expect(errors.some((e) => e.includes('nutrition') && e.includes('under 5'))).toBe(true)
    }
  })

  it('detects duplicate head names per village', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 2, 1)
    hhs[1].headName = hhs[0].headName
    const errors = validateSeedHouseholds(hhs)
    expect(errors.some((e) => e.includes('duplicate head name'))).toBe(true)
  })

  it('detects duplicate household ids', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 2, 1)
    hhs[1].id = hhs[0].id
    const errors = validateSeedHouseholds(hhs)
    expect(errors.some((e) => e.includes('Duplicate household id'))).toBe(true)
  })

  it('detects duplicate phones', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 2, 1)
    hhs[1].phone = hhs[0].phone
    const errors = validateSeedHouseholds(hhs)
    expect(errors.some((e) => e.includes('Duplicate phone'))).toBe(true)
  })

  it('detects duplicate member names within household', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    if (hhs[0].members.length >= 2) {
      hhs[0].members[1].name = hhs[0].members[0].name
      const errors = validateSeedHouseholds(hhs)
      expect(errors.some((e) => e.includes('duplicate member name'))).toBe(true)
    }
  })

  it('detects missing location English names', () => {
    const hhs = generateHouseholds(defaultVillages.slice(0, 1), 1, 1)
    hhs[0].village.districtNameEn = ''
    const errors = validateSeedHouseholds(hhs)
    expect(errors.some((e) => e.includes('missing district English name'))).toBe(true)
  })

  it('accepts optional Odia names on district/block/GP/village', () => {
    const custom: SeedVillage = {
      stateCode: '21',
      stateNameEn: 'Odisha',
      stateNameOr: 'ଓଡ଼ିଶା',
      districtCode: '371',
      districtNameEn: 'Sambalpur',
      blockCode: '3470',
      blockNameEn: 'Bamra',
      gpCode: '119000',
      gpNameEn: 'Bamra',
      villageCode: '428000',
      villageNameEn: 'Keseibahal',
    }
    const hhs = generateHouseholds([custom], 3, 99)
    expect(hhs).toHaveLength(3)
    expect(hhs[0].village.districtCode).toBe('371')
    const errors = validateSeedHouseholds(hhs)
    expect(errors).toEqual([])
  })

  it('accepts custom village list with optional Odia names', () => {
    const custom: SeedVillage = {
      stateCode: '21',
      stateNameEn: 'Odisha',
      stateNameOr: 'ଓଡ଼ିଶା',
      districtCode: '371',
      districtNameEn: 'Sambalpur',
      districtNameOr: 'ସମ୍ବଲପୁର',
      blockCode: '3470',
      blockNameEn: 'Bamra',
      blockNameOr: 'ବାମରା',
      gpCode: '119000',
      gpNameEn: 'Bamra',
      gpNameOr: 'ବାମରା',
      villageCode: '428000',
      villageNameEn: 'Keseibahal',
      villageNameOr: 'କେସେଇବାହାଲ',
    }
    const hhs = generateHouseholds([custom], 3, 99)
    expect(hhs).toHaveLength(3)
    expect(hhs[0].village.districtCode).toBe('371')
    const errors = validateSeedHouseholds(hhs)
    expect(errors).toEqual([])
  })
})
