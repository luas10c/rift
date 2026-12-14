import { z } from 'zod'

import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import type { ConnectionConfig, SaveConnectionPayload, SavedConnection } from '#/bridge/connection'
import { formatColor, parseColor } from '#/components/ColorPicker'

export const COLOR_PRESETS = [
  { key: 'emerald', value: '#20e28e' },
  { key: 'skyBlue', value: '#38bdf8' },
  { key: 'indigo', value: '#818cf8' },
  { key: 'purple', value: '#a855f7' },
  { key: 'rose', value: '#f43f5e' },
  { key: 'orange', value: '#f97316' },
  { key: 'amber', value: '#eab308' },
  { key: 'slate', value: '#64748b' }
] as const

export const DEFAULT_CONNECTION_COLOR = '#20e28e'

export function normalizeHexColor(value: string, fallback = DEFAULT_CONNECTION_COLOR): string {
  const parsed = parseColor(value)
  if (!parsed) return fallback
  return formatColor(parsed.h, parsed.s, parsed.v, 1, 'hex')
}

export function isValidHexColor(value: string): boolean {
  return parseColor(value) !== null
}

export type TranslateFn = (key: string) => string

const PT_VALIDATION_MESSAGES: Record<string, string> = {
  'connections.validation.invalidPort': 'Porta inválida',
  'connections.validation.portInteger': 'Porta deve ser um número inteiro',
  'connections.validation.portRange': 'Porta deve ser entre 1 e 65535',
  'connections.validation.nameRequired': 'Informe um nome',
  'connections.validation.hostRequired': 'Informe o host',
  'connections.validation.usernameRequired': 'Informe o usuário',
  'connections.validation.invalidColor': 'Cor inválida',
  'connections.validation.engineRequired': 'Selecione uma engine',
  'connections.validation.sshHostRequired': 'Informe o host SSH',
  'connections.validation.sshUsernameRequired': 'Informe o usuário SSH',
  'connections.validation.sshPrivateKeyRequired': 'Informe o caminho da chave privada'
}

export function buildConnectionFormSchema(
  t: TranslateFn = (key) => PT_VALIDATION_MESSAGES[key] ?? key
) {
  const portSchema = z
    .number({ message: t('connections.validation.invalidPort') })
    .int(t('connections.validation.portInteger'))
    .min(1, t('connections.validation.portRange'))
    .max(65535, t('connections.validation.portRange'))
    .refine((val) => Number.isFinite(val), { message: t('connections.validation.invalidPort') })

  return z
    .object({
      name: z.string().trim().min(1, t('connections.validation.nameRequired')),
      host: z.string().trim().min(1, t('connections.validation.hostRequired')),
      port: portSchema,
      username: z.string().trim().min(1, t('connections.validation.usernameRequired')),
      password: z.string(),
      database: z.string().trim(),
      color: z.string().refine(isValidHexColor, t('connections.validation.invalidColor')),
      engine: z.string().trim().min(1, t('connections.validation.engineRequired')),
      sshEnabled: z.boolean(),
      sshHost: z.string(),
      sshPort: portSchema,
      sshUsername: z.string(),
      sshAuthType: z.enum(['key', 'password']),
      sshPrivateKeyPath: z.string(),
      sshPassword: z.string(),
      sslEnabled: z.boolean(),
      sslCaCert: z.string(),
      sslClientCert: z.string(),
      sslClientKey: z.string(),
      sslAcceptInvalidCerts: z.boolean()
    })
    .superRefine((values, ctx) => {
      if (!values.sshEnabled) return
      if (!values.sshHost.trim()) {
        ctx.addIssue({ code: 'custom', path: ['sshHost'], message: t('connections.validation.sshHostRequired') })
      }
      if (!values.sshUsername.trim()) {
        ctx.addIssue({ code: 'custom', path: ['sshUsername'], message: t('connections.validation.sshUsernameRequired') })
      }
      if (values.sshAuthType === 'key' && !values.sshPrivateKeyPath.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['sshPrivateKeyPath'],
          message: t('connections.validation.sshPrivateKeyRequired')
        })
      }
    })
}

export const connectionFormSchema = buildConnectionFormSchema()

export type ConnectionFormValues = z.infer<typeof connectionFormSchema>

export type ConnectionSubmitMeta = {
  connectAfterSave: boolean
}

export function extractFieldErrorMessage(errors: readonly unknown[]): string | undefined {
  for (const error of errors) {
    if (typeof error === 'string' && error.trim().length > 0) {
      return error
    }
    if (
      typeof error === 'object'
      && error !== null
      && 'message' in error
      && typeof (error as { message: unknown }).message === 'string'
    ) {
      const msg = (error as { message: string }).message
      if (msg.trim().length > 0) return msg
    }
  }
  return undefined
}

export const DEFAULT_CONNECTION_VALUES: ConnectionFormValues = {
  name: '',
  host: '127.0.0.1',
  port: 3306,
  username: 'root',
  password: '',
  database: '',
  color: DEFAULT_CONNECTION_COLOR,
  engine: DEFAULT_ENGINE,
  sshEnabled: false,
  sshHost: '',
  sshPort: 22,
  sshUsername: '',
  sshAuthType: 'key',
  sshPrivateKeyPath: '',
  sshPassword: '',
  sslEnabled: false,
  sslCaCert: '',
  sslClientCert: '',
  sslClientKey: '',
  sslAcceptInvalidCerts: false
}

export function savedConnectionToForm(conn: SavedConnection): ConnectionFormValues {
  return {
    name: conn.name,
    host: conn.host,
    port: conn.port,
    username: conn.username,
    password: '',
    database: conn.database ?? '',
    color: normalizeHexColor(conn.color ?? DEFAULT_CONNECTION_COLOR),
    engine: normalizeEngine(conn.engine),
    sshEnabled: Boolean(conn.ssh),
    sshHost: conn.ssh?.host ?? '',
    sshPort: conn.ssh?.port ?? 22,
    sshUsername: conn.ssh?.username ?? '',
    sshAuthType: conn.ssh?.private_key_path ? 'key' : 'password',
    sshPrivateKeyPath: conn.ssh?.private_key_path ?? '',
    sshPassword: '',
    sslEnabled: Boolean(conn.ssl),
    sslCaCert: conn.ssl?.ca_cert ?? '',
    sslClientCert: conn.ssl?.client_cert ?? '',
    sslClientKey: conn.ssl?.client_key ?? '',
    sslAcceptInvalidCerts: conn.ssl?.accept_invalid_certs ?? false
  }
}

export function toConnectionConfig(values: ConnectionFormValues): ConnectionConfig {
  return {
    host: values.host.trim(),
    port: Number(values.port),
    username: values.username.trim(),
    password: values.password,
    database: values.database.trim() ? values.database.trim() : null,
    ssh: values.sshEnabled
      ? {
          host: values.sshHost.trim(),
          port: Number(values.sshPort),
          username: values.sshUsername.trim(),
          private_key_path:
            values.sshAuthType === 'key' && values.sshPrivateKeyPath.trim()
              ? values.sshPrivateKeyPath.trim()
              : null,
          password: values.sshPassword || null
        }
      : null,
    ssl: values.sslEnabled
      ? {
          ca_cert: values.sslCaCert.trim() || null,
          client_cert: values.sslClientCert.trim() || null,
          client_key: values.sslClientKey.trim() || null,
          accept_invalid_certs: values.sslAcceptInvalidCerts
        }
      : null
  }
}

export function toSavePayload(values: ConnectionFormValues): SaveConnectionPayload {
  return {
    name: values.name.trim(),
    color: normalizeHexColor(values.color),
    engine: values.engine,
    ...toConnectionConfig(values)
  }
}
