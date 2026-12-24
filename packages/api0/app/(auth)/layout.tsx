import type { ReactNode } from 'react'
import Script from 'next/script'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { validateSession } from '@/lib/auth/session'
import { authEnabled } from '@/lib/auth/availability'

export default async function AuthLayout({ children }: { children: ReactNode }) {
  if (authEnabled) {
    const session = await validateSession().catch(() => null)
    if (session?.user.onboardedAt) redirect('/dashboard')
  }

  return (
    <main className="auth-shell">
      <div className="auth-atmosphere" aria-hidden="true" />
      <header className="auth-header">
        <Link href="/" className="auth-wordmark" aria-label="Blew home">blew</Link>
        <span className="auth-header-note">Payments, without the friction.</span>
      </header>
      <section className="auth-main">{children}</section>
      <footer className="auth-footer">
        <span>© {new Date().getFullYear()} Blew</span>
        <nav aria-label="Legal links"><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link></nav>
      </footer>
      {authEnabled && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" />}
      <style>{`
        .auth-shell{position:relative;isolation:isolate;display:flex;height:100svh;min-height:100svh;max-height:100svh;flex-direction:column;overflow-x:hidden;overflow-y:auto;background:#0a0a0a;color:#f5f3ea;font-family:var(--font-geist-mono),ui-monospace,monospace}
        .auth-atmosphere{position:absolute;z-index:-1;inset:0;background:linear-gradient(110deg,rgba(0,0,0,.86),rgba(0,0,0,.7)),url('/images/blew-bg-desktop.png') center/cover;filter:grayscale(1);opacity:.25;pointer-events:none}
        .auth-header,.auth-footer{display:flex;align-items:center;justify-content:space-between;padding:25px clamp(20px,5vw,72px)}
        .auth-wordmark{font-family:var(--font-quicksand),sans-serif;font-size:28px;font-weight:700;letter-spacing:.32em;text-transform:lowercase}
        .auth-header-note{color:#999;font-size:11px;letter-spacing:.08em}
        .auth-main{display:flex;width:100%;flex:1;align-items:center;justify-content:center;padding:28px 16px 42px}
        .auth-card{width:min(100%,440px);border:1px solid rgba(255,255,255,.12);border-radius:16px;background:rgba(15,15,15,.78);padding:clamp(24px,5vw,38px);box-shadow:0 24px 90px rgba(0,0,0,.38);backdrop-filter:blur(18px)}
        .auth-card.auth-card-wide{width:min(100%,700px)}
        .auth-kicker{margin:0 0 12px;color:#999;font-size:11px;letter-spacing:.13em;text-transform:uppercase}
        .auth-title{margin:0;color:#f5f3ea;font-family:var(--font-quicksand),sans-serif;font-size:clamp(28px,6vw,36px);font-weight:600;letter-spacing:-.04em;line-height:1.15}
        .auth-subtitle{margin:10px 0 24px;color:#a3a3a3;font-size:13px;line-height:1.55}
        .auth-stack{display:flex;flex-direction:column;gap:17px}
        .auth-field{display:flex;flex-direction:column;gap:7px}
        .auth-label{color:#dedbd3;font-size:12px}
        .auth-control{width:100%;min-height:46px;border:1px solid rgba(255,255,255,.16);border-radius:8px;background:rgba(255,255,255,.035);padding:11px 13px;color:#f5f3ea;font:inherit;font-size:13px;outline:none;transition:border-color .18s,background .18s}
        .auth-control:focus-visible{border-color:#f5f3ea;background:rgba(255,255,255,.07);box-shadow:0 0 0 3px rgba(245,243,234,.15)}
        .auth-control::placeholder{color:#737373}
        .auth-control option{background:#111;color:#f5f3ea}
        .auth-help{margin:0;color:#858585;font-size:11px;line-height:1.5}
        .auth-error{margin:0;color:#f0b0a8;font-size:12px;line-height:1.5}
        .auth-button{width:100%;min-height:46px;border:1px solid #f5f3ea;border-radius:8px;background:#f5f3ea;color:#101010;font:inherit;font-size:13px;font-weight:700;cursor:pointer;transition:transform .15s,background .15s}
        .auth-button:hover:not(:disabled){background:#fff;transform:translateY(-1px)}
        .auth-button:disabled{cursor:not-allowed;opacity:.5}
        .auth-button:focus-visible,.auth-link:focus-visible,.auth-tab:focus-visible,.auth-check:focus-visible{outline:2px solid #f5f3ea;outline-offset:3px}
        .auth-button.secondary{background:transparent;color:#f5f3ea;border-color:rgba(255,255,255,.22)}
        .auth-link{border:0;background:none;padding:0;color:#d7d4cc;font:inherit;font-size:12px;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
        .auth-link:hover{color:#fff}
        .auth-row{display:flex;align-items:center;justify-content:space-between;gap:12px}
        .auth-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:0 0 23px;padding:4px;border:1px solid rgba(255,255,255,.1);border-radius:10px;background:rgba(0,0,0,.28)}
        .auth-tab{min-height:37px;border:0;border-radius:7px;background:transparent;color:#999;font:inherit;font-size:12px;cursor:pointer}
        .auth-tab[aria-selected="true"]{background:rgba(255,255,255,.1);color:#f5f3ea}
        .auth-otp{display:flex;justify-content:center;gap:8px}
        .auth-otp input{width:clamp(38px,10vw,48px);height:54px;border:1px solid rgba(255,255,255,.18);border-radius:8px;background:rgba(255,255,255,.035);color:#f5f3ea;text-align:center;font-family:var(--font-geist-mono),monospace;font-size:22px;outline:none}
        .auth-otp input:focus-visible{border-color:#f5f3ea;box-shadow:0 0 0 3px rgba(245,243,234,.15)}
        .auth-meter{display:flex;gap:4px;margin-top:7px}
        .auth-meter span{height:3px;flex:1;border-radius:4px;background:#373737}
        .auth-meter span.on{background:#c8c6bf}
        .auth-progress{display:flex;gap:5px;margin:0 0 25px}
        .auth-progress span{height:3px;flex:1;border-radius:9px;background:#363636}
        .auth-progress span.on{background:#dedbd3}
        .auth-step-label{margin-bottom:20px;color:#999;font-size:11px}
        .auth-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
        .auth-divider{height:1px;background:rgba(255,255,255,.1);margin:19px 0}
        .auth-footer{color:#777;font-size:10px}
        .auth-footer nav{display:flex;gap:20px}
        .auth-footer a:hover{color:#eee}
        .auth-alert{border:1px solid rgba(255,255,255,.13);border-radius:8px;padding:12px;color:#bcbab3;font-size:12px;line-height:1.5}
        .auth-checkbox{display:flex;align-items:flex-start;gap:9px;color:#c4c1b9;font-size:12px;line-height:1.5}
        .auth-checkbox input{margin-top:2px;accent-color:#e6e3da}
        .auth-captcha{min-height:66px;display:flex;align-items:center;justify-content:flex-start}
        .auth-success-key{overflow-wrap:anywhere;border:1px solid rgba(255,255,255,.16);border-radius:8px;background:#080808;padding:15px;color:#f5f3ea;font-family:var(--font-geist-mono),monospace;font-size:12px;line-height:1.7;user-select:all}
        @media(max-width:600px){.auth-header{padding-top:19px;padding-bottom:14px}.auth-header-note{font-size:9px}.auth-main{padding-top:18px;padding-bottom:26px}.auth-footer{padding:18px 20px;font-size:9px}.auth-grid{grid-template-columns:1fr}.auth-card.auth-card-wide{padding:22px}}
        @media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition:none!important;animation:none!important}}
      `}</style>
    </main>
  )
}
