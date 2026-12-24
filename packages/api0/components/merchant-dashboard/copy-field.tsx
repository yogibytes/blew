'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

export function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')
  async function copy() {
    setCopyError('')
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch (cause) {
      setCopied(false)
      setCopyError(cause instanceof Error ? 'Clipboard access was denied.' : 'The value could not be copied.')
    }
  }
  return <span className="merchant-copy-field"><button type="button" className="merchant-copy-button" onClick={copy} aria-label={copied ? `${label} copied` : `Copy ${label}`}><span>{value}</span>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}</button>{copyError && <span className="merchant-inline-error" role="status">{copyError}</span>}</span>
}
