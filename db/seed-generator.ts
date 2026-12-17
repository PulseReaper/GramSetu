export interface SeedVillage {
  stateCode: string
  stateNameEn: string
  stateNameOr: string
  districtCode: string
  districtNameEn: string
  districtNameOr?: string
  blockCode: string
  blockNameEn: string
  blockNameOr?: string
  gpCode: string
  gpNameEn: string
  gpNameOr?: string
  villageCode: string
  villageNameEn: string
  villageNameOr?: string
  latitude?: number
  longitude?: number
}

export interface SeedMember {
  id: string
  name: string
  sex: 'female' | 'male' | 'other'
  relation: 'Self' | 'Spouse' | 'Son' | 'Daughter' | 'Mother' | 'Father' | 'Mother-in-law'
  dateOfBirth?: string
  age: number
  skills: string[]
  pregnancy?: {
    lmp: string
    highRisk: boolean
    reasons: string[]
  }
  nutrition?: {
    status: 'SAM' | 'MAM' | 'Normal'
    weightKg: number
    heightCm: number
    muacCm: number
  }
}

export interface SeedHousehold {
  id: string
  code: string
  village: SeedVillage
  headName: string
  phone: string
  preferredLanguage: 'Odia' | 'English'
  waterLinkSlotIndex: number
  members: SeedMember[]
}

// Deterministic pseudo-random using LCG
function makeRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function pick<T>(rng: () => number, arr: T[]): T {
  return arr[Math.floor(rng() * arr.length)]
}

function pickN<T>(rng: () => number, arr: T[], n: number): T[] {
  const shuffled = [...arr].sort(() => rng() - 0.5)
  return shuffled.slice(0, n)
}

function clampInt(min: number, max: number, rng: () => number): number {
  return min + Math.floor(rng() * (max - min + 1))
}

function makeSeed(base: number, v: number, h: number, memberOffset = 0): number {
  // Separate village, household and member ranges prevent seed overlap.
  return (base + v * 10_000_000 + h * 100_000 + memberOffset) >>> 0
}

function deterministicUuid(seed: number): string {
  const rng = makeRng(seed)
  const hex = '0123456789abcdef'
  const segments = [8, 4, 4, 4, 12]
  let result = ''
  for (let i = 0; i < segments.length; i++) {
    if (i > 0) result += '-'
    for (let j = 0; j < segments[i]; j++) {
      result += hex[Math.floor(rng() * 16)]
    }
  }
  return result
}

function isoDateFromAge(age: number, rng: () => number): string {
  const now = new Date('2026-12-01T00:00:00Z')
  const birthYear = now.getUTCFullYear() - age
  const birthMonth = clampInt(0, 11, rng)
  const birthDay = clampInt(1, 28, rng)
  const completedBirthdayMonth = birthMonth === 11 && birthDay > 1 ? 10 : birthMonth
  const d = new Date(Date.UTC(birthYear, completedBirthdayMonth, birthDay))
  return d.toISOString().split('T')[0]
}

const maleFirst = [
  'Ramakant', 'Suresh', 'Bijay', 'Pradeep', 'Ramesh', 'Ganesh', 'Arun', 'Sanjay',
  'Dilip', 'Manoj', 'Hemanta', 'Prafulla', 'Niranjan', 'Kishore', 'Srikant',
  'Debabrata', 'Prasanna', 'Umakant', 'Bibekananda', 'Satyajit',
]

const femaleFirst = [
  'Sunita', 'Pramila', 'Gitanjali', 'Laxmi', 'Sabitri', 'Manjula', 'Pratima',
  'Minati', 'Bharati', 'Sasmita', 'Sanjukta', 'Jayanti', 'Kamala', 'Puspalata',
  'Subhadra', 'Sujata', 'Chandrani', 'Snehalata', 'Priyambada', 'Hemalata',
]

const surnames = [
  'Behera', 'Sahoo', 'Rout', 'Mohanty', 'Jena', 'Das', 'Nayak', 'Panda',
  'Pradhan', 'Samal', 'Biswal', 'Barik', 'Khuntia', 'Sahu', 'Patra', 'Swain',
  'Mishra', 'Satpathy', 'Parida', 'Kanhar',
]

const skillsList = [
  'Agriculture', 'Tailoring', 'Carpentry', 'Fishing', 'Midwifery',
  'Teaching', 'Driving', 'Weaving', 'Cattle rearing', 'Pottery',
  'Blacksmithing', 'Beekeeping',
]

const pregnancyRiskReasons = [
  'Previous C-section',
  'Anaemia',
  'Hypertension',
  'Diabetes',
  'Twin pregnancy',
  'Short stature',
  'Previous preterm birth',
]

export const MAX_SEED_HOUSEHOLDS = 999
export const SEED_PHONE_MIN = 9_000_000_001
export const SEED_PHONE_MAX = 9_000_000_999

const villages: SeedVillage[] = [
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '362',
    districtNameEn: 'Khordha',
    districtNameOr: 'ଖୋର୍ଦ୍ଧା',
    blockCode: '3463',
    blockNameEn: 'Jatni',
    gpCode: '119652',
    gpNameEn: 'Chhanghara',
    villageCode: '408863',
    villageNameEn: 'Chhanaghar',
    latitude: 20.17,
    longitude: 85.7,
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '354',
    districtNameEn: 'Ganjam',
    districtNameOr: 'ଗଞ୍ଜାମ',
    blockCode: '3375',
    blockNameEn: 'Jagannathprasad',
    gpCode: '117805',
    gpNameEn: 'Rudhapadar',
    villageCode: '410244',
    villageNameEn: 'Badagunduri Badi',
    latitude: 19.35,
    longitude: 84.95,
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '365',
    districtNameEn: 'Mayurbhanj',
    districtNameOr: 'ମୟୂରଭଞ୍ଜ',
    blockCode: '3511',
    blockNameEn: 'Tiring',
    gpCode: '120400',
    gpNameEn: 'Gitilata',
    villageCode: '387375',
    villageNameEn: 'Jadunathpur',
    latitude: 21.85,
    longitude: 86.35,
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '363',
    districtNameEn: 'Koraput',
    districtNameOr: 'କୋରାପୁଟ',
    blockCode: '3472',
    blockNameEn: 'Kotpad',
    gpCode: '119821',
    gpNameEn: 'Guali',
    villageCode: '428092',
    villageNameEn: 'Guali',
    latitude: 18.85,
    longitude: 82.3,
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '369',
    districtNameEn: 'Puri',
    districtNameOr: 'ପୁରୀ',
    blockCode: '3538',
    blockNameEn: 'Delanga',
    gpCode: '120917',
    gpNameEn: 'Harirajpur',
    villageCode: '408535',
    villageNameEn: 'Bang',
    latitude: 20.1,
    longitude: 85.7,
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '346',
    districtNameEn: 'Baleshwar',
    blockCode: '3298',
    blockNameEn: 'Bahanaga',
    gpCode: '116044',
    gpNameEn: 'Anju',
    villageCode: '394020',
    villageNameEn: 'Anji',
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '347',
    districtNameEn: 'Baragada',
    blockCode: '3310',
    blockNameEn: 'Ambabhona',
    gpCode: '116333',
    gpNameEn: 'Ambabhona',
    villageCode: '380792',
    villageNameEn: 'Ambabhona',
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '356',
    districtNameEn: 'Jajpur',
    blockCode: '3394',
    blockNameEn: 'Badchana',
    gpCode: '118235',
    gpNameEn: 'Achyutabasant',
    villageCode: '401807',
    villageNameEn: 'Achuti Basant',
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '350',
    districtNameEn: 'Kataka',
    blockCode: '3332',
    blockNameEn: 'Athagad',
    gpCode: '275418',
    gpNameEn: 'Anantapur',
    villageCode: '399241',
    villageNameEn: 'Anantapur',
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '360',
    districtNameEn: 'Kendrapada',
    blockCode: '3434',
    blockNameEn: 'Aul',
    gpCode: '119019',
    gpNameEn: 'Arehikana',
    villageCode: '396166',
    villageNameEn: 'Arehikana',
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '371',
    districtNameEn: 'Sambalpur',
    blockCode: '3558',
    blockNameEn: 'Bamra',
    gpCode: '121277',
    gpNameEn: 'Babuniktimal',
    villageCode: '381396',
    villageNameEn: 'Babuniktimal',
  },
  {
    stateCode: '21',
    stateNameEn: 'Odisha',
    stateNameOr: 'ଓଡ଼ିଶା',
    districtCode: '373',
    districtNameEn: 'Sundaragada',
    blockCode: '3573',
    blockNameEn: 'Balisankara',
    gpCode: '121521',
    gpNameEn: 'Balisankara',
    villageCode: '384045',
    villageNameEn: 'Balisankara',
  },
]

function makeName(
  rng: () => number,
  sex: 'female' | 'male' | 'other',
  surname: string,
  usedNames: Set<string>,
  suffixPool: number
): string {
  const firstPool = sex === 'female' ? femaleFirst : maleFirst
  let attempt = 0
  let name: string
  do {
    const first = pick(rng, firstPool)
    if (attempt === 0) {
      name = `${first} ${surname}`
    } else {
      const suffixFirst = firstPool[(suffixPool + attempt) % firstPool.length]
      name = `${suffixFirst} ${surname}`
    }
    attempt++
  } while (usedNames.has(name) && attempt < 200)
  usedNames.add(name)
  return name
}

function generateMembers(
  rng: () => number,
  headName: string,
  headSex: 'female' | 'male',
  surname: string,
  usedNames: Set<string>,
  householdSeed: number
): SeedMember[] {
  const members: SeedMember[] = []
  const memberCount = clampInt(3, 7, rng)

  const headAge = clampInt(25, 65, rng)
  const headDob = isoDateFromAge(headAge, rng)
  members.push({
    id: deterministicUuid(householdSeed + 1),
    name: headName,
    sex: headSex,
    relation: 'Self',
    age: headAge,
    dateOfBirth: headDob,
    skills: rng() < 0.5 ? pickN(rng, skillsList, clampInt(1, 3, rng)) : [],
  })

  if (memberCount >= 2) {
    const spouseAge = clampInt(Math.max(18, headAge - 8), headAge + 5, rng)
    const spouseSex = headSex === 'male' ? 'female' : 'male'
    const spouseName = makeName(rng, spouseSex, surname, usedNames, householdSeed + 100)
    const spouseDob = isoDateFromAge(spouseAge, rng)
    members.push({
      id: deterministicUuid(householdSeed + 2),
      name: spouseName,
      sex: spouseSex,
      relation: 'Spouse',
      age: spouseAge,
      dateOfBirth: spouseDob,
      skills: rng() < 0.5 ? pickN(rng, skillsList, clampInt(1, 3, rng)) : [],
    })
  }

  const childRelations: ('Son' | 'Daughter' | 'Mother' | 'Father' | 'Mother-in-law')[] = []
  for (let i = 2; i < memberCount; i++) {
    const r = rng()
    if (r < 0.45) childRelations.push('Son')
    else if (r < 0.9) childRelations.push('Daughter')
    else if (r < 0.95) {
      if (members.length === 2) {
        const elder = rng() < 0.5 ? 'Mother' : 'Father'
        childRelations.push(elder)
      } else {
        childRelations.push('Son')
      }
    } else {
      if (members.length === 2) childRelations.push('Mother-in-law')
      else childRelations.push('Daughter')
    }
  }

  for (let i = 0; i < childRelations.length; i++) {
    const relation = childRelations[i]
    const memberSeed = householdSeed + 10 + i
    let age: number
    let sex: 'female' | 'male' | 'other'

    if (relation === 'Son') {
      sex = 'male'
      age = clampInt(0, Math.max(0, headAge - 18), rng)
    } else if (relation === 'Daughter') {
      sex = 'female'
      age = clampInt(0, Math.max(0, headAge - 18), rng)
    } else if (relation === 'Mother' || relation === 'Mother-in-law') {
      sex = 'female'
      age = clampInt(headAge + 16, 90, rng)
    } else {
      sex = 'male'
      age = clampInt(headAge + 16, 90, rng)
    }

    const name = makeName(rng, sex, surname, usedNames, memberSeed)
    const dob = isoDateFromAge(age, rng)

    const member: SeedMember = {
      id: deterministicUuid(memberSeed),
      name,
      sex,
      relation,
      age,
      dateOfBirth: dob,
      skills: age >= 12 && rng() < 0.4 ? pickN(rng, skillsList, clampInt(1, 2, rng)) : [],
    }

    // Pregnancy: only adult females 18-45 with active gestation on 2026-12-01
    // Active gestation = LMP between ~40 weeks (2026-02-24) and ~4 weeks (2026-11-03) before reference date
    if (sex === 'female' && age >= 18 && age <= 45 && relation !== 'Mother' && relation !== 'Mother-in-law') {
      if (rng() < 0.08) {
        const lmpStart = new Date(Date.UTC(2026, 1, 24)) // 2026-02-24
        const lmpEnd = new Date(Date.UTC(2026, 10, 3))   // 2026-11-03
        const dayRange = (lmpEnd.getTime() - lmpStart.getTime()) / 86400000
        const offsetDays = Math.floor(rng() * (dayRange + 1))
        const lmpDate = new Date(lmpStart.getTime() + offsetDays * 86400000)
        const highRisk = rng() < 0.35
        const reasons = highRisk
          ? pickN(rng, pregnancyRiskReasons, clampInt(1, 3, rng))
          : []
        member.pregnancy = {
          lmp: lmpDate.toISOString().split('T')[0],
          highRisk,
          reasons,
        }
      }
    }

    // Nutrition: only under-five children
    if (age < 5 && (relation === 'Son' || relation === 'Daughter')) {
      if (rng() < 0.3 || (householdSeed % 17 === 3)) {
        const weightKg = Math.round((3 + rng() * 12) * 10) / 10
        const heightCm = Math.round((50 + rng() * 50) * 10) / 10
        const muacCm = Math.round((9.5 + rng() * 5) * 10) / 10
        let status: 'SAM' | 'MAM' | 'Normal'
        if (muacCm < 11.5) status = 'SAM'
        else if (muacCm < 12.5) status = 'MAM'
        else status = 'Normal'
        member.nutrition = {
          status,
          weightKg,
          heightCm,
          muacCm,
        }
      }
    }

    members.push(member)
  }

  return members
}

export function generateHouseholds(
  inputVillages: SeedVillage[],
  householdsPerVillage: number,
  seed = 42
): SeedHousehold[] {
  const totalHouseholds = inputVillages.length * householdsPerVillage
  if (totalHouseholds > MAX_SEED_HOUSEHOLDS) {
    throw new Error(
      `Cannot generate more than ${MAX_SEED_HOUSEHOLDS} households total (requested ${totalHouseholds} from ${inputVillages.length} villages × ${householdsPerVillage} each)`
    )
  }

  const households: SeedHousehold[] = []
  const legacyVillageCount = 5
  const legacyHouseholdsPerVillage = 12
  let nextExpandedPhone = SEED_PHONE_MIN + legacyVillageCount * legacyHouseholdsPerVillage

  for (let v = 0; v < inputVillages.length; v++) {
    const village = inputVillages[v]
    const usedNames = new Set<string>()

    for (let h = 0; h < householdsPerVillage; h++) {
      const householdSeed = makeSeed(seed, v, h)
      const hhRng = makeRng(householdSeed)
      const surname = pick(hhRng, surnames)
      const headSex: 'female' | 'male' = hhRng() > 0.15 ? 'male' : 'female'
      const headName = makeName(hhRng, headSex, surname, usedNames, householdSeed + 500)
      // Keep the original 5 × 12 demo assignments stable when expanding the dataset.
      const phoneNumber = v < legacyVillageCount && h < legacyHouseholdsPerVillage
        ? SEED_PHONE_MIN + v * legacyHouseholdsPerVillage + h
        : nextExpandedPhone++
      const phone = String(phoneNumber)

      const members = generateMembers(hhRng, headName, headSex, surname, usedNames, householdSeed)

      const waterLinkSlotIndex = clampInt(0, 3, hhRng)
      const preferredLanguage = hhRng() < 0.85 ? 'Odia' : 'English'

      const id = deterministicUuid(householdSeed)
      const code = `${village.districtCode}-${village.blockCode}-${village.gpCode}-${village.villageCode}-${String(h + 1).padStart(4, '0')}`

      households.push({
        id,
        code,
        village,
        headName,
        phone,
        preferredLanguage,
        waterLinkSlotIndex,
        members,
      })
    }
  }

  return households
}

export function validateSeedHouseholds(households: SeedHousehold[]): string[] {
  const errors: string[] = []

  for (const hh of households) {
    const hhLabel = `${hh.code} (${hh.id})`

    if (!hh.id || hh.id.length === 0) {
      errors.push(`${hhLabel}: missing household id`)
    }
    if (!hh.code || hh.code.length === 0) {
      errors.push(`${hhLabel}: missing household code`)
    }
    if (hh.code.includes('DEMO')) {
      errors.push(`${hhLabel}: code contains DEMO placeholder`)
    }

    // Village validation
    if (!hh.village.stateCode || !hh.village.districtCode || !hh.village.blockCode || !hh.village.gpCode || !hh.village.villageCode) {
      errors.push(`${hhLabel}: missing location codes`)
    }
    if (hh.village.stateCode === '21' && (!hh.village.stateNameEn || !hh.village.stateNameOr)) {
      errors.push(`${hhLabel}: missing state names`)
    }
    if (!hh.village.districtNameEn) {
      errors.push(`${hhLabel}: missing district English name`)
    }
    if (!hh.village.blockNameEn) {
      errors.push(`${hhLabel}: missing block English name`)
    }
    if (!hh.village.gpNameEn) {
      errors.push(`${hhLabel}: missing GP English name`)
    }
    if (!hh.village.villageNameEn) {
      errors.push(`${hhLabel}: missing village English name`)
    }

    // Phone validation
    const phoneNum = Number(hh.phone)
    if (!/^\d{10}$/.test(hh.phone) || phoneNum < SEED_PHONE_MIN || phoneNum > SEED_PHONE_MAX) {
      errors.push(`${hhLabel}: phone ${hh.phone} is not in reserved demo range ${SEED_PHONE_MIN}-${SEED_PHONE_MAX}`)
    }

    if (!hh.headName || hh.headName.trim().length === 0) {
      errors.push(`${hhLabel}: missing head name`)
    }

    if (!hh.members || hh.members.length === 0) {
      errors.push(`${hhLabel}: no members`)
      continue
    }

    const headMembers = hh.members.filter((m) => m.relation === 'Self')
    if (headMembers.length !== 1) {
      errors.push(`${hhLabel}: expected exactly one Self member, found ${headMembers.length}`)
    }

    const head = headMembers[0]
    if (head) {
      if (head.age < 18) {
        errors.push(`${hhLabel}: head age ${head.age} is below 18`)
      }
      if (head.name !== hh.headName) {
        errors.push(`${hhLabel}: head name mismatch: household.headName=${hh.headName}, member.name=${head.name}`)
      }
    }

    const spouseMembers = hh.members.filter((m) => m.relation === 'Spouse')
    for (const spouse of spouseMembers) {
      if (spouse.age < 18) {
        errors.push(`${hhLabel}: spouse ${spouse.name} age ${spouse.age} is below 18`)
      }
      if (head && spouse.age > head.age + 15) {
        errors.push(`${hhLabel}: spouse ${spouse.name} age ${spouse.age} implausible vs head age ${head.age}`)
      }
      if (head && spouse.age < head.age - 15) {
        errors.push(`${hhLabel}: spouse ${spouse.name} age ${spouse.age} implausible vs head age ${head.age}`)
      }
    }

    for (const m of hh.members) {
      if (m.age < 0 || m.age > 120) {
        errors.push(`${hhLabel}: member ${m.name} has invalid age ${m.age}`)
      }

      if (!m.dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(m.dateOfBirth)) {
        errors.push(`${hhLabel}: member ${m.name} has invalid date of birth ${m.dateOfBirth}`)
      } else {
        const dob = new Date(m.dateOfBirth + 'T00:00:00Z')
        const reference = new Date('2026-12-01T00:00:00Z')
        if (Number.isNaN(dob.getTime()) || dob.toISOString().slice(0, 10) !== m.dateOfBirth) {
          errors.push(`${hhLabel}: member ${m.name} has invalid calendar date of birth ${m.dateOfBirth}`)
        } else {
          let actualAge = reference.getUTCFullYear() - dob.getUTCFullYear()
          const beforeBirthday =
            reference.getUTCMonth() < dob.getUTCMonth() ||
            (reference.getUTCMonth() === dob.getUTCMonth() && reference.getUTCDate() < dob.getUTCDate())
          if (beforeBirthday) actualAge--
          if (actualAge !== m.age) {
            errors.push(
              `${hhLabel}: member ${m.name} age ${m.age} does not match date of birth ${m.dateOfBirth} on 2026-12-01 (actual ${actualAge})`
            )
          }
        }
      }

      if (m.relation === 'Son' && m.sex !== 'male') {
        errors.push(`${hhLabel}: Son ${m.name} has sex ${m.sex}, expected male`)
      }
      if (m.relation === 'Daughter' && m.sex !== 'female') {
        errors.push(`${hhLabel}: Daughter ${m.name} has sex ${m.sex}, expected female`)
      }

      if (m.relation === 'Mother' || m.relation === 'Mother-in-law' || m.relation === 'Father') {
        if (head && m.age < head.age + 16) {
          errors.push(`${hhLabel}: ${m.relation} ${m.name} age ${m.age} should be >= head age ${head.age} + 16`)
        }
      }

      if (m.relation === 'Son' || m.relation === 'Daughter') {
        if (head && m.age >= head.age) {
          errors.push(`${hhLabel}: ${m.relation} ${m.name} age ${m.age} should be < head age ${head.age}`)
        }
      }

      if (m.pregnancy) {
        if (m.sex !== 'female') {
          errors.push(`${hhLabel}: pregnancy on non-female member ${m.name}`)
        }
        if (m.age < 18 || m.age > 45) {
          errors.push(`${hhLabel}: pregnancy member ${m.name} age ${m.age} not in 18-45 range`)
        }
        if (!m.pregnancy.lmp || !/^\d{4}-\d{2}-\d{2}$/.test(m.pregnancy.lmp)) {
          errors.push(`${hhLabel}: pregnancy member ${m.name} has invalid LMP ${m.pregnancy.lmp}`)
        } else {
          const lmpDate = new Date(m.pregnancy.lmp + 'T00:00:00Z')
          const refDate = new Date('2026-12-01T00:00:00Z')
          const daysDiff = (refDate.getTime() - lmpDate.getTime()) / 86400000
          const weeksDiff = daysDiff / 7
          if (weeksDiff < 4 || weeksDiff > 40) {
            errors.push(
              `${hhLabel}: pregnancy member ${m.name} LMP ${m.pregnancy.lmp} gestation ${weeksDiff.toFixed(1)} weeks not in active range 4-40 on 2026-12-01`
            )
          }
        }
        if (m.pregnancy.highRisk && (!m.pregnancy.reasons || m.pregnancy.reasons.length === 0)) {
          errors.push(`${hhLabel}: high-risk pregnancy ${m.name} missing reasons`)
        }
      }

      if (m.nutrition) {
        if (m.age >= 5) {
          errors.push(`${hhLabel}: nutrition data on member ${m.name} age ${m.age} (must be under 5)`)
        }
        if (!['SAM', 'MAM', 'Normal'].includes(m.nutrition.status)) {
          errors.push(`${hhLabel}: nutrition member ${m.name} has invalid status ${m.nutrition.status}`)
        }
        if (m.nutrition.weightKg <= 0 || m.nutrition.heightCm <= 0 || m.nutrition.muacCm <= 0) {
          errors.push(`${hhLabel}: nutrition member ${m.name} has invalid measurements`)
        }
      }

      if (!m.id || m.id.length === 0) {
        errors.push(`${hhLabel}: member ${m.name} missing id`)
      }
      if (!m.name || m.name.trim().length === 0) {
        errors.push(`${hhLabel}: member missing name`)
      }
    }

    // Check unique names within household
    const namesInHousehold = new Set<string>()
    for (const m of hh.members) {
      if (namesInHousehold.has(m.name)) {
        errors.push(`${hhLabel}: duplicate member name ${m.name} within household`)
      }
      namesInHousehold.add(m.name)
    }
  }

  // Check unique head names per village
  const villageHeadNames = new Map<string, Set<string>>()
  for (const hh of households) {
    const vKey = hh.village.villageCode
    if (!villageHeadNames.has(vKey)) {
      villageHeadNames.set(vKey, new Set())
    }
    const set = villageHeadNames.get(vKey)!
    if (set.has(hh.headName)) {
      errors.push(`Village ${vKey}: duplicate head name ${hh.headName}`)
    }
    set.add(hh.headName)
  }

  // Check unique IDs globally
  const ids = new Set<string>()
  for (const hh of households) {
    if (ids.has(hh.id)) {
      errors.push(`Duplicate household id ${hh.id}`)
    }
    ids.add(hh.id)
    for (const m of hh.members) {
      if (ids.has(m.id)) {
        errors.push(`Duplicate member id ${m.id}`)
      }
      ids.add(m.id)
    }
  }

  // Check unique phones globally
  const phones = new Set<string>()
  for (const hh of households) {
    if (phones.has(hh.phone)) {
      errors.push(`Duplicate phone ${hh.phone}`)
    }
    phones.add(hh.phone)
  }

  return errors
}

export { villages as defaultVillages }
