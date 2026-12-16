import type {
  AppData,
  Household,
  HouseholdMember,
  WaterSource,
  TimelineEvent,
  AlertItem,
  OutboxItem,
  TelemedicineCase,
  Complaint,
  SupportTicket,
  AuditEntry,
} from '@/types'

// Deterministic pseudo-random using a simple LCG so data is reproducible.
function makeRng(seed: number) {
  let s = seed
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

const surnames = [
  'Behera',
  'Sahoo',
  'Rout',
  'Mohanty',
  'Jena',
  'Das',
  'Nayak',
  'Panda',
  'Pradhan',
  'Samal',
  'Biswal',
  'Barik',
  'Khuntia',
  'Sahu',
  'Patra',
  'Swain',
  'Mishra',
  'Satpathy',
]

const maleFirst = [
  'Ramakant',
  'Suresh',
  'Bijay',
  'Pradeep',
  'Ramesh',
  'Ganesh',
  'Arun',
  'Sanjay',
  'Dilip',
  'Manoj',
  'Hemanta',
  'Prafulla',
  'Niranjan',
  'Kishore',
  'Srikant',
]

const femaleFirst = [
  'Sunita',
  'Pramila',
  'Gitanjali',
  'Laxmi',
  'Sabitri',
  'Manjula',
  'Pratima',
  'Minati',
  'Bharati',
  'Sasmita',
  'Sanjukta',
  'Jayanti',
  'Kamala',
  'Puspalata',
  'Subhadra',
]

const relations = ['Self', 'Spouse', 'Son', 'Daughter', 'Mother', 'Father', 'Mother-in-law']
const vulnerabilitiesList = [
  'Elderly alone',
  'Chronic illness',
  'Disability',
  'Single parent',
  'Migrant worker household',
  'Low income',
]
const skillsList = [
  'Agriculture',
  'Tailoring',
  'Carpentry',
  'Fishing',
  'Midwifery',
  'Teaching',
  'Driving',
  'Weaving',
  'Cattle rearing',
]

const villages = [
  { block: 'Jatni', gp: 'Jatni', village: 'Chhanaghar', latBase: 20.17, lngBase: 85.7 },
  { block: 'Balipatna', gp: 'Balipatna', village: 'Balipatna', latBase: 20.1, lngBase: 85.75 },
  { block: 'Begunia', gp: 'Begunia', village: 'Begunia', latBase: 20.25, lngBase: 85.55 },
]

function makeId(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(4, '0')}`
}

function isoDate(dayOffset: number): string {
  const d = new Date('2026-12-01T08:00:00Z')
  d.setDate(d.getDate() + dayOffset)
  return d.toISOString()
}

function createHouseholds(): {
  households: Household[]
  waterSourceLinks: Record<string, string[]>
} {
  const households: Household[] = []
  const waterSourceLinks: Record<string, string[]> = {}
  let idCounter = 1

  for (let v = 0; v < villages.length; v++) {
    const vil = villages[v]
    const rng = makeRng(1000 + v)

    for (let h = 0; h < 20; h++) {
      const hhId = makeId('HH', idCounter)
      const surname = pick(rng, surnames)
      const headName = `${pick(rng, maleFirst)} ${surname}`
      const phone = `98765${String(10000 + idCounter).slice(1)}`
      const memberCount = 3 + Math.floor(rng() * 5)
      const members: HouseholdMember[] = []

      for (let m = 0; m < memberCount; m++) {
        const isFemale = rng() > 0.48
        const age = m === 0 ? 28 + Math.floor(rng() * 35) : Math.floor(rng() * 75)
        const name = isFemale
          ? `${pick(rng, femaleFirst)} ${surname}`
          : `${pick(rng, maleFirst)} ${surname}`
        const relation = m === 0 ? 'Self' : pick(rng, relations.slice(1))
        const vulnerabilities = rng() < 0.25 ? pickN(rng, vulnerabilitiesList, 1 + Math.floor(rng() * 2)) : []
        const skills = rng() < 0.4 ? pickN(rng, skillsList, 1 + Math.floor(rng() * 2)) : []

        let pregnancy: HouseholdMember['pregnancy']
        let nutrition: HouseholdMember['nutrition']

        // High-risk pregnancy: ~5% of households
        if (m === 0 && rng() < 0.05) {
          pregnancy = {
            lmp: '2026-06-15',
            highRisk: true,
            reasons: ['Previous C-section', 'Anaemia'],
            familyContact: `98765${String(10000 + idCounter + 1).slice(1)}`,
          }
        }

        // SAM/MAM child: guarantee a few cases deterministically + random chance
        const isGuaranteedNutritionCase =
          m > 0 && (idCounter % 10 === 3 || idCounter % 15 === 7) && age < 5
        if (isGuaranteedNutritionCase || (age < 5 && rng() < 0.25)) {
          const muac = 10.2 + rng() * 2.8
          nutrition = {
            status: muac < 11.5 ? 'SAM' : 'MAM',
            weightKg: Math.round((7 + rng() * 5) * 10) / 10,
            heightCm: Math.round((65 + rng() * 35) * 10) / 10,
            muacCm: Math.round(muac * 10) / 10,
          }
        }

        members.push({
          id: makeId('M', idCounter * 100 + m),
          name,
          age,
          sex: isFemale ? 'female' : 'male',
          relation,
          vulnerabilities,
          pregnancy,
          nutrition,
          skills,
        })
      }

      // Assign water sources deterministically
      const wsIds: string[] = []
      const primaryWs = `WS-${String((v % 3) + 1).padStart(3, '0')}`
      wsIds.push(primaryWs)
      if (rng() < 0.3) {
        const secondaryWs = `WS-${String(((v + 1) % 3) + 1).padStart(3, '0')}`
        wsIds.push(secondaryWs)
      }

      for (const wsId of wsIds) {
        if (!waterSourceLinks[wsId]) waterSourceLinks[wsId] = []
        waterSourceLinks[wsId].push(hhId)
      }

      households.push({
        id: hhId,
        code: `D362-B${v + 1}-GP${v + 1}-V${h + 1}-DEMO`,
        headName,
        phone,
        language: 'Odia',
        location: {
          stateCode: '21',
          districtCode: '362',
          district: 'Khordha',
          blockCode: `B${v + 1}-DEMO`,
          block: vil.block,
          gpCode: `GP${v + 1}-DEMO`,
          gp: vil.gp,
          villageCode: `V${h + 1}-DEMO`,
          village: vil.village,
        },
        members,
        waterSourceIds: wsIds,
        coordinates: [
          Math.round((vil.latBase + (rng() - 0.5) * 0.04) * 10000) / 10000,
          Math.round((vil.lngBase + (rng() - 0.5) * 0.04) * 10000) / 10000,
        ],
        updatedAt: isoDate(idCounter % 30),
      })

      idCounter++
    }
  }

  return { households, waterSourceLinks }
}

function createWaterSources(links: Record<string, string[]>): WaterSource[] {
  const sources: WaterSource[] = [
    {
      id: 'WS-001',
      name: 'Tube well near Chhanaghar',
      type: 'Tube well',
      location: {
        stateCode: '21',
        districtCode: '362',
        district: 'Khordha',
        blockCode: 'B1-DEMO',
        block: 'Jatni',
        gpCode: 'GP1-DEMO',
        gp: 'Jatni',
        villageCode: 'V1-DEMO',
        village: 'Chhanaghar',
      },
      linkedHouseholdIds: links['WS-001'] ?? [],
      status: 'unsafe',
      lastTested: '2026-12-10T10:00:00Z',
      readings: { ph: 8.9, tds: 620, fluoride: 0.8, arsenic: 0.015, iron: 0.4, ecoli: 12 },
    },
    {
      id: 'WS-002',
      name: 'Piped supply Balipatna',
      type: 'Piped supply',
      location: {
        stateCode: '21',
        districtCode: '362',
        district: 'Khordha',
        blockCode: 'B2-DEMO',
        block: 'Balipatna',
        gpCode: 'GP2-DEMO',
        gp: 'Balipatna',
        villageCode: 'V1-DEMO',
        village: 'Balipatna',
      },
      linkedHouseholdIds: links['WS-002'] ?? [],
      status: 'safe',
      lastTested: '2026-12-05T09:00:00Z',
      readings: { ph: 7.2, tds: 180, fluoride: 0.4, arsenic: 0.002, iron: 0.2, ecoli: 0 },
    },
    {
      id: 'WS-003',
      name: 'Open well Begunia',
      type: 'Open well',
      location: {
        stateCode: '21',
        districtCode: '362',
        district: 'Khordha',
        blockCode: 'B3-DEMO',
        block: 'Begunia',
        gpCode: 'GP3-DEMO',
        gp: 'Begunia',
        villageCode: 'V1-DEMO',
        village: 'Begunia',
      },
      linkedHouseholdIds: links['WS-003'] ?? [],
      status: 'safe',
      lastTested: '2026-12-08T11:00:00Z',
      readings: { ph: 7.0, tds: 220, fluoride: 0.6, arsenic: 0.003, iron: 0.5, ecoli: 0 },
    },
    {
      id: 'WS-004',
      name: 'Standpost Jatni GP',
      type: 'Standpost',
      location: {
        stateCode: '21',
        districtCode: '362',
        district: 'Khordha',
        blockCode: 'B1-DEMO',
        block: 'Jatni',
        gpCode: 'GP1-DEMO',
        gp: 'Jatni',
        villageCode: 'V2-DEMO',
        village: 'Chhanaghar',
      },
      linkedHouseholdIds: links['WS-004'] ?? [],
      status: 'safe',
      lastTested: '2026-12-12T08:30:00Z',
      readings: { ph: 7.5, tds: 150, fluoride: 0.3, arsenic: 0.001, iron: 0.1, ecoli: 0 },
    },
  ]

  // Ensure link consistency: only include households that actually reference this source
  return sources.map((s) => ({
    ...s,
    linkedHouseholdIds: links[s.id] ?? [],
  }))
}

function createEvents(households: Household[]): TimelineEvent[] {
  const events: TimelineEvent[] = []
  const rng = makeRng(5000)

  // Household registrations
  for (const hh of households.slice(0, 5)) {
    events.push({
      id: makeId('EV', events.length + 1),
      householdId: hh.id,
      type: 'HouseholdRegistered',
      module: 'health',
      title: 'Household registered',
      detail: `${hh.headName} registered in ${hh.location.village}`,
      occurredAt: isoDate(events.length),
      actor: 'ASHA Rani',
      severity: 'ok',
      linkedRecordIds: [hh.id],
      idempotencyKey: `reg-${hh.id}`,
    })
  }

  // Pregnancy registrations
  const pregHhs = households.filter((h) => h.members.some((m) => m.pregnancy))
  for (const hh of pregHhs.slice(0, 3)) {
    const mem = hh.members.find((m) => m.pregnancy)!
    events.push({
      id: makeId('EV', events.length + 1),
      householdId: hh.id,
      type: 'PregnancyRegistered',
      module: 'maternal',
      title: 'Pregnancy registered',
      detail: `${mem.name} registered with LMP ${mem.pregnancy!.lmp}`,
      occurredAt: isoDate(events.length + 2),
      actor: 'ASHA Rani',
      severity: mem.pregnancy!.highRisk ? 'urgent' : 'attention',
      linkedRecordIds: [mem.id],
      idempotencyKey: `preg-${mem.id}`,
    })
  }

  // SAM classification
  const samHhs = households.filter((h) => h.members.some((m) => m.nutrition?.status === 'SAM'))
  for (const hh of samHhs.slice(0, 2)) {
    const mem = hh.members.find((m) => m.nutrition?.status === 'SAM')!
    events.push({
      id: makeId('EV', events.length + 1),
      householdId: hh.id,
      type: 'ChildClassifiedSAM',
      module: 'nutrition',
      title: 'Child classified SAM',
      detail: `${mem.name} (${mem.age}y) flagged SAM with MUAC ${mem.nutrition!.muacCm} cm`,
      occurredAt: isoDate(events.length + 5),
      actor: 'AWW Sunita',
      severity: 'urgent',
      linkedRecordIds: [mem.id],
      idempotencyKey: `sam-${mem.id}`,
    })
  }

  // Water test failed
  events.push({
    id: makeId('EV', events.length + 1),
    type: 'WaterTestFailed',
    module: 'water',
    title: 'Water test failed',
    detail: 'Tube well near Chhanaghar failed arsenic and E. coli thresholds',
    occurredAt: isoDate(events.length + 8),
    actor: 'Lab Technician',
    severity: 'urgent',
    linkedRecordIds: ['WS-001'],
    idempotencyKey: 'water-fail-ws001',
  })

  // Complaint filed
  events.push({
    id: makeId('EV', events.length + 1),
    type: 'ComplaintFiled',
    module: 'sanitation',
    title: 'Sanitation complaint filed',
    detail: 'Open drain overflowing near primary school in Balipatna',
    occurredAt: isoDate(events.length + 10),
    actor: 'Citizen',
    severity: 'attention',
    linkedRecordIds: [],
    idempotencyKey: 'complaint-drain-001',
  })

  // Disaster alert
  events.push({
    id: makeId('EV', events.length + 1),
    type: 'DisasterAlertIssued',
    module: 'disaster',
    title: 'Cyclone preparedness alert',
    detail: 'District issued cyclone alert for coastal blocks; shelters activated',
    occurredAt: isoDate(events.length + 12),
    actor: 'District Office',
    severity: 'urgent',
    linkedRecordIds: [],
    idempotencyKey: 'disaster-cyclone-dec26',
  })

  // Referral
  const refHh = pick(rng, households)
  events.push({
    id: makeId('EV', events.length + 1),
    householdId: refHh.id,
    type: 'ReferralCreated',
    module: 'health',
    title: 'Referral to CHC',
    detail: `Referred ${refHh.headName} to Khordha CHC for follow-up`,
    occurredAt: isoDate(events.length + 14),
    actor: 'ASHA Rani',
    severity: 'attention',
    linkedRecordIds: [refHh.id],
    idempotencyKey: `referral-${refHh.id}`,
  })

  // SOS
  const sosHh = pick(rng, households)
  events.push({
    id: makeId('EV', events.length + 1),
    householdId: sosHh.id,
    type: 'SOSTriggered',
    module: 'safety',
    title: 'SOS triggered',
    detail: `Emergency alert from ${sosHh.location.village}`,
    occurredAt: isoDate(events.length + 16),
    actor: sosHh.headName,
    severity: 'urgent',
    linkedRecordIds: [sosHh.id],
    idempotencyKey: `sos-${sosHh.id}`,
  })

  // Telemedicine packet
  events.push({
    id: makeId('EV', events.length + 1),
    type: 'TelemedicinePacketSent',
    module: 'telemed',
    title: 'Telemedicine packet sent',
    detail: 'Offline packet queued for doctor review',
    occurredAt: isoDate(events.length + 18),
    actor: 'ASHA Rani',
    severity: 'attention',
    linkedRecordIds: ['TM-001'],
    idempotencyKey: 'telemed-tm001',
  })

  return events
}

function createAlerts(): AlertItem[] {
  return [
    {
      id: 'AL-001',
      title: 'Unsafe water detected',
      detail: 'Tube well near Chhanaghar has high arsenic and E. coli. Use alternate source.',
      module: 'water',
      severity: 'urgent',
      createdAt: '2026-12-10T10:00:00Z',
      read: false,
      channel: 'in-app',
    },
    {
      id: 'AL-002',
      title: 'Cyclone preparedness',
      detail: 'Cyclone alert active. Shelter locations updated.',
      module: 'disaster',
      severity: 'urgent',
      createdAt: '2026-12-14T06:00:00Z',
      read: false,
      channel: 'SMS demo',
    },
    {
      id: 'AL-003',
      title: 'SAM child follow-up',
      detail: 'Two SAM children require weekly follow-up visits.',
      module: 'nutrition',
      severity: 'attention',
      createdAt: '2026-12-08T09:00:00Z',
      read: false,
      channel: 'in-app',
    },
    {
      id: 'AL-004',
      title: 'High-risk pregnancy',
      detail: 'Pramila Behera has high-risk pregnancy flagged. Ensure ANC schedule.',
      module: 'maternal',
      severity: 'attention',
      createdAt: '2026-12-06T11:00:00Z',
      read: false,
      channel: 'in-app',
    },
    {
      id: 'AL-005',
      title: 'Stock low',
      detail: 'ORS sachets below minimum stock at Jatni sub-centre.',
      module: 'health',
      severity: 'attention',
      createdAt: '2026-12-12T14:00:00Z',
      read: true,
      channel: 'in-app',
    },
  ]
}

function createOutbox(events: TimelineEvent[]): OutboxItem[] {
  return events.slice(0, 4).map((ev, i) => ({
    id: makeId('OB', i + 1),
    event: ev,
    status: i < 2 ? 'delivered' : 'queued',
    attempts: i < 2 ? 1 : 0,
    createdAt: ev.occurredAt,
  }))
}

function createTelemedicine(households: Household[]): TelemedicineCase[] {
  const rng = makeRng(6000)
  const hhs = pickN(rng, households, 2)
  return [
    {
      id: 'TM-001',
      householdId: hhs[0].id,
      memberId: hhs[0].members[0].id,
      chiefComplaint: 'Fever with chills for 3 days, headache',
      vitals: 'Temp 101.2 F, BP 118/76, HR 92',
      status: 'Queued offline',
      createdAt: '2026-12-09T07:30:00Z',
      attachmentNames: ['photo_throat.jpg'],
    },
    {
      id: 'TM-002',
      householdId: hhs[1].id,
      memberId: hhs[1].members[1]?.id ?? hhs[1].members[0].id,
      chiefComplaint: 'Persistent cough, weight loss over 2 months',
      vitals: 'Temp 99.1 F, BP 124/82, RR 22',
      status: 'Advice received',
      createdAt: '2026-12-05T10:00:00Z',
      attachmentNames: ['chest_xray.pdf'],
      doctorReply:
        'Recommend sputum test and referral to DTC. Start provisional ATT after confirmation.',
    },
  ]
}

function createComplaints(): Complaint[] {
  return [
    {
      id: 'CP-001',
      category: 'Sanitation',
      description: 'Open drain overflowing near primary school in Balipatna',
      village: 'Balipatna',
      status: 'Open',
      createdAt: '2026-12-03T09:00:00Z',
      slaHours: 72,
      photoName: 'drain_overflow.jpg',
    },
    {
      id: 'CP-002',
      category: 'Water',
      description: 'Hand pump at Begunia market non-functional for 5 days',
      village: 'Begunia',
      status: 'In progress',
      createdAt: '2026-12-07T08:00:00Z',
      slaHours: 48,
      photoName: 'broken_handpump.jpg',
    },
    {
      id: 'CP-003',
      category: 'Roads',
      description: 'Village road to Chhanaghar damaged after rain, unsafe for ambulances',
      village: 'Chhanaghar',
      status: 'Open',
      createdAt: '2026-12-11T16:00:00Z',
      slaHours: 120,
      photoName: 'road_damage.jpg',
    },
  ]
}

function createTickets(): SupportTicket[] {
  return [
    {
      id: 'TK-001',
      category: 'App crash',
      description: 'App crashes when opening water quality report on Android 14',
      page: '/water/report',
      status: 'Assigned',
      createdAt: '2026-12-04T11:00:00Z',
      requester: 'ASHA Rani',
    },
    {
      id: 'TK-002',
      category: 'Data sync',
      description: 'Household data not syncing after offline entry in Begunia',
      page: '/households/sync',
      status: 'Open',
      createdAt: '2026-12-10T13:00:00Z',
      requester: 'Panchayat Officer',
    },
  ]
}

function createAudit(): AuditEntry[] {
  return [
    {
      id: 'AU-001',
      actor: 'ASHA Rani',
      action: 'Registered household',
      target: 'HH-0001',
      location: 'Chhanaghar',
      createdAt: '2026-12-01T08:00:00Z',
    },
    {
      id: 'AU-002',
      actor: 'Lab Technician',
      action: 'Uploaded water test',
      target: 'WS-001',
      location: 'Jatni',
      createdAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'AU-003',
      actor: 'District Officer',
      action: 'Issued disaster alert',
      target: 'District 362',
      location: 'Khordha',
      createdAt: '2026-12-14T06:00:00Z',
    },
    {
      id: 'AU-004',
      actor: 'Citizen',
      action: 'Filed complaint',
      target: 'CP-001',
      location: 'Balipatna',
      createdAt: '2026-12-03T09:00:00Z',
    },
    {
      id: 'AU-005',
      actor: 'AWW Sunita',
      action: 'Classified SAM child',
      target: 'M-010002',
      location: 'Begunia',
      createdAt: '2026-12-08T09:30:00Z',
    },
  ]
}

export function createSeedData(): AppData {
  const { households, waterSourceLinks } = createHouseholds()
  const waterSources = createWaterSources(waterSourceLinks)
  const events = createEvents(households)
  const alerts = createAlerts()
  const outbox = createOutbox(events)
  const telemedicineCases = createTelemedicine(households)
  const complaints = createComplaints()
  const tickets = createTickets()
  const audit = createAudit()

  return {
    households,
    waterSources,
    events,
    alerts,
    outbox,
    telemedicineCases,
    complaints,
    tickets,
    audit,
  }
}
