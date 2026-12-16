import type { ModuleKey, Role } from '../types'

export const roleModules: Record<Role, ModuleKey[]> = {
  super_admin: ['health', 'maternal', 'telemed', 'sanitation', 'water', 'nutrition', 'education', 'skills', 'safety', 'disaster'],
  district_officer: ['sanitation', 'water', 'safety', 'disaster'],
  block_officer: ['sanitation', 'water', 'disaster'],
  panchayat_officer: ['sanitation', 'water', 'safety', 'disaster'],
  doctor: ['telemed'],
  asha: ['health', 'maternal', 'telemed', 'water', 'nutrition', 'disaster'],
  teacher: ['education'],
  citizen: ['sanitation', 'skills', 'safety', 'disaster'],
}

export function canAccessModule(role: Role, module: ModuleKey): boolean {
  return roleModules[role].includes(module)
}

export function canUseDashboard(role: Role): boolean {
  return role !== 'citizen'
}

export function canUseHouseholdRegister(role: Role): boolean {
  return role === 'super_admin' || role === 'asha'
}

export function canReviewStaff(role: Role): boolean {
  return role === 'super_admin' || role === 'district_officer' || role === 'block_officer'
}

export function canReadProgrammePages(role: Role): boolean {
  return role !== 'citizen' && role !== 'doctor' && role !== 'teacher' && role !== 'asha'
}
