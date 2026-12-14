import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Scrollable } from '#/components/Scrollable'
import { cn } from '#/utils/cn'

type InlineToken =
  | { type: 'text', value: string }
  | { type: 'bold', value: string }
  | { type: 'italic', value: string }
  | { type: 'code', value: string }
  | { type: 'link', value: string, href: string }

function sanitizeHref(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) return trimmed
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return trimmed
    }
  } catch {
    return null
  }
  return null
}

export function sanitizeMarkdownContent(raw: string): string {
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<\/?[a-z][^>]*>/gi, '')
}

function renderInline(text: string): ReactNode[] {
  const tokens: InlineToken[] = []
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) })
    }
    const raw = match[0]
    if (raw.startsWith('**')) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) })
    } else if (raw.startsWith('*')) {
      tokens.push({ type: 'italic', value: raw.slice(1, -1) })
    } else if (raw.startsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) })
    } else {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(raw)
      if (linkMatch) {
        const safeHref = sanitizeHref(linkMatch[2])
        if (safeHref) {
          tokens.push({ type: 'link', value: linkMatch[1], href: safeHref })
        } else {
          tokens.push({ type: 'text', value: linkMatch[1] })
        }
      } else {
        tokens.push({ type: 'text', value: raw })
      }
    }
    lastIndex = match.index + raw.length
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) })
  }

  return tokens.map((token, idx) => {
    const key = `${token.type}-${idx}`
    if (token.type === 'bold') return <strong key={key}>{token.value}</strong>
    if (token.type === 'italic') return <em key={key}>{token.value}</em>
    if (token.type === 'code') {
      return (
        <code
          key={key}
          className="rounded bg-(--color-code-background) px-1 py-0.5 font-mono text-[0.9em] text-(--color-code-foreground)"
        >
          {token.value}
        </code>
      )
    }
    if (token.type === 'link') {
      return (
        <a
          key={key}
          href={token.href}
          target="_blank"
          rel="noreferrer"
          aria-label={token.value || token.href || 'link'}
          className="text-accent underline-offset-2 hover:underline"
        >
          {token.value || token.href}
        </a>
      )
    }
    return <Fragment key={key}>{token.value}</Fragment>
  })
}

function parseMarkdown(
  markdown: string,
  formatCodeLabel: (lang: string) => string
): ReactNode[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  let keyCounter = 0

  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i += 1
      continue
    }

    if (line.startsWith('```')) {
      const lang = line.slice(3).trim()
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i])
        i += 1
      }
      i += 1
      blocks.push(
        <Scrollable
          key={`code-${keyCounter++}`}
          orientation="horizontal"
          aria-label={formatCodeLabel(lang)}
          className="rounded-lg border border-(--input-border-color) bg-(--color-code-background)"
          contentClassName="p-4"
        >
          <pre
            data-language={lang || undefined}
            className="font-mono text-caption text-(--color-code-foreground)"
          >
            <code>{codeLines.join('\n')}</code>
          </pre>
        </Scrollable>
      )
      continue
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      const level = heading[1].length
      const content = heading[2]
      const headingClass
        = level === 1
          ? 'mt-0 mb-3 text-xl font-semibold tracking-tight text-(--color-workbench-foreground)'
          : level === 2
            ? 'mt-6 mb-3 text-lg font-semibold tracking-tight text-(--color-workbench-foreground)'
            : 'mt-5 mb-2 text-base font-semibold tracking-tight text-(--color-workbench-foreground)'
      const inline = renderInline(content)
      const k = `h-${keyCounter++}`
      if (level === 1) blocks.push(<h1 key={k} className={headingClass}>{inline}</h1>)
      else if (level === 2) blocks.push(<h2 key={k} className={headingClass}>{inline}</h2>)
      else if (level === 3) blocks.push(<h3 key={k} className={headingClass}>{inline}</h3>)
      else if (level === 4) blocks.push(<h4 key={k} className={headingClass}>{inline}</h4>)
      else if (level === 5) blocks.push(<h5 key={k} className={headingClass}>{inline}</h5>)
      else blocks.push(<h6 key={k} className={headingClass}>{inline}</h6>)
      i += 1
      continue
    }

    if (line.startsWith('---') || line.startsWith('***')) {
      blocks.push(<hr key={`hr-${keyCounter++}`} className="my-6 border-(--input-border-color)" />)
      i += 1
      continue
    }

    if (line.startsWith('> ')) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].startsWith('> ')) {
        quoteLines.push(lines[i].slice(2))
        i += 1
      }
      blocks.push(
        <blockquote
          key={`quote-${keyCounter++}`}
          className="border-l-2 border-accent/50 pl-4 text-sm text-text-muted italic"
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>
      )
      continue
    }

    if (/^[-*]\s+(.*)$/.exec(line)) {
      const items: string[] = []
      while (i < lines.length) {
        const m = /^[-*]\s+(.*)$/.exec(lines[i])
        if (!m) break
        items.push(m[1])
        i += 1
      }
      blocks.push(
        <ul
          key={`ul-${keyCounter++}`}
          className="my-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-text-muted"
        >
          {items.map((item, idx) => (
            // eslint-disable-next-line @eslint-react/no-array-index-key -- static parsed markdown; order is identity
            <li key={`li-${idx}`}>{renderInline(item)}</li>
          ))}
        </ul>
      )
      continue
    }

    if (/^\d+\.\s+(.*)$/.exec(line)) {
      const items: string[] = []
      while (i < lines.length) {
        const m = /^\d+\.\s+(.*)$/.exec(lines[i])
        if (!m) break
        items.push(m[1])
        i += 1
      }
      blocks.push(
        <ol
          key={`ol-${keyCounter++}`}
          className="my-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-text-muted"
        >
          {items.map((item, idx) => (
            // eslint-disable-next-line @eslint-react/no-array-index-key -- static parsed markdown; order is identity
            <li key={`oli-${idx}`}>{renderInline(item)}</li>
          ))}
        </ol>
      )
      continue
    }

    const paraLines: string[] = []
    while (
      i < lines.length
      && lines[i].trim()
      && !/^(#{1,6})\s/.test(lines[i])
      && !lines[i].startsWith('```')
      && !/^[-*]\s+/.test(lines[i])
      && !/^\d+\.\s+/.test(lines[i])
      && !lines[i].startsWith('> ')
      && !lines[i].startsWith('---')
    ) {
      paraLines.push(lines[i])
      i += 1
    }
    if (paraLines.length > 0) {
      blocks.push(
        <p key={`p-${keyCounter++}`} className="my-3 text-sm leading-relaxed text-text-muted">
          {renderInline(paraLines.join(' '))}
        </p>
      )
    }
  }

  return blocks
}

export type MarkdownProps = {
  content: string
  className?: string
}

export function Markdown({ content, className }: MarkdownProps) {
  const { t } = useTranslation()
  const nodes = parseMarkdown(
    sanitizeMarkdownContent(content),
    (lang) => (lang ? t('common.codeWithLang', { lang }) : t('common.code'))
  )

  return (
    <div
      data-testid="markdown"
      className={cn('max-w-none text-sm text-(--color-workbench-foreground)', className)}
    >
      {nodes}
    </div>
  )
}
