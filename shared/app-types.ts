export interface NotificationAction {
  playSound: boolean
  openUrl: string
}

export interface AlarmItem {
  id: string
  label: string
  targetIso: string
  enabled: boolean
  action: NotificationAction
}

export interface CountdownItem {
  id: string
  label: string
  durationMinutes: number
  endsAtIso: string
  enabled: boolean
  action: NotificationAction
}

export interface WindowBounds {
  width: number
  height: number
  x?: number
  y?: number
}

export interface TimeSyncSettings {
  enabled: boolean
  intervalMinutes: number
  lastSuccessfulSyncIso: string | null
  lastError: string | null
  offsetMs: number
  source: string | null
}

export type SettingsChangeListener = (settings: AppSettings) => void

export interface AppSettings {
  themeMode: 'matrix'
  backgroundColor: string
  accentColor: string
  fontScale: number
  alwaysOnTop: boolean
  showMilliseconds: boolean
  windowBounds: WindowBounds
  alarms: AlarmItem[]
  countdowns: CountdownItem[]
  timeSync: TimeSyncSettings
}

export interface DesktopBridge {
  settings: {
    get: () => Promise<AppSettings>
    update: (patch: Partial<AppSettings>) => Promise<AppSettings>
    reset: () => Promise<AppSettings>
    subscribe: (listener: SettingsChangeListener) => () => void
  }
  shell: {
    openExternal: (url: string) => Promise<void>
  }
  timeSync: {
    syncNow: () => Promise<AppSettings>
  }
}