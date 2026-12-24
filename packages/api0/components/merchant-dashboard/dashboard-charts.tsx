'use client'

import { useState } from 'react'
import type { PaymentStatus } from '@/lib/merchant/mock-data'

const statusColors: Record<PaymentStatus, string> = {
  paid: '#f5f3ea',
  processing: '#b7a4da',
  expired: '#777777',
  mismatch: '#d8877d',
  paid_late: '#b7a4da',
  refunded: '#8b8b8b',
}

function linePoints(values: readonly number[], width: number, height: number, padding = 6, maximum = Math.max(...values, 1)) {
  if (!values.length) return ''
  return values.map((value, index) => {
    const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width
    const y = height - padding - (value / maximum) * (height - padding * 2)
    return `${x},${y}`
  }).join(' ')
}

function areaPath(points: string, width: number, height: number) {
  if (!points) return ''
  const coordinates = points.split(' ')
  const firstX = coordinates[0].split(',')[0]
  const lastX = coordinates[coordinates.length - 1].split(',')[0]
  return `M ${firstX},${height} L ${coordinates.join(' L ')} L ${lastX},${height} Z`
}

export function Sparkline({ values }: { values: readonly number[] }) {
  const points = linePoints(values, 200, 48, 4)
  return <svg className="merchant-sparkline" viewBox="0 0 200 48" role="img" aria-label="Recent activity trend" preserveAspectRatio="none">
    <path d={areaPath(points, 200, 48)} fill="rgba(245,243,234,.08)" />
    <polyline points={points} fill="none" stroke="rgba(245,243,234,.76)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
  </svg>
}

export function PaymentVolumeChart({ data }: { data: Array<{ label: string; sol: number; usdc: number }> }) {
  const [period, setPeriod] = useState<'7D' | '30D' | '90D'>('30D')
  const [asset, setAsset] = useState<'ALL' | 'SOL' | 'USDC'>('ALL')
  const points = period === '7D' ? data.slice(-2) : period === '30D' ? data.slice(-5) : data
  const maximum = Math.max(1, ...points.flatMap((point) => [point.sol, point.usdc]))
  const solPoints = linePoints(points.map((point) => point.sol), 320, 160, 12, maximum)
  const usdcPoints = linePoints(points.map((point) => point.usdc), 320, 160, 12, maximum)
  const solArea = areaPath(solPoints, 320, 160)
  const usdcArea = areaPath(usdcPoints, 320, 160)

  return <div className="merchant-chart-wrap">
    <svg className="merchant-volume-chart" viewBox="0 0 320 180" role="img" aria-label={`Payment volume chart for ${period}`} preserveAspectRatio="none">
      {[0.25, 0.5, 0.75, 1].map((fraction) => <line key={fraction} x1="0" x2="320" y1={160 - fraction * 148} y2={160 - fraction * 148} stroke="rgba(255,255,255,.08)" strokeDasharray="3 5" />)}
      {asset !== 'USDC' && <path d={solArea} fill="rgba(245,243,234,.08)" />}
      {asset !== 'USDC' && <polyline points={solPoints} fill="none" stroke="#f5f3ea" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
      {asset !== 'SOL' && <path d={usdcArea} fill="rgba(245,243,234,.035)" />}
      {asset !== 'SOL' && <polyline points={usdcPoints} fill="none" stroke="rgba(245,243,234,.52)" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />}
      {points.map((point, index) => <text key={point.label} x={points.length === 1 ? 160 : index * (320 / (points.length - 1))} y="177" fill="rgba(245,243,234,.48)" fontSize="9" textAnchor="middle">{point.label}</text>)}
      <title>Payment volume, maximum plotted value ${maximum.toLocaleString()}</title>
    </svg>
    <div className="merchant-chart-controls">
      <div className="merchant-chart-switch" role="group" aria-label="Chart period">
        {(['7D', '30D', '90D'] as const).map((value) => <button key={value} type="button" aria-pressed={period === value} className={period === value ? 'is-selected' : ''} onClick={() => setPeriod(value)}>{value}</button>)}
      </div>
      <div className="merchant-chart-switch" role="group" aria-label="Payment currency">
        {(['ALL', 'SOL', 'USDC'] as const).map((value) => <button key={value} type="button" aria-pressed={asset === value} className={asset === value ? 'is-selected' : ''} onClick={() => setAsset(value)}>{value === 'ALL' ? 'All assets' : value}</button>)}
      </div>
    </div>
  </div>
}

export function PaymentStatusChart({ data }: { data: Array<{ status: PaymentStatus; label: string; value: number }> }) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  let offset = 0
  return <div className="merchant-status-chart-layout">
    <div className="merchant-donut-wrap">
      <svg className="merchant-donut-chart" viewBox="0 0 120 120" role="img" aria-label={`Payments by status, ${total} payments`}>
        <circle cx="60" cy="60" r="44" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="12" />
        {total > 0 && data.map((item) => {
          const length = (item.value / total) * 276.46
          const currentOffset = offset
          offset += length
          return <circle key={item.status} cx="60" cy="60" r="44" fill="none" stroke={statusColors[item.status]} strokeWidth="12" strokeDasharray={`${length} ${276.46 - length}`} strokeDashoffset={-currentOffset} transform="rotate(-90 60 60)" />
        })}
      </svg>
      <div className="merchant-donut-center"><strong>{total}</strong><span>payments</span></div>
    </div>
    <ul className="merchant-status-legend">
      {data.map((item) => <li key={item.status}><span className={`merchant-status-dot status-${item.status}`} /><span>{item.label}</span><strong>{item.value}</strong></li>)}
    </ul>
  </div>
}

export function WebhookDeliveryChart({ data }: { data: Array<{ label: string; succeeded: number; failed: number }> }) {
  const maximum = Math.max(1, ...data.map((item) => item.succeeded + item.failed))
  return <svg className="merchant-webhook-chart" viewBox="0 0 320 180" role="img" aria-label="Webhook delivery counts">
    {[0.25, 0.5, 0.75, 1].map((fraction) => <line key={fraction} x1="0" x2="320" y1={150 - fraction * 130} y2={150 - fraction * 130} stroke="rgba(255,255,255,.08)" strokeDasharray="3 5" />)}
    {data.map((item, index) => {
      const slot = 320 / Math.max(data.length, 1)
      const barWidth = Math.min(20, slot * 0.58)
      const x = index * slot + (slot - barWidth) / 2
      const deliveredHeight = (item.succeeded / maximum) * 130
      const failedHeight = (item.failed / maximum) * 130
      return <g key={item.label}>
        <rect x={x} y={150 - deliveredHeight} width={barWidth} height={deliveredHeight} fill="rgba(245,243,234,.78)" />
        <rect x={x} y={150 - deliveredHeight - failedHeight} width={barWidth} height={failedHeight} fill="rgba(245,243,234,.3)" />
        <text x={index * slot + slot / 2} y="170" fill="rgba(245,243,234,.48)" fontSize="9" textAnchor="middle">{item.label}</text>
      </g>
    })}
    <title>Delivered and failed webhook events per day</title>
  </svg>
}
