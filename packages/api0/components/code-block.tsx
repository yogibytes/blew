'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'
import { Highlight, themes } from 'prism-react-renderer'

type CodeBlockProps = { code: string; language: string; label?: string }

const languageAliases: Record<string, string> = {
  javascript: 'javascript', js: 'javascript', jsx: 'jsx', typescript: 'typescript', ts: 'typescript',
  json: 'json', shell: 'bash', bash: 'bash', sh: 'bash', python: 'python', py: 'python',
  html: 'markup', xml: 'markup', css: 'css', curl: 'bash', text: 'plain',
}

export function CodeBlock({ code, language, label }: CodeBlockProps) {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const prismLanguage = languageAliases[language.toLowerCase()] || 'plain'

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setCopyFailed(false)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopyFailed(true)
      setCopied(false)
    }
  }

  return (
    <div className="code-example floating-panel">
      <div className="code-window-bar" aria-hidden="true">
        <span className="traffic-lights"><i /><i /><i /></span>
        <span className="code-window-title">{label || language}</span>
        <span />
      </div>
      <div className="code-toolbar">
        <span>{language.toUpperCase()}</span>
        <button type="button" onClick={copyCode} aria-label={copied ? 'Code copied' : 'Copy code'}>
          {copied ? <><Check aria-hidden="true" /> Copied</> : copyFailed ? 'Copy failed' : 'Copy'}
        </button>
      </div>
      <Highlight theme={themes.vsDark} code={code} language={prismLanguage}>
        {({ className, style, tokens, getLineProps, getTokenProps }) => (
          <pre className={className} style={{ ...style, background: 'transparent' }}><code>{tokens.map((line, lineIndex) => (
            <span key={lineIndex} {...getLineProps({ line })}>{line.map((token, tokenIndex) => <span key={tokenIndex} {...getTokenProps({ token })} />)}{lineIndex < tokens.length - 1 ? '\n' : ''}</span>
          ))}</code></pre>
        )}
      </Highlight>
      <span className="sr-only" aria-live="polite">{copied ? 'Code copied.' : copyFailed ? 'Code could not be copied.' : ''}</span>
    </div>
  )
}
