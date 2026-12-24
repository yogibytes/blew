import { useId } from 'react'

export function SolanaMark({ className = '' }: { className?: string }) {
  const gradientId = `solana-gradient-${useId().replace(/:/g, '')}`
  return <svg className={className} viewBox="0 0 40 32" role="img" aria-label="Solana"><defs><linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#9945FF" /><stop offset="1" stopColor="#14F195" /></linearGradient></defs><path fill={`url(#${gradientId})`} d="M7 2h30l-5 5H2zM7 13h30l-5 5H2zM7 24h30l-5 5H2z" /></svg>
}
