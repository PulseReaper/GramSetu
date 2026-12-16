import type { DemoAccount, Role } from '../types'

export const demoAccounts: DemoAccount[] = [
  { role: 'super_admin', name: 'State Programme Admin', email: 'admin@gramsetu.demo', password: 'Demo@123', location: 'Odisha · State' },
  { role: 'district_officer', name: 'Khordha District Officer', email: 'district@gramsetu.demo', password: 'Demo@123', location: 'Khordha · District' },
  { role: 'panchayat_officer', name: 'Jatni Panchayat Officer', email: 'panchayat@gramsetu.demo', password: 'Demo@123', location: 'Jatni · Gram Panchayat' },
  { role: 'doctor', name: 'Dr. Ananya Mohanty', email: 'doctor@gramsetu.demo', password: 'Demo@123', location: 'Jatni CHC · Telemedicine' },
  { role: 'asha', name: 'Sunita Behera · ASHA', email: 'asha@gramsetu.demo', password: 'Demo@123', location: 'Chhanaghar · Field area' },
  { role: 'teacher', name: 'Prakash Das · Teacher', email: 'teacher@gramsetu.demo', password: 'Demo@123', location: 'Chhanaghar UP School' },
  { role: 'citizen', name: 'Mamata Nayak', email: 'citizen@gramsetu.demo', password: 'Demo@123', location: 'Chhanaghar · Household 001' },
]

export const roleLabels: Record<Role, string> = {
  super_admin: 'Super Admin',
  district_officer: 'District / Block Officer',
  panchayat_officer: 'Panchayat Officer',
  doctor: 'PHC Doctor',
  asha: 'ASHA / Field Worker',
  teacher: 'Teacher',
  citizen: 'Villager / Citizen',
}

export function accountForRole(role: Role): DemoAccount {
  return demoAccounts.find((account) => account.role === role) ?? demoAccounts[0]
}
