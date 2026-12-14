import { Input, type InputProps } from '#/components/Input'
import { cn } from '#/utils/cn'

export type TextFieldProps = Omit<InputProps, 'type' | 'inputMode'> & {
  type?: 'text' | 'email' | 'password' | 'search' | 'tel' | 'url'
  mono?: boolean
}

export function TextField({
  className,
  rootClassName,
  inputClassName,
  type = 'text',
  mono = false,
  ref,
  ...rest
}: TextFieldProps) {
  return (
    // label is external (htmlFor / aria-label on consumer), same contract as Input
    <Input
      ref={ref}
      type={type}
      rootClassName={cn(rootClassName, className)}
      inputClassName={cn(mono && 'font-mono text-body', inputClassName)}
      {...rest}
    />
  )
}
