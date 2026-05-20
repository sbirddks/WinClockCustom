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
    accountSync: {
      ...fallbackSettings.accountSync,
      ...patch.accountSync,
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
    importFromFile: async () => {
      throw new Error('瀏覽器預覽模式不支援設定匯入。')
    },
    exportToFile: async () => {
      throw new Error('瀏覽器預覽模式不支援設定匯出。')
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
  media: {
    chooseSoundFile: async () => null,
    onPlaySound: () => () => undefined,
  },
  accountSync: {
    push: async () => {
      const errorText = '瀏覽器預覽模式不支援帳號同步。'

      mergeFallbackSettings({
        accountSync: {
          ...fallbackSettings.accountSync,
          lastError: errorText,
        },
      })

      throw new Error(errorText)
    },
    pull: async () => {
      const errorText = '瀏覽器預覽模式不支援帳號同步。'

      mergeFallbackSettings({
        accountSync: {
          ...fallbackSettings.accountSync,
          lastError: errorText,
        },
      })

      throw new Error(errorText)
    },
  },
  system: {
    getRuntimeInfo: async () => ({
      platform: 'browser',
      appVersion: 'preview',
    }),
  },
}

const bridgedApi = (globalThis as typeof globalThis & { winClock?: DesktopBridge }).winClock

export const desktopApi = bridgedApi ?? fallbackBridge