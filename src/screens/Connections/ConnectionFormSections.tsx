import { useMemo, type ReactNode } from 'react'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { useTranslation } from 'react-i18next'

import * as Checkbox from '#/components/Checkbox'
import { ColorPicker } from '#/components/ColorPicker'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as InfoIcon } from '#/assets/info.svg'
import { Label } from '#/components/Label'
import { Popover } from '#/components/Popover'
import { RadioGroup, RadioRoot, RadioLabel } from '#/components/Radio'
import { Separator } from '#/components/Separator'
import * as Switch from '#/components/Switch'
import { Tooltip } from '#/components/Tooltip'
import { FileDropzone } from '#/components/FileDropzone'
import { NumberField } from '#/components/NumberField'
import { PasswordField } from '#/components/PasswordField'
import { TextField } from '#/components/TextField'
import { cn } from '#/utils/cn'

import {
  buildConnectionFormSchema,
  COLOR_PRESETS,
  DEFAULT_CONNECTION_VALUES,
  extractFieldErrorMessage,
  normalizeHexColor,
  type ConnectionFormValues,
  type ConnectionSubmitMeta
} from './connection-schema'
import { EngineSelect } from './EngineSelect'

export type FilePathField = 'sshPrivateKeyPath' | 'sslCaCert' | 'sslClientCert' | 'sslClientKey'

const connectionValidationLogic = revalidateLogic({
  mode: 'blur',
  modeAfterSubmission: 'change'
})

export function useConnectionForm({
  onSubmit,
  onSubmitInvalid
}: {
  onSubmit: (values: ConnectionFormValues, meta: ConnectionSubmitMeta) => Promise<void> | void
  onSubmitInvalid: (fields: Record<string, { errors: unknown[] }>) => void
}) {
  const { t } = useTranslation()
  const formSchema = useMemo(
    () => buildConnectionFormSchema((key) => t(key)),
    [t]
  )

  return useForm({
    defaultValues: DEFAULT_CONNECTION_VALUES,
    canSubmitWhenInvalid: true,
    validationLogic: connectionValidationLogic,
    validators: {
      onDynamic: formSchema
    },
    onSubmitMeta: { connectAfterSave: false } as ConnectionSubmitMeta,
    onSubmit: async ({ value, meta }) => {
      await onSubmit(value, meta)
    },
    onSubmitInvalid: ({ formApi }) => {
      onSubmitInvalid(formApi.getAllErrors().fields)
    }
  })
}

export type ConnectionFormApi = ReturnType<typeof useConnectionForm>

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <span role="alert" className="text-xs leading-tight text-red-400">
      {message}
    </span>
  )
}

function FormSection({
  id,
  step,
  title,
  description,
  children
}: {
  id?: string
  step: string
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section id={id} className="overflow-hidden rounded-xl border border-(--input-border-color) bg-card">
      <header className="flex items-center gap-3 border-b border-primary-dark/20 px-5 py-3.5">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-accent/12 font-mono text-caption font-semibold text-accent">
          {step}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
            {title}
          </h3>
          <p className="mt-0.5 text-[11.5px] leading-snug text-text-muted/90">
            {description}
          </p>
        </div>
      </header>
      <div className="flex flex-col gap-5 p-5">{children}</div>
    </section>
  )
}

export interface ConnectionFormSectionsProps {
  form: ConnectionFormApi
  selectedConnectionName: string | null
  sshEnabled: boolean
  sslEnabled: boolean
  sshAuthType: 'key' | 'password'
  onBrowseFile: (field: FilePathField) => void
  onClearFile: (field: FilePathField) => void
}

export function ConnectionFormSections({
  form,
  selectedConnectionName,
  sshEnabled,
  sslEnabled,
  sshAuthType,
  onBrowseFile,
  onClearFile
}: ConnectionFormSectionsProps) {
  const { t } = useTranslation()

  const sslFields: Array<{
    field: FilePathField
    id: string
    label: string
    hint: string
    description: string
  }> = [
    {
      field: 'sslCaCert',
      id: 'ssl-ca-cert',
      label: t('connections.ssl.caLabel'),
      hint: t('connections.ssl.caHint'),
      description: t('connections.ssl.caDescription')
    },
    {
      field: 'sslClientCert',
      id: 'ssl-client-cert',
      label: t('connections.ssl.clientCertLabel'),
      hint: t('connections.ssl.clientCertHint'),
      description: t('connections.ssl.clientCertDescription')
    },
    {
      field: 'sslClientKey',
      id: 'ssl-client-key',
      label: t('connections.ssl.clientKeyLabel'),
      hint: t('connections.ssl.clientKeyHint'),
      description: t('connections.ssl.clientKeyDescription')
    }
  ]

  return (
    <>
      <FormSection
        step="01"
        title={t('connections.stepConnection.title')}
        description={t('connections.stepConnection.description')}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <form.Field name="database">
            {(field) => {
              const error = extractFieldErrorMessage(field.state.meta.errors)
              return (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="conn-database">{t('connections.connection.databaseLabel')}</Label>
                  <TextField
                    id="conn-database"
                    placeholder={t('connections.connection.databasePlaceholder')}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError message={error} />
                </div>
              )
            }}
          </form.Field>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="conn-engine" className="flex items-center gap-1.5">
              {t('connections.connection.engineLabel')}
              <Tooltip.Provider delayDuration={200}>
                <Tooltip.Root>
                  <Tooltip.Trigger asChild>
                    {/* accessible name provided by aria-label */}
                    <button
                      type="button"
                      aria-label={t('connections.connection.engineInfoAria')}
                      className="rounded-full text-text-muted transition-colors hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none"
                    >
                      <InfoIcon className="size-3.5" />
                    </button>
                  </Tooltip.Trigger>
                  <Tooltip.Content side="top" className="max-w-xs text-xs leading-relaxed">
                    {t('connections.connection.engineHint')}
                  </Tooltip.Content>
                </Tooltip.Root>
              </Tooltip.Provider>
            </Label>
            <form.Field name="engine">
              {(field) => (
                <EngineSelect
                  id="conn-engine"
                  value={field.state.value}
                  onValueChange={(nextValue) => field.handleChange(nextValue)}
                  aria-label={t('connections.connection.engineLabel')}
                />
              )}
            </form.Field>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <form.Field name="name">
            {(field) => {
              const error = extractFieldErrorMessage(field.state.meta.errors)
              return (
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <Label htmlFor="conn-name">{t('connections.connection.nameLabel')}</Label>
                  <TextField
                    id="conn-name"
                    placeholder={t('connections.connection.namePlaceholder')}
                    aria-invalid={Boolean(error)}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError message={error} />
                </div>
              )
            }}
          </form.Field>

          <form.Field name="color">
            {(field) => {
              const error = extractFieldErrorMessage(field.state.meta.errors)
              const hex = normalizeHexColor(field.state.value)
              return (
                <div className="flex flex-col gap-1.5">
                  <span
                    id="conn-color-label"
                    className="block text-sm leading-none font-medium tracking-[0.01em] text-(--color-workbench-foreground) select-none"
                  >
                    {t('connections.connection.colorLabel')}
                  </span>
                  <Popover.Root>
                    <Popover.Trigger asChild>
                      <button
                        type="button"
                        id="conn-color-picker"
                        aria-labelledby="conn-color-label"
                        className="flex h-10 w-full items-center gap-2 rounded-field border border-(--input-border-color) bg-(--input-background) px-3 shadow-sm transition-colors hover:bg-(--select-item-active-background) focus-visible:border-(--input-focus-border-color) focus-visible:outline-none"
                      >
                        <span
                          aria-hidden="true"
                          className="size-4 shrink-0 rounded-full border border-(--input-border-color)"
                          style={{ backgroundColor: hex }}
                        />
                        <span className="flex-1 truncate text-left font-mono text-xs text-(--input-foreground) uppercase select-all">
                          {hex}
                        </span>
                        <ChevronDownIcon className="size-4 shrink-0 text-text-muted" />
                      </button>
                    </Popover.Trigger>
                    <Popover.Content className="w-72 p-3">
                      <p className="mb-2 text-caption font-semibold tracking-wider text-text-muted uppercase">
                        {t('connections.connection.colorLabel')}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {COLOR_PRESETS.map((preset) => {
                          const selected = hex === preset.value
                          return (
                            // accessible name provided by aria-label
                            <button
                              key={preset.value}
                              type="button"
                              title={t(`connections.colors.${preset.key}`)}
                              aria-label={t(`connections.colors.${preset.key}`)}
                              aria-pressed={selected}
                              onClick={() => field.handleChange(preset.value)}
                              className={cn(
                                'size-5 touch-manipulation rounded-full border-2 transition-all active:scale-95',
                                selected
                                  ? 'scale-110 border-white ring-2 ring-accent'
                                  : 'border-transparent hover:scale-105'
                              )}
                              style={{ backgroundColor: preset.value }}
                            />
                          )
                        })}
                      </div>
                      <div className="mt-3 flex items-center gap-2 border-t border-primary-dark/30 pt-3">
                        <Popover.Root>
                          <Popover.Trigger asChild>
                            {/* accessible name provided by aria-label */}
                            <button
                              type="button"
                              data-testid="conn-custom-color"
                              aria-label={t('connections.connection.colorLabel')}
                              className="size-5 shrink-0 cursor-pointer rounded-[4px] border border-(--input-border-color)"
                              style={{ backgroundColor: hex }}
                            />
                          </Popover.Trigger>
                          <Popover.Content sideOffset={6} align="start" className="w-auto border-none bg-transparent p-0 shadow-none">
                            <ColorPicker
                              color={hex}
                              onChange={(nextHex) => field.handleChange(normalizeHexColor(nextHex, field.state.value))}
                            />
                          </Popover.Content>
                        </Popover.Root>
                        <span className="min-w-0 flex-1 truncate font-mono text-xs text-(--input-foreground) uppercase select-all">
                          {hex}
                        </span>
                      </div>
                    </Popover.Content>
                  </Popover.Root>
                  <FieldError message={error} />
                </div>
              )
            }}
          </form.Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <form.Field name="host">
            {(field) => {
              const error = extractFieldErrorMessage(field.state.meta.errors)
              return (
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <Label htmlFor="conn-host">{t('connections.connection.hostLabel')}</Label>
                  <TextField
                    id="conn-host"
                    placeholder={t('connections.connection.hostPlaceholder')}
                    aria-invalid={Boolean(error)}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError message={error} />
                </div>
              )
            }}
          </form.Field>

          <form.Field name="port">
            {(field) => {
              const error = extractFieldErrorMessage(field.state.meta.errors)
              return (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="conn-port">{t('connections.connection.portLabel')}</Label>
                  <NumberField
                    id="conn-port"
                    min={1}
                    max={65535}
                    placeholder="3306"
                    aria-invalid={Boolean(error)}
                    value={Number.isNaN(field.state.value) ? '' : field.state.value}
                    onBlur={field.handleBlur}
                    onValueChange={(nextValue) => field.handleChange(nextValue === '' ? Number.NaN : nextValue)}
                  />
                  <FieldError message={error} />
                </div>
              )
            }}
          </form.Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <form.Field name="username">
            {(field) => {
              const error = extractFieldErrorMessage(field.state.meta.errors)
              return (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="conn-username">{t('connections.connection.userLabel')}</Label>
                  <TextField
                    id="conn-username"
                    placeholder={t('connections.connection.userPlaceholder')}
                    aria-invalid={Boolean(error)}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError message={error} />
                </div>
              )
            }}
          </form.Field>

          <form.Field name="password">
            {(field) => {
              const error = extractFieldErrorMessage(field.state.meta.errors)
              return (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="conn-password">{t('connections.connection.passwordLabel')}</Label>
                  <PasswordField
                    id="conn-password"
                    placeholder={
                      selectedConnectionName
                        ? t('connections.connection.passwordPlaceholderEdit')
                        : t('connections.connection.passwordPlaceholder')
                    }
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError message={error} />
                </div>
              )
            }}
          </form.Field>
        </div>
      </FormSection>

      <FormSection
        step="02"
        title={t('connections.ssh.title')}
        description={t('connections.ssh.description')}
      >
        <div
          className={cn(
            'flex items-center justify-between gap-4 rounded-md border p-4 transition-colors',
            sshEnabled
              ? 'border-accent/35 bg-accent/8'
              : 'border-primary-dark/35 bg-(--input-background)/50'
          )}
        >
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-medium text-(--color-workbench-foreground)">
              {t('connections.ssh.enableLabel')}
            </span>
          </div>
          <form.Field name="sshEnabled">
            {(field) => (
              <Switch.Root
                aria-label={t('connections.ssh.enableLabel')}
                checked={field.state.value}
                onCheckedChange={(checked) => {
                  field.handleChange(checked)
                  if (!checked) form.setFieldValue('sshPassword', '')
                }}
              >
                <Switch.Thumb />
              </Switch.Root>
            )}
          </form.Field>
        </div>

        {sshEnabled && (
          <div className="flex flex-col gap-5 rounded-md border border-accent/25 bg-(--color-workbench-background)/60 p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <form.Field name="sshHost">
                {(field) => {
                  const error = extractFieldErrorMessage(field.state.meta.errors)
                  return (
                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                      <Label htmlFor="ssh-host">{t('connections.ssh.hostLabel')}</Label>
                      <TextField
                        id="ssh-host"
                        placeholder={t('connections.ssh.hostPlaceholder')}
                        aria-invalid={Boolean(error)}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.target.value)}
                      />
                      <FieldError message={error} />
                    </div>
                  )
                }}
              </form.Field>

              <form.Field name="sshPort">
                {(field) => {
                  const error = extractFieldErrorMessage(field.state.meta.errors)
                  return (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="ssh-port">{t('connections.ssh.portLabel')}</Label>
                      <NumberField
                        id="ssh-port"
                        min={1}
                        max={65535}
                        placeholder="22"
                        aria-invalid={Boolean(error)}
                        value={Number.isNaN(field.state.value) ? '' : field.state.value}
                        onBlur={field.handleBlur}
                        onValueChange={(nextValue) => field.handleChange(nextValue === '' ? Number.NaN : nextValue)}
                      />
                      <FieldError message={error} />
                    </div>
                  )
                }}
              </form.Field>
            </div>

            <form.Field name="sshUsername">
              {(field) => {
                const error = extractFieldErrorMessage(field.state.meta.errors)
                return (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ssh-user">{t('connections.ssh.userLabel')}</Label>
                    <TextField
                      id="ssh-user"
                      placeholder={t('connections.ssh.userPlaceholder')}
                      aria-invalid={Boolean(error)}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                    <FieldError message={error} />
                  </div>
                )
              }}
            </form.Field>

            <Separator />

            <form.Field name="sshAuthType">
              {(field) => {
                const error = extractFieldErrorMessage(field.state.meta.errors)
                return (
                  <div className="flex flex-col gap-2">
                    <span
                      id="ssh-auth-mode-label"
                      className="block text-sm leading-none font-medium tracking-[0.01em] text-(--color-workbench-foreground) select-none"
                    >
                      {t('connections.ssh.authMethodLabel')}
                    </span>
                    <RadioGroup
                      id="ssh-auth-mode"
                      aria-labelledby="ssh-auth-mode-label"
                      name="sshAuthType"
                      value={field.state.value}
                      onValueChange={(nextValue) => field.handleChange(nextValue as 'key' | 'password')}
                      className="flex flex-row gap-6"
                    >
                      <RadioRoot value="key">
                        <RadioLabel className="cursor-pointer text-xs">
                          {t('connections.ssh.authKey')}
                        </RadioLabel>
                      </RadioRoot>
                      <RadioRoot value="password">
                        <RadioLabel className="cursor-pointer text-xs">
                          {t('connections.ssh.authPassword')}
                        </RadioLabel>
                      </RadioRoot>
                    </RadioGroup>
                    <FieldError message={error} />
                  </div>
                )
              }}
            </form.Field>

            {sshAuthType === 'key'
              ? (
                  <div className="flex flex-col gap-4">
                    <form.Field name="sshPrivateKeyPath">
                      {(field) => (
                        <FileDropzone
                          id="ssh-private-key"
                          label={t('connections.ssh.keyLabel')}
                          hint={t('connections.ssh.keyHint')}
                          description={t('connections.ssh.keyDescription')}
                          value={field.state.value}
                          error={extractFieldErrorMessage(field.state.meta.errors)}
                          onBrowse={() => onBrowseFile('sshPrivateKeyPath')}
                          onClear={() => onClearFile('sshPrivateKeyPath')}
                        />
                      )}
                    </form.Field>
                    <form.Field name="sshPassword">
                      {(field) => (
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor="ssh-key-passphrase">{t('connections.ssh.passphraseLabel')}</Label>
                          <PasswordField
                            id="ssh-key-passphrase"
                            placeholder={t('connections.ssh.passphrasePlaceholder')}
                            value={field.state.value}
                            onBlur={field.handleBlur}
                            onChange={(event) => field.handleChange(event.target.value)}
                          />
                          <FieldError message={extractFieldErrorMessage(field.state.meta.errors)} />
                        </div>
                      )}
                    </form.Field>
                  </div>
                )
              : (
                  <form.Field name="sshPassword">
                    {(field) => (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="ssh-auth-password">{t('connections.ssh.sshPasswordLabel')}</Label>
                        <PasswordField
                          id="ssh-auth-password"
                          placeholder={t('connections.ssh.sshPasswordPlaceholder')}
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.target.value)}
                        />
                        <FieldError message={extractFieldErrorMessage(field.state.meta.errors)} />
                      </div>
                    )}
                  </form.Field>
                )}
          </div>
        )}
      </FormSection>

      <FormSection
        step="03"
        title={t('connections.ssl.title')}
        description={t('connections.ssl.description')}
      >
        <div
          className={cn(
            'flex items-center justify-between gap-4 rounded-md border p-4 transition-colors',
            sslEnabled
              ? 'border-accent/35 bg-accent/8'
              : 'border-primary-dark/35 bg-(--input-background)/50'
          )}
        >
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-medium text-(--color-workbench-foreground)">
              {t('connections.ssl.enableLabel')}
            </span>
          </div>
          <form.Field name="sslEnabled">
            {(field) => (
              <Switch.Root
                aria-label={t('connections.ssl.enableLabel')}
                checked={field.state.value}
                onCheckedChange={(checked) => field.handleChange(checked)}
              >
                <Switch.Thumb />
              </Switch.Root>
            )}
          </form.Field>
        </div>

        {sslEnabled && (
          <div className="flex flex-col gap-5 rounded-md border border-accent/25 bg-(--color-workbench-background)/60 p-5">
            {sslFields.map((item) => (
              <form.Field key={item.id} name={item.field}>
                {(field) => (
                  <FileDropzone
                    id={item.id}
                    label={item.label}
                    hint={item.hint}
                    description={item.description}
                    value={field.state.value}
                    error={extractFieldErrorMessage(field.state.meta.errors)}
                    onBrowse={() => onBrowseFile(item.field)}
                    onClear={() => onClearFile(item.field)}
                  />
                )}
              </form.Field>
            ))}

            <div className="flex items-start gap-2 pt-1">
              <form.Field name="sslAcceptInvalidCerts">
                {(field) => (
                  <Checkbox.Root
                    checked={field.state.value}
                    onCheckedChange={(checked) => field.handleChange(Boolean(checked))}
                  >
                    <Checkbox.Label className="cursor-pointer text-xs text-text-muted">
                      {t('connections.ssl.acceptInvalid')}
                    </Checkbox.Label>
                  </Checkbox.Root>
                )}
              </form.Field>
            </div>
          </div>
        )}
      </FormSection>
    </>
  )
}
