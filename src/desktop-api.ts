import type { AppSettings, DesktopBridge, SettingsChangeListener } from '../shared/app-types'
import { defaultSettings } from '../shared/default-settings'

let fallbackSettings: AppSettings = structuredClone(defaultSettings)
const settingsListeners = new Set<SettingsChangeListener>()

function notifySettingsListeners() {
  for (const listener of settingsListeners) {
    listener(fallbackSettings)
  }
}

function mergeFallbackSettings(patch: Partial<AppSettings>): AppSettings {
  fallbackSettings = {
    ...fallbackSettings,
    ...patch,
    windowBounds: {
      ...fallbackSettings.windowBounds,
      ...patch.windowBounds,
    },
    timeSync: {
      ...fallbackSettings.timeSync,
      ...patch.timeSync,
    },
  }

  notifySettingsListeners()

  return fallbackSettings
}

const fallbackBridge: DesktopBridge = {
  settings: {
    get: async () => fallbackSettings,
    update: async (patch) => mergeFallbackSettings(patch),
    reset: async () => {
      fallbackSettings = structuredClone(defaultSettings)
      notifySettingsListeners()
      return fallbackSettings
    },
    subscribe: (listener) => {
      settingsListeners.add(listener)

      return () => {
        settingsListeners.delete(listener)
      }
    },
  },
  shell: {
    openExternal: async (url) => {
      globalThis.open?.(url, '_blank', 'noopener,noreferrer')
    },
  },
  timeSync: {
    syncNow: async () => {
      const errorText = '瀏覽器預覽模式不支援 NTP 校時。'

      mergeFallbackSettings({
        timeSync: {
          ...fallbackSettings.timeSync,
          lastError: errorText,
        },
      })

      throw new Error(errorText)
    },
  },
}

const bridgedApi = (globalThis as typeof globalThis & { winClock?: DesktopBridge }).winClock

export const desktopApi = bridgedApi ?? fallbackBridge