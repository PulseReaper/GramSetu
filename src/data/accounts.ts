import type { Role } from '../types'

export const roleLabels: Record<Role, string> = {
  super_admin: 'Super Admin',
  district_officer: 'District Officer',
  block_officer: 'Block Officer',
  panchayat_officer: 'Panchayat Officer',
  doctor: 'PHC Doctor',
  asha: 'ASHA Worker',
  teacher: 'Teacher',
  citizen: 'Citizen',
}
