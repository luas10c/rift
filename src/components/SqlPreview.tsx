import { useEffect, useState } from 'react'

import { getTokenStyleForType, THEME_CHANGE_EVENT } from '#/theme'
import { cn } from '#/utils/cn'
import { TOKEN_COLORS, tokenizeSQL } from '#/utils/highlight'

export interface SqlPreviewProps {
  'code': string
  'wrap'?: boolean
  'className'?: string
  'data-testid'?: string
}

export function SqlPreview({
  code,
  wrap = false,
  className,
  'data-testid': dataTestId = 'sql-preview'
}: SqlPreviewProps) {
  const [themeVersion, setThemeVersion] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onThemeChange = () => setThemeVersion((v) => v + 1)
    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange)
    return () => window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange)
  }, [])

  const safeCode = code ?? ''
  const source = wrap ? safeCode : safeCode.replace(/\n/g, ' ')
  const tokens = tokenizeSQL(source)

  return (
    <code
      data-testid={dataTestId}
      data-theme-version={themeVersion}
      className={cn(
        'block font-mono select-text',
        wrap
          ? 'leading-5 break-all whitespace-pre-wrap text-(--mono-font-size,13px)'
          : 'truncate leading-none text-(--mono-font-size,13px)',
        className
      )}
    >
      {tokens.map((token, index) => {
        const themeStyle = getTokenStyleForType(token.type)
        const color
          = themeStyle?.color
            ?? (token.type === 'plain'
              ? 'var(--color-workbench-foreground)'
              : `var(--color-code-${token.type}, ${TOKEN_COLORS[token.type] ?? TOKEN_COLORS.plain})`)

        return (
          <span
          // eslint-disable-next-line @eslint-react/no-array-index-key -- token stream is positional by construction
            key={`${index}-${themeVersion}`}
            style={{
              color,
              ...(themeStyle
                ? { fontStyle: themeStyle.fontStyle, fontWeight: themeStyle.fontWeight }
                : {})
            }}
          >
            {token.value}
          </span>
        )
      })}
    </code>
  )
}
