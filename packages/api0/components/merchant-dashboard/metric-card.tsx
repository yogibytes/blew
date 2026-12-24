import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Sparkline } from '@/components/merchant-dashboard/dashboard-charts'

export function MetricCard({ label, value, delta, values }: { label: string; value: string; delta: string; values: readonly number[] }) {
  const trendingUp = delta.startsWith('+')
  return (
    <Card className="merchant-panel merchant-stat-card">
      <span className="merchant-stat-label">{label}</span>
      <div className="merchant-stat-value-row">
        <strong className="merchant-stat-value">{value}</strong>
        <span className="merchant-stat-delta">{delta !== '—' && (trendingUp ? <ArrowUpRight aria-hidden="true" /> : <ArrowDownRight aria-hidden="true" />)}{delta}</span>
      </div>
      <Sparkline values={values} />
    </Card>
  )
}
