import { Navigate, useNavigate, useParams } from 'react-router'
import { EmptyState } from '../components/ui'
import { canAccessModule } from '../lib/access'
import { useApp } from '../store/AppContext'
import type { ModuleKey } from '../types'
import { HealthModule } from './modules/HealthModule'
import { MaternalModule } from './modules/MaternalModule'
import { TelemedModule } from './modules/TelemedModule'
import { WaterModule } from './modules/WaterModule'
import { NutritionModule } from './modules/NutritionModule'
import { SanitationModule } from './modules/SanitationModule'
import { EducationModule } from './modules/EducationModule'
import { SkillsModule } from './modules/SkillsModule'
import { SafetyModule } from './modules/SafetyModule'
import { DisasterModule } from './modules/DisasterModule'

const modules: Record<ModuleKey, () => React.JSX.Element> = {
  health: HealthModule,
  maternal: MaternalModule,
  telemed: TelemedModule,
  water: WaterModule,
  nutrition: NutritionModule,
  sanitation: SanitationModule,
  education: EducationModule,
  skills: SkillsModule,
  safety: SafetyModule,
  disaster: DisasterModule,
}

export default function ModulePage() {
  const { module } = useParams<{ module: string }>()
  const { activeRole } = useApp()
  const navigate = useNavigate()
  if (!module || !(module in modules)) return <Navigate to="/dashboard" replace />
  const moduleKey = module as ModuleKey
  if (!canAccessModule(activeRole, moduleKey)) return <div className="page"><EmptyState title="This role does not have module access" description="Return to the dashboard or ask a Super Admin to review the role permission matrix." actionLabel="Back to dashboard" onAction={() => navigate('/dashboard')} /></div>
  const Component = modules[moduleKey]
  return <Component />
}
