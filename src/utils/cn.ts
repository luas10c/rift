import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'
import { createTV, type VariantProps } from 'tailwind-variants'

// Custom font-size scale from theme.css @theme (caption/micro/body/label/
// title-*). Without this, tailwind-merge misclassifies those text-* sizes as
// text-color and silently drops them (or the color) when merged.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['caption', 'micro', 'body', 'label', 'title-sm', 'title-lg']
    }
  }
})

export const tv = createTV({ twMerge })
export type { VariantProps }

export function cn(...classValues: ClassValue[]) {
  // eslint-disable-next-line tailwindcss/no-custom-classname -- false positive: plugin treats the rest param name as a classname
  return twMerge(clsx(classValues))
}
