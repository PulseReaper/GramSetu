import type { ModuleKey, Role } from '../types'

export const roleModules: Record<Role, ModuleKey[]> = {
  super_admin: ['health', 'maternal', 'telemed', 'sanitation', 'water', 'nutrition', 'education', 'skills', 'safety', 'disaster'],
  district_officer: ['health', 'maternal', 'telemed', 'sanitation', 'water', 'nutrition', 'education', 'skills', 'safety', 'disaster'],
  panchayat_officer: ['sanitation', 'water', 'disaster'],
  doctor: ['health', 'maternal', 'telemed', 'nutrition', 'disaster'],
  asha: ['health', 'maternal', 'telemed', 'water', 'nutrition', 'safety', 'disaster'],
  teacher: ['education'],
  citizen: ['telemed', 'sanitation', 'water', 'skills', 'safety', 'disaster'],
}

export function canAccessModule(role: Role, module: ModuleKey): boolean {
  return roleModules[role].includes(module)
}
