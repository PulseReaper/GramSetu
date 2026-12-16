export interface District {
  code: string
  name: string
  coastal: boolean
  tribal: boolean
  households: number
  highRiskPregnancies: number
  samChildren: number
  unsafeWater: number
  openComplaints: number
  disasterReadiness: number
  trend30: number
  trend90: number
}

export const DEMO_DATA_NOTE =
  'Figures shown are synthetic demo data for illustration purposes and are not official statistics. Do not use for policy or clinical decisions.'

function syntheticFromCode(code: number, seed: number): number {
  const x = Math.sin(code * 12.9898 + seed * 78.233) * 43758.5453
  return Math.abs(x - Math.floor(x))
}

function intFromCode(code: number, seed: number, min: number, max: number): number {
  return Math.floor(syntheticFromCode(code, seed) * (max - min + 1)) + min
}

export const districts: District[] = [
  { code: '344', name: 'Angul', coastal: false, tribal: false },
  { code: '345', name: 'Balangir', coastal: false, tribal: false },
  { code: '346', name: 'Balasore', coastal: true, tribal: false },
  { code: '347', name: 'Bargarh', coastal: false, tribal: false },
  { code: '348', name: 'Bhadrak', coastal: false, tribal: false },
  { code: '349', name: 'Boudh', coastal: false, tribal: false },
  { code: '350', name: 'Cuttack', coastal: false, tribal: false },
  { code: '351', name: 'Deogarh', coastal: false, tribal: false },
  { code: '352', name: 'Dhenkanal', coastal: false, tribal: false },
  { code: '353', name: 'Gajapati', coastal: false, tribal: false },
  { code: '354', name: 'Ganjam', coastal: true, tribal: false },
  { code: '355', name: 'Jagatsinghpur', coastal: true, tribal: false },
  { code: '356', name: 'Jajpur', coastal: false, tribal: false },
  { code: '357', name: 'Jharsuguda', coastal: false, tribal: false },
  { code: '358', name: 'Kalahandi', coastal: false, tribal: false },
  { code: '359', name: 'Kandhamal', coastal: false, tribal: false },
  { code: '360', name: 'Kendrapara', coastal: true, tribal: false },
  { code: '361', name: 'Keonjhar', coastal: false, tribal: false },
  { code: '362', name: 'Khordha', coastal: false, tribal: false },
  { code: '363', name: 'Koraput', coastal: false, tribal: true },
  { code: '364', name: 'Malkangiri', coastal: false, tribal: true },
  { code: '365', name: 'Mayurbhanj', coastal: false, tribal: true },
  { code: '366', name: 'Nabarangpur', coastal: false, tribal: true },
  { code: '367', name: 'Nayagarh', coastal: false, tribal: false },
  { code: '368', name: 'Nuapada', coastal: false, tribal: false },
  { code: '369', name: 'Puri', coastal: true, tribal: false },
  { code: '370', name: 'Rayagada', coastal: false, tribal: true },
  { code: '371', name: 'Sambalpur', coastal: false, tribal: false },
  { code: '372', name: 'Subarnapur', coastal: false, tribal: false },
  { code: '373', name: 'Sundargarh', coastal: false, tribal: false },
].map((d) => {
  const codeNum = parseInt(d.code, 10)
  return {
    ...d,
    households: intFromCode(codeNum, 1, 80_000, 250_000),
    highRiskPregnancies: intFromCode(codeNum, 2, 120, 900),
    samChildren: intFromCode(codeNum, 3, 30, 250),
    unsafeWater: intFromCode(codeNum, 4, 5, 45),
    openComplaints: intFromCode(codeNum, 5, 2, 35),
    disasterReadiness: intFromCode(codeNum, 6, 35, 92),
    trend30: Math.round((syntheticFromCode(codeNum, 7) * 40 - 15) * 10) / 10,
    trend90: Math.round((syntheticFromCode(codeNum, 8) * 30 - 10) * 10) / 10,
  }
})
