import { ReactComponent as DiscordSvg } from '#/assets/discord.svg'
import { ReactComponent as ExtensionDatabaseSvg } from '#/assets/database.svg'
import { ReactComponent as ExtensionPuzzleSvg } from '#/assets/extensions.svg'
import { ReactComponent as ExtensionThemeSvg } from '#/assets/palette.svg'
import { cn } from '#/utils/cn'

import type { ExtensionItem } from '#/bridge/extension'

function ThemeGlyph({ className }: { className?: string }) {
  return <ExtensionThemeSvg className={className} aria-hidden="true" data-testid="extension-artwork-glyph" />
}

function DiscordGlyph({ className }: { className?: string }) {
  return <DiscordSvg className={className} aria-hidden="true" data-testid="extension-artwork-glyph" />
}

function DatabaseGlyph({ className }: { className?: string }) {
  return <ExtensionDatabaseSvg className={className} aria-hidden="true" data-testid="extension-artwork-glyph" />
}

function PuzzleGlyph({ className }: { className?: string }) {
  return <ExtensionPuzzleSvg className={className} aria-hidden="true" data-testid="extension-artwork-glyph" />
}

const ARTWORK_PALETTES: [string, string][] = [
  ['#0f766e', '#134e4a'],
  ['#0369a1', '#0c4a6e'],
  ['#6d28d9', '#4c1d95'],
  ['#b45309', '#78350f'],
  ['#be123c', '#881337'],
  ['#0e7490', '#164e63'],
  ['#4d7c0f', '#365314'],
  ['#a21caf', '#701a75'],
  ['#1d4ed8', '#172554'],
  ['#047857', '#022c22']
]

function hashExtensionId(id: string): number {
  let hash = 5381
  for (let index = 0; index < id.length; index += 1) {
    hash = ((hash << 5) + hash + id.charCodeAt(index)) >>> 0
  }
  return hash
}

function KindGlyph({ kind, className }: { kind: string, className?: string }) {
  if (kind === 'theme') return <ThemeGlyph className={className} />
  if (kind === 'discordPresence') return <DiscordGlyph className={className} />
  if (kind === 'engine') return <DatabaseGlyph className={className} />
  return <PuzzleGlyph className={className} />
}

export function renderExtensionArtwork(
  extension: Pick<ExtensionItem, 'id' | 'name' | 'kind' | 'icon'>,
  className?: string,
  testId?: string
) {
  const { id, name, kind, icon } = extension

  if (icon) {
    return (
      <>
        {/* alt é sempre não-vazio (name é obrigatório no tipo) */}
        <img
          src={icon}
          alt={`Ícone da extensão ${name}`}
          draggable={false}
          data-testid={testId}
          className={cn('shrink-0 object-cover', className)}
        />
      </>
    )
  }

  const [from, to] = ARTWORK_PALETTES[hashExtensionId(id) % ARTWORK_PALETTES.length] ?? ARTWORK_PALETTES[0]

  return (
    <span
      aria-hidden="true"
      data-testid={testId}
      className={cn(
        'relative isolate flex shrink-0 items-center justify-center overflow-hidden',
        className
      )}
      style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0"
        style={{ backgroundImage: 'radial-gradient(circle at 30% 20%, rgb(255 255 255 / 0.25), transparent 60%)' }}
      />
      <KindGlyph kind={kind} className="relative size-[38%] text-white/90 drop-shadow-md" />
    </span>
  )
}
