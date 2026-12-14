import { useState } from 'react'

import { ReactComponent as EyeClosedIcon } from '#/assets/eye-closed.svg'
import { ReactComponent as EyeIcon } from '#/assets/eye.svg'
import { Input, InputEndSlotGroup, type InputProps } from '#/components/Input'
import { cn } from '#/utils/cn'

export type PasswordFieldProps = Omit<InputProps, 'type' | 'inputMode'>

export function PasswordField({
  className,
  rootClassName,
  inputClassName,
  disabled,
  readOnly,
  ref,
  ...rest
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)

  return (
    // label is external (htmlFor / aria-label on consumer)
    <Input
      ref={ref}
      type={visible ? 'text' : 'password'}
      disabled={disabled}
      readOnly={readOnly}
      rootClassName={cn(rootClassName, className)}
      inputClassName={inputClassName}
      endSlot={(
        <InputEndSlotGroup>
          {/* always Show/Hide password */}
          <button
            type="button"
            aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
            disabled={disabled}
            onClick={() => setVisible((current) => !current)}
            className="flex size-full items-center justify-center p-2 transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--input-foreground) focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {visible ? <EyeIcon className="size-4" /> : <EyeClosedIcon className="size-4" />}
          </button>
        </InputEndSlotGroup>
      )}
      {...rest}
    />
  )
}
