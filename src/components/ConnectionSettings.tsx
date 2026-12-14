import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { listConnections, type SavedConnection } from '#/bridge/connection'
import { patchAppConfig, useAppConfig } from '#/bridge/config'
import { SelectField } from '#/components/SelectField'
import { SettingsRow } from '#/components/SettingsPrimitives'
import * as Switch from '#/components/Switch'

export function ConnectionSettings() {
  const { t } = useTranslation()
  const config = useAppConfig()
  const autoConnect = config.connections?.autoConnect ?? false
  const autoConnectName = config.connections?.autoConnectName ?? ''
  const [connections, setConnections] = useState<SavedConnection[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    listConnections()
      .then((results) => {
        if (!cancelled) setConnections(results)
      })
      .catch(() => {
        if (!cancelled) setConnections([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const options = connections.map((connection) => ({
    value: connection.name,
    label: connection.name
  }))

  const handleAutoConnectChange = async (checked: boolean) => {
    const patches: Array<{ key: string, value: unknown }> = [
      { key: 'connections.autoConnect', value: checked }
    ]

    if (checked && !autoConnectName && connections.length > 0) {
      patches.push({
        key: 'connections.autoConnectName',
        value: connections[0].name
      })
    }

    if (!checked) {
      patches.push({ key: 'connections.autoConnectName', value: '' })
    }

    await patchAppConfig(patches)
  }

  const handleNameChange = async (value: string) => {
    await patchAppConfig([
      { key: 'connections.autoConnectName', value }
    ])
  }

  return (
    <div className="flex flex-col divide-y divide-line/60">
      <SettingsRow
        title={t('connections.settings.autoConnectTitle')}
        description={t('connections.settings.autoConnectDescription')}
      >
        <Switch.Root
          id="auto-connect-switch"
          aria-label={t('connections.settings.autoConnectTitle')}
          checked={autoConnect}
          onCheckedChange={(checked) => {
            void handleAutoConnectChange(checked)
          }}
        >
          <Switch.Thumb />
        </Switch.Root>
      </SettingsRow>

      {autoConnect && (
        <div className="border-l-2 border-accent/40 bg-(--input-background)/25">
          <SettingsRow
            title={t('connections.settings.autoConnectTarget')}
            description={t('connections.settings.autoConnectTargetDescription')}
          >
            <div className="w-full sm:w-60">
              <SelectField
                id="auto-connect-name"
                aria-label={t('connections.settings.autoConnectTarget')}
                value={autoConnectName}
                disabled={loading || connections.length === 0}
                placeholder={
                  connections.length > 0
                    ? t('connections.settings.selectConnection')
                    : t('connections.settings.noSavedConnections')
                }
                options={options}
                onValueChange={(value) => {
                  void handleNameChange(value)
                }}
                matchTriggerWidth
                size="sm"
              />
            </div>
          </SettingsRow>
        </div>
      )}
    </div>
  )
}
