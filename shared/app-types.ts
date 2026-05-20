export type ThemeMode = 'matrix' | 'aurora' | 'vacuumTube'

export type AlarmRepeatMode = 'once' | 'minute' | 'hour' | 'day' | 'week' | 'weekday'

export interface AlarmRepeatRule {
  mode: AlarmRepeatMode
  interval: number
}

export type AccountSyncProvider = 'github' | 'google'

export type AccountSyncDirection = 'push' | 'pull'

export type RuntimePlatform = 'browser' | 'win32' | 'darwin' | 'linux' | 'unknown'

export interface NotificationAction {
  playSound: boolean
  soundPath: string
  openUrl: string
}

export interface AlarmItem {
  id: string
  label: string
  targetIso: string
  enabled: boolean
  repeat: AlarmRepeatRule
  action: NotificationAction
}

export interface CountdownItem {
  id: string
  label: string
  durationMinutes: number
  endsAtIso: string
  enabled: boolean
  autoRestart: boolean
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
  resyncOnResume: boolean
}

export interface AccountSyncSettings {
  enabled: boolean
  provider: AccountSyncProvider
  authToken: string
  remoteFileId: string | null
  filename: string
  autoSync: boolean
  lastSyncedIso: string | null
  lastError: string | null
  lastSyncDirection: AccountSyncDirection | null
}

export interface RuntimeInfo {
  platform: RuntimePlatform
  appVersion: string
}

export type SettingsChangeListener = (settings: AppSettings) => void

export type SoundPlaybackListener = (audioFileUrl: string) => void

export interface AppSettings {
  themeMode: ThemeMode
  backgroundColor: string
  accentColor: string
  fontScale: number
  alwaysOnTop: boolean
  showMilliseconds: boolean
  windowBounds: WindowBounds
  alarms: AlarmItem[]
  countdowns: CountdownItem[]
  timeSync: TimeSyncSettings
  accountSync: AccountSyncSettings
}

export interface DesktopBridge {
  settings: {
    get: () => Promise<AppSettings>
    update: (patch: Partial<AppSettings>) => Promise<AppSettings>
    reset: () => Promise<AppSettings>
    importFromFile: () => Promise<AppSettings>
    exportToFile: () => Promise<string | null>
    subscribe: (listener: SettingsChangeListener) => () => void
  }
  shell: {
    openExternal: (url: string) => Promise<void>
  }
  timeSync: {
    syncNow: () => Promise<AppSettings>
  }
  media: {
    chooseSoundFile: () => Promise<string | null>
    onPlaySound: (listener: SoundPlaybackListener) => () => void
  }
  accountSync: {
    push: () => Promise<AppSettings>
    pull: () => Promise<AppSettings>
  }
  system: {
    getRuntimeInfo: () => Promise<RuntimeInfo>
  }
}