import type { AlarmItem, AlarmRepeatMode, RuntimeInfo, ThemeMode } from '../../shared/app-types'

export const localeDateOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  fractionalSecondDigits: 3,
} satisfies Intl.DateTimeFormatOptions

export type SettingsSectionId = 'display' | 'alarms' | 'countdowns' | 'timeSync' | 'sync'

export type ThemePreset = {
  id: ThemeMode
  label: string
  description: string
  backgroundColor: string
  accentColor: string
}

export type ScheduledPreviewItem = {
  id: string
  kindLabel: '提醒' | '倒數'
  label: string
  openUrl: string
  scheduledIso: string
  scheduledTimeMs: number
}

export const themePresets = {
  matrix: {
    id: 'matrix',
    label: 'Matrix',
    description: '黑底綠光，維持高對比的數位桌面風格。',
    backgroundColor: '#020b05',
    accentColor: '#58ff8a',
  },
  aurora: {
    id: 'aurora',
    label: 'Aurora',
    description: '偏冷色的霧光主題，適合柔和長時間顯示。',
    backgroundColor: '#07111c',
    accentColor: '#8fe8ff',
  },
  vacuumTube: {
    id: 'vacuumTube',
    label: 'Vacuum Tube',
    description: '暖橘色發光玻璃感，模擬真空管儀表。',
    backgroundColor: '#140705',
    accentColor: '#ffba6e',
  },
} satisfies Record<ThemeMode, ThemePreset>

export const alarmRepeatModeOptions = [
  { value: 'once', label: '單次' },
  { value: 'minute', label: '每幾分鐘' },
  { value: 'hour', label: '每幾小時' },
  { value: 'day', label: '每幾天' },
  { value: 'week', label: '每幾週' },
  { value: 'weekday', label: '每個工作日' },
] satisfies Array<{ value: AlarmRepeatMode; label: string }>

function pad(value: number): string {
  return value.toString().padStart(2, '0')
}

export function formatClock(now: Date, showMilliseconds: boolean): { dateLine: string; timeLine: string } {
  const dateLine = `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())}`
  const baseTime = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  const timeLine = showMilliseconds ? `${baseTime}:${now.getMilliseconds().toString().padStart(3, '0')}` : baseTime

  return { dateLine, timeLine }
}

export function formatListDate(iso: string): string {
  const value = new Date(iso)

  if (Number.isNaN(value.getTime())) {
    return '未設定'
  }

  return value.toLocaleString('zh-TW', localeDateOptions)
}

export function getCorrectedNow(offsetMs: number): Date {
  return new Date(Date.now() + offsetMs)
}

export function formatOffset(offsetMs: number): string {
  const sign = offsetMs >= 0 ? '+' : '-'
  return `${sign}${Math.abs(offsetMs).toLocaleString('zh-TW')} ms`
}

export function formatRemainingTime(diffMs: number): string {
  if (diffMs <= 0) {
    return '即將觸發'
  }

  const totalSeconds = Math.ceil(diffMs / 1000)
  const totalMinutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  const days = Math.floor(hours / 24)

  if (days > 0) {
    return `${days} 天 ${hours % 24} 小時`
  }

  if (hours > 0) {
    return `${hours} 小時 ${minutes} 分`
  }

  if (minutes > 0) {
    return `${minutes} 分 ${seconds} 秒`
  }

  return `${seconds} 秒`
}

export function getFileName(filePath: string): string {
  if (!filePath) {
    return '使用系統提示音'
  }

  const normalizedPath = filePath.replaceAll('\\', '/')
  return normalizedPath.split('/').at(-1) ?? filePath
}

export function formatRepeatRule(alarm: AlarmItem): string {
  switch (alarm.repeat.mode) {
    case 'minute':
      return `每 ${alarm.repeat.interval} 分鐘`
    case 'hour':
      return `每 ${alarm.repeat.interval} 小時`
    case 'day':
      return `每 ${alarm.repeat.interval} 天`
    case 'week':
      return `每 ${alarm.repeat.interval} 週`
    case 'weekday':
      return '每個工作日'
    case 'once':
    default:
      return '單次提醒'
  }
}

export function formatRuntimePlatform(platform: RuntimeInfo['platform']): string {
  switch (platform) {
    case 'win32':
      return 'Windows'
    case 'darwin':
      return 'macOS'
    case 'linux':
      return 'Linux'
    case 'browser':
      return '瀏覽器預覽'
    default:
      return '未知平台'
  }
}

export function getSyncMenuMeta(
  enabled: boolean,
  provider: 'google' | 'github',
  syncBusyDirection: 'push' | 'pull' | null,
): string {
  if (syncBusyDirection) {
    return syncBusyDirection === 'push' ? '推送中' : '拉取中'
  }

  if (!enabled) {
    return '未啟用'
  }

  return provider === 'google' ? 'Google' : 'GitHub'
}

export function requiresRepeatInterval(mode: AlarmRepeatMode): boolean {
  return mode !== 'once' && mode !== 'weekday'
}

export function toDateTimeLocalValue(date: Date): string {
  const year = date.getFullYear()
  const month = pad(date.getMonth() + 1)
  const day = pad(date.getDate())
  const hours = pad(date.getHours())
  const minutes = pad(date.getMinutes())

  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export function parseScheduledTimeMs(iso: string): number | null {
  const parsedTimeMs = Date.parse(iso)

  if (Number.isNaN(parsedTimeMs)) {
    return null
  }

  return parsedTimeMs
}
