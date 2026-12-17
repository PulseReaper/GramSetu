import type { CSSProperties } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { DashboardResponse } from '@contracts/api'
import { EmptyState, Panel, PanelHeader } from './ui'

export type AttentionMetric = 'highRiskPregnancies' | 'samChildren' | 'unsafeWaterSources' | 'openComplaints'

const tooltipStyle: CSSProperties = {
  backgroundColor: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  borderRadius: 6,
  color: 'var(--color-text)',
  fontSize: 12,
}

const metricColours: Record<AttentionMetric, string> = {
  highRiskPregnancies: 'var(--chart-3)',
  samChildren: 'var(--chart-2)',
  unsafeWaterSources: 'var(--chart-4)',
  openComplaints: 'var(--chart-1)',
}

const compositionLabels: Record<AttentionMetric, string> = {
  highRiskPregnancies: 'High-risk pregnancies',
  samChildren: 'SAM children',
  unsafeWaterSources: 'Unsafe water sources',
  openComplaints: 'Open complaints',
}

export function DashboardAnalytics({ data, metric, metricLabel }: {
  data?: DashboardResponse
  metric: AttentionMetric
  metricLabel: string
}) {
  if (!data) return null

  const ranked = data.children
    .map((child) => ({
      code: child.code,
      name: child.nameOr ?? child.nameEn,
      value: child.metrics[metric],
    }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
    .slice(0, 8)
  const composition = (Object.keys(compositionLabels) as AttentionMetric[]).map((key) => ({
    key,
    name: compositionLabels[key],
    value: data.metrics[key],
    colour: metricColours[key],
  }))
  const attentionTotal = composition.reduce((total, item) => total + item.value, 0)
  const rankedHeight = Math.max(230, ranked.length * 38 + 42)

  return <section className="dashboard-analytics" aria-label="Live programme analysis">
    <Panel flush>
      <PanelHeader title="Location ranking" description={`Highest ${metricLabel.toLowerCase()} counts in the current LGD page · real zeroes included`} />
      {ranked.length ? <>
        <div className="analytics-chart" role="img" aria-label={`Ranked ${metricLabel} values for ${ranked.length} child locations`}>
          <ResponsiveContainer width="100%" height={rankedHeight}>
            <BarChart data={ranked} layout="vertical" margin={{ top: 8, right: 24, left: 4, bottom: 8 }}>
              <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={{ fill: 'var(--color-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--chart-grid)' }} tickLine={{ stroke: 'var(--chart-grid)' }} />
              <YAxis type="category" dataKey="name" width={112} tick={{ fill: 'var(--color-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'var(--color-text)', fontWeight: 600 }} itemStyle={{ color: 'var(--color-text-secondary)' }} cursor={{ fill: 'var(--color-surface-subtle)' }} />
              <Bar dataKey="value" name={metricLabel} fill={metricColours[metric]} radius={[0, 3, 3, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="sr-only"><table><caption>{metricLabel} by child location</caption><thead><tr><th>Location</th><th>LGD code</th><th>{metricLabel}</th></tr></thead><tbody>{ranked.map((item) => <tr key={item.code}><td>{item.name}</td><td>{item.code}</td><td>{item.value}</td></tr>)}</tbody></table></div>
      </> : <EmptyState title="No child locations at this level" description="The current-scope attention chart still uses live records. Drill back to compare child locations." />}
    </Panel>

    <Panel flush>
      <PanelHeader title="Current-scope attention mix" description={`${data.scope.name} · flagged record counts, not population rates`} />
      {attentionTotal > 0 ? <div className="analytics-chart composition-chart" role="img" aria-label={`${attentionTotal} flagged records across four attention categories`}>
        <ResponsiveContainer width="100%" height={218}>
          <PieChart>
            <Pie data={composition} dataKey="value" nameKey="name" innerRadius={55} outerRadius={82} paddingAngle={2} stroke="var(--color-surface)" strokeWidth={2} isAnimationActive={false}>
              {composition.map((item) => <Cell key={item.key} fill={item.colour} />)}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'var(--color-text)' }} itemStyle={{ color: 'var(--color-text-secondary)' }} />
          </PieChart>
        </ResponsiveContainer>
      </div> : <div className="analytics-zero"><strong>No flagged records</strong><span>All four categories are live zeroes in this scope.</span></div>}
      <ul className="composition-legend" aria-label="Attention category values">
        {composition.map((item) => <li key={item.key}><span><i style={{ backgroundColor: item.colour }} aria-hidden="true" />{item.name}</span><strong>{item.value.toLocaleString('en-IN')}</strong></li>)}
      </ul>
    </Panel>
  </section>
}
