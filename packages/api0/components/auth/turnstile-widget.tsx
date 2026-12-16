'use client'

import { useEffect, useRef, useState } from 'react'

type TurnstileApi = {
  render: (container: HTMLElement, options: { sitekey: string; callback: (token: string) => void; 'expired-callback': () => void; 'error-callback': () => void; theme?: 'dark' }) => string
  remove: (widgetId: string) => void
}

declare global {
  interface Window { turnstile?: TurnstileApi }
}

export function TurnstileWidget({ siteKey, onToken }: { siteKey: string; onToken: (token: string) => void }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const callbackRef = useRef(onToken)
  const [error, setError] = useState('')
  callbackRef.current = onToken

  useEffect(() => {
    const host = containerRef.current
    if (!host || !siteKey) return
    let widgetId: string | undefined
    let timer: ReturnType<typeof setInterval> | undefined
    const render = () => {
      if (!window.turnstile || widgetId || !host.isConnected) return false
      widgetId = window.turnstile.render(host, {
        sitekey: siteKey,
        theme: 'dark',
        callback: (token) => { setError(''); callbackRef.current(token) },
        'expired-callback': () => callbackRef.current(''),
        'error-callback': () => { callbackRef.current(''); setError('Security check could not be completed. Please retry.') },
      })
      return true
    }
    if (!render()) timer = setInterval(() => { if (render() && timer) clearInterval(timer) }, 300)
    return () => {
      if (timer) clearInterval(timer)
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId)
    }
  }, [siteKey])

  return <div className="auth-field"><div className="auth-captcha" ref={containerRef} aria-label="Human verification" />{error && <p className="auth-error" role="status">{error}</p>}</div>
}
