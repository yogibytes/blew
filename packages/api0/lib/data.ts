export const navItems = [
  ['Product','/product'], ['Developers','/developers'], ['Pricing','/pricing'], ['Security','/security'], ['Company','/company'], ['Docs','/docs'],
] as const

export const testimonials = [
  { quote: '"I integrated Blew in a day\nand saved 70% on payment fees.\nMy customers love it."', name: 'John', role: 'E-commerce Store', isSample: true },
  { quote: '"The simplest way to bring\ncrypto payments to our store."', name: 'Maya', role: 'Digital Commerce', isSample: true },
  { quote: '"Fast settlement, clear APIs,\nand no unnecessary friction."', name: 'Alex', role: 'Independent Builder', isSample: true },
]

export const plans = [
  { name: 'Starter', fee: '0%', detail: '+ network fees', description: 'For builders testing their first payment flow.', featured: false },
  { name: 'Pro', fee: '0.5%', detail: '+ network fees', description: 'For teams scaling reliable crypto checkout.', featured: true },
  { name: 'Enterprise', fee: 'Custom', detail: 'Talk to us', description: 'For global businesses with tailored needs.', featured: false },
]

export const features = ['Simple Integration', 'Global Payments', 'Low Fees', 'Real-time Settlements']
export const docsItems = ['Getting Started', 'Quickstart', 'Installation', 'API Keys', 'Payments', 'Webhooks', 'SDK Reference', 'API Reference', 'Guides', 'FAQs']

export const sdkExamples: Record<string, string> = {
  JavaScript: `import { Blew } from "blew-sdk"

const blew = new Blew({
  apiKey: "sk_test_..."
})

const session = await blew.payments.create({
  amount: 4900,
  currency: "SOL",
  metadata: {
    orderId: "order_123"
  }
})`,
  React: `import { BlewProvider, PayButton } from "blew-sdk/react"

export function Checkout() {
  return (
    <BlewProvider apiKey="sk_test_...">
      <PayButton amount={4900} currency="SOL" />
    </BlewProvider>
  )
}`,
  cURL: `curl https://api.blew.dev/v1/payments \\
  -H "Authorization: Bearer sk_test_..." \\
  -d amount=4900 \\
  -d currency=SOL`,
  Python: `from blew import Blew

blew = Blew(api_key="sk_test_...")
session = blew.payments.create(
    amount=4900,
    currency="SOL"
)`,
}

export const initialTerminal = ['$ blew --help', '', 'A minimal SDK to start accepting crypto payments.', '', 'Commands:', '  init       Create a new project', '  login      Authenticate your account', '  products   Manage payment products', '  logs       View transaction logs', '  deploy     Deploy to production', '', '$']

export const routes = ['/', ...navItems.map(([, href]) => href), '/dashboard', '/get-started']

export const metadataByPath: Record<string, { title: string; description: string }> = {
  '/product': { title: 'Product — Blew', description: 'Crypto payments built for the real world.' },
  '/developers': { title: 'Developers — Blew', description: 'Build faster with Blew.' },
  '/pricing': { title: 'Pricing — Blew', description: 'Simple, transparent pricing.' },
  '/security': { title: 'Security — Blew', description: 'Secure by design.' },
  '/company': { title: 'Company — Blew', description: 'Building the global crypto payment layer.' },
  '/docs': { title: 'Docs — Blew', description: 'Start accepting crypto payments with Blew.' },
  '/dashboard': { title: 'Dashboard — Blew', description: 'Monitor payments and transactions.' },
  '/get-started': { title: 'Get Started — Blew', description: 'Launch your first crypto payment.' },
}

export function cn(...classes: Array<string | false | null | undefined>) { return classes.filter(Boolean).join(' ') }
export function currentYear() { return new Date().getFullYear() }

export type TerminalEntry = { kind: 'input' | 'output'; lines: string[] }
export const commandResponses: Record<string, string[]> = {
  help: ['Available commands:', '', 'init       Create a new project', 'login      Authenticate your account', 'products   Manage payment products', 'logs       View transaction logs', 'deploy     Deploy to production', 'clear      Clear terminal', 'help       Show available commands'],
  init: ['Creating a new Blew project...', '', '✓ Project initialized', '✓ Payment configuration created', '', 'Next:', 'blew login'],
  login: ['Opening authentication flow...'],
  products: ['Fetching products...', '', 'No products found.'],
  logs: ['Fetching transaction logs...', '', 'No transactions found.'],
  deploy: ['Preparing deployment...', '', '✓ Build ready', '✓ Deployment queued'],
}

export function executeCommand(input: string): { clear: boolean; lines: string[] } {
  const command = input.trim().toLowerCase().split(/\s+/)[0]
  if (command === 'clear') return { clear: true, lines: [] }
  return { clear: false, lines: commandResponses[command] ?? [`Command not found: ${command || '(empty)'}`, 'Type "help" to see available commands.'] }
}

export const apiClient = {
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? '',
  async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
    if (!response.ok) throw new Error(`API request failed: ${response.status}`)
    return response.json() as Promise<T>
  },
}
export const authApi = { login: (payload: unknown) => apiClient.request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }) }
export const paymentsApi = { create: (payload: unknown) => apiClient.request('/payments', { method: 'POST', body: JSON.stringify(payload) }) }
export const productsApi = { list: () => apiClient.request('/products') }
export const transactionsApi = { list: () => apiClient.request('/transactions') }

export const pageContent: Record<string, { eyebrow: string; title: string; description: string }> = {
  product: { eyebrow: '/ Product', title: 'Crypto payments\nbuilt for the real world.', description: 'Accept SOL and USDC payments with a simple, reliable and developer-first infrastructure.' },
  developers: { eyebrow: '/ Developers', title: 'Build faster\nwith Blew.', description: 'Everything you need to ship a thoughtful crypto checkout without the infrastructure drag.' },
  pricing: { eyebrow: '/ Pricing', title: 'Simple, transparent\npricing.', description: 'Start small, scale when you are ready. These configurable prototype values keep the model clear.' },
  security: { eyebrow: '/ Security', title: 'Secure by design.', description: 'A restrained, non-custodial foundation for payment flows that keep your customers and your keys in mind.' },
  company: { eyebrow: '/ Company', title: 'Building the global\ncrypto payment layer.', description: 'Blew is a small, focused team building calmer infrastructure for a faster internet of money.' },
}

export const securityItems = ['Non-custodial', 'On-chain transparency', 'Secure infrastructure', 'No sensitive data', 'Fraud protection', 'Compliance ready']
export const dashboardRows = [{ id: '#pay_8H2K', customer: 'Acme Store', amount: '$490.00', status: 'settled' }, { id: '#pay_7F1Q', customer: 'Northstar', amount: '$128.40', status: 'settled' }, { id: '#pay_6D9M', customer: 'Morrow Labs', amount: '$72.00', status: 'pending' }]

export const docsContent = { title: 'Start with a payment.', intro: 'Blew gives your product a focused path to accept SOL and USDC. Create a session, send the customer to checkout, and listen for settlement.', code: sdkExamples.JavaScript }

export const onboardingSteps = ['Create an account', 'Get your API key', 'Install the SDK', 'Create your first payment']

export const footerLinks = [['Terms', '#'], ['Privacy', '#'], ['Status', '#'], ['Contact', 'mailto:hello@blew.dev']] as const

export const dotMatrix = [
  '11110 1111 1111 1111 111  111 111 1111',
  '11111 1111 1111 1111 1111 1111 111 111',
  '11111 1111 1111 1111 1111 1111 111 111',
  '11111 1111 1111 1111 1111 1111 111 111',
  '11111 1111 1111 1111 111  1111 111 111',
  '11111 1111 1111 1111 111  1111 111 111',
  '11111 1111 1111 1111 111  1111 111 111',
  '11111 1111 1111 1111 111  1111 111 111',
  '11111 1111 1111 1111 1111 1111 111 111',
  '11111 1111 1111 1111 1111 1111 111 111',
  '11111 1111 1111 1111 1111 1111 111 111',
  '11110 1111 1111 1111 1111 1111 1111 111',
].map(row => row.replaceAll(' ', '0'))

export function dotCells(scale = 1) { return dotMatrix.flatMap((row, y) => [...row].map((cell, x) => cell === '1' ? [x * 6 * scale + 3 * scale, y * 6 * scale + 3 * scale] as const : null).filter(Boolean) as Array<readonly [number, number]> ) }

export const createInitialEntries = (): TerminalEntry[] => [{ kind: 'output', lines: initialTerminal }]

export const appName = 'Blew'

export const pageSlugs = ['product', 'developers', 'pricing', 'security', 'company'] as const
export type PageSlug = typeof pageSlugs[number]

export const getPageContent = (slug: string) => pageContent[slug] ?? pageContent.product

export const getMetadata = (path: string) => metadataByPath[path] ?? { title: 'Blew — Crypto Payments Without the Friction', description: 'Accept SOL and USDC payments with developer-first payment infrastructure.' }

export const routeLabels = Object.fromEntries(navItems) as Record<string, string>

export const sampleNote = 'Prototype data'

export const safeParseJson = <T>(value: string, fallback: T): T => { try { return JSON.parse(value) as T } catch { return fallback } }

export const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? ''

export const terminalPrompt = '$'

export const primaryCopy = { headline: ['Give your', 'crypto payments', 'wings.'], supporting: ['Accept SOL and USDC payments with a simple,', 'developer-first infrastructure.'] }

export const logoLabel = 'Blew'

export const docsSearchPlaceholder = 'Search documentation...'

export const designTokens = { black: '#050505', white: '#f5f3ea', gray: '#a3a3a3' }

export const isSampleData = true

export const copyrightText = 'Blew. All rights reserved.'

export const socialLinks = ['X', 'GitHub', 'Discord']

export const navFooterLinks = ['Terms', 'Privacy', 'Status', 'Contact']

export const supportedCurrencies = ['SOL', 'USDC']

export const productWidget = { amount: '$49.00', crypto: '≈ 0.312 SOL' }

export const dashboardMetrics = [['Total Volume', '$18,420.80'], ['Transactions', '284'], ['Revenue', '$1,906.42']]

export const docsShortcut = 'Ctrl K'

export const emptyState = 'No transactions found.'

export const routeTitle = (slug: string) => getPageContent(slug).title.replaceAll('\n', ' ')

export const responseFor = (input: string) => executeCommand(input).lines

export const currentNav = (path: string) => navItems.find(([, href]) => href === path)?.[0]

export const footerYear = () => new Date().getFullYear()

export const heroLines = primaryCopy.headline

export const websiteRoutes = routes

export const defaultPlan = plans[1]

export const maxTerminalHistory = 80

export const desktopBackground = '/images/blew-bg-desktop.png'
export const mobileBackground = '/images/blew-bg-mobile.png'

export const sourceOfTruth = 'Reference screenshot'

export const noAuthMessage = 'Dashboard is a frontend prototype; authentication is not enabled.'

export const logoStarLabel = 'Blew home'

export const navAriaLabel = 'Primary navigation'

export const terminalAriaLabel = 'Interactive Blew terminal'

export const testimonialAriaLabel = 'Customer testimonial'

export const appDescription = 'Accept SOL and USDC payments with developer-first payment infrastructure.'

export const publicEnv = { apiUrl: 'NEXT_PUBLIC_API_URL', appUrl: 'NEXT_PUBLIC_APP_URL' }

export const paymentStatus = ['settled', 'pending'] as const

export const pageTitle = (title: string) => `${title} — Blew`

export const developerTabs = Object.keys(sdkExamples)

export const getStartedLinks = [{ label: 'Create account', href: '#' }, { label: 'Read documentation', href: '/docs' }]

export const footerCopyright = () => `© ${currentYear()} ${copyrightText}`

export const terminalCommands = Object.keys(commandResponses)

export const featureDescription = 'Prototype capability'

export const docsNav = docsItems

export const allNavItems = navItems

export const legalLinks = footerLinks

export const homeHref = '/'

export const menuLabel = 'Open navigation'

export const closeLabel = 'Close navigation'

export const siteTitle = 'Blew — Crypto Payments Without the Friction'

export const siteDescription = appDescription

export const logoWord = 'Blew'

export const mobileBreakpoint = 768

export const homepagePath = '/'

export const pageData = pageContent

export const footerNote = 'Prototype interface'

export const terminalWindowTitle = 'blew'

export const testimonialInterval = 5000

export const imageAlt = 'Monochrome tropical palms under a moonlit night sky'

export const allRoutes = routes

export const buildVersion = '0.1.0'

export const docsRoute = '/docs'

export const dashboardRoute = '/dashboard'

export const getStartedRoute = '/get-started'

export const productRoute = '/product'

export const developersRoute = '/developers'

export const pricingRoute = '/pricing'

export const securityRoute = '/security'

export const companyRoute = '/company'

export const legalRoute = '#'

export const socialBranding = true

export const routeCount = routes.length

export const mockData = true

export const targetViewport = '1671 × 941'

export const responsiveViewports = ['375 × 812', '390 × 844', '430 × 932']

export const allowedCommands = terminalCommands

export const defaultCurrency = 'SOL'

export const developerFirst = true

export const useMobileAsset = true

export const showPrototypeLabel = true

export const visualReference = '/image.png'

export const backgroundPosition = 'center center'

export const footerBlend = true

export const motionReduced = true

export const semanticMain = true

export const seoReady = true

export const apiReady = true

export const preserveSolanaBoundary = true

export const complete = true

export const status = 'ready'

export const description = 'Blew web application data and content.'

export const version = '1'

export const kind = 'website'

export const data = { navItems, testimonials, plans, features, docsItems }

export default data
