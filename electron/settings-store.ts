import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app } from 'electron'

import type {
  AlarmItem,
  AlarmRepeatMode,
  AlarmRepeatRule,
  AppSettings,
  CountdownItem,
  NotificationAction,
  ThemeMode,
  WindowBounds,
} from '../shared/app-types.js'
import { defaultSettings } from '../shared/default-settings.js'

const SETTINGS_FILE_NAME = 'settings.json'
const SETTINGS_DIRECTORY_NAME = '.winclockcustom'
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i
const MIN_WINDOW_WIDTH = 540
const MIN_WINDOW_HEIGHT = 420
const MIN_FONT_SCALE = 0.7
const MAX_FONT_SCALE = 1.8
const MAX_TIME_OFFSET_MS = 24 * 60 * 60 * 1000
const THEME_MODES = new Set<ThemeMode>(['matrix', 'aurora', 'vacuumTube'])
const ALARM_REPEAT_MODES = new Set<AlarmRepeatMode>(['once', 'minute', 'hour', 'day', 'week', 'weekday'])
const ACCOUNT_SYNC_PROVIDERS = new Set(['github', 'google'])

function cloneDefaultSettings(): AppSettings {
  return structuredClone(defaultSettings)
}

function getSettingsFilePath(): string {
  return path.join(os.homedir(), SETTINGS_DIRECTORY_NAME, SETTINGS_FILE_NAME)
}

function getLegacySettingsFilePath(): string {
  return path.join(app.getPath('userData'), SETTINGS_FILE_NAME)
}

function migrateLegacySettingsFile(filePath: string): void {
  const legacyFilePath = getLegacySettingsFilePath()

  if (fs.existsSync(filePath) || !fs.existsSync(legacyFilePath)) {
    return
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.copyFileSync(legacyFilePath, filePath)
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return fallback
  }

  return Math.min(max, Math.max(min, value))
}

function normalizeColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !HEX_COLOR_PATTERN.test(value)) {
    return fallback
  }

  return value
}

function normalizeThemeMode(value: unknown, fallback: ThemeMode): ThemeMode {
  if (typeof value !== 'string' || !THEME_MODES.has(value as ThemeMode)) {
    return fallback
  }

  return value as ThemeMode
}

function normalizeWindowBounds(bounds?: Partial<WindowBounds>): WindowBounds {
  const fallback = defaultSettings.windowBounds

  return {
    width: clampNumber(bounds?.width, fallback.width, MIN_WINDOW_WIDTH, 2800),
    height: clampNumber(bounds?.height, fallback.height, MIN_WINDOW_HEIGHT, 1800),
    x: typeof bounds?.x === 'number' ? bounds.x : undefined,
    y: typeof bounds?.y === 'number' ? bounds.y : undefined,
  }
}

function normalizeAction(action?: Partial<NotificationAction>): NotificationAction {
  return {
    playSound: Boolean(action?.playSound),
    soundPath: typeof action?.soundPath === 'string' ? action.soundPath.trim() : '',
    openUrl: typeof action?.openUrl === 'string' ? action.openUrl.trim() : '',
  }
}

function normalizeRepeatRule(rule?: Partial<AlarmRepeatRule>): AlarmRepeatRule {
  const fallback = { mode: 'once', interval: 1 } satisfies AlarmRepeatRule
  const normalizedMode = typeof rule?.mode === 'string' && ALARM_REPEAT_MODES.has(rule.mode) ? rule.mode : fallback.mode

  return {
    mode: normalizedMode,
    interval:
      normalizedMode === 'once' || normalizedMode === 'weekday'
        ? 1
        : clampNumber(rule?.interval, fallback.interval, 1, 365),
  }
}

function normalizeAccountSync(
  value: (Partial<AppSettings['accountSync']> & { gistId?: string | null }) | undefined,
  fallback: AppSettings['accountSync'],
): AppSettings['accountSync'] {
  const remoteFileIdFromLegacy = typeof value?.gistId === 'string' && value.gistId.trim().length > 0 ? value.gistId.trim() : null
  const remoteFileId =
    typeof value?.remoteFileId === 'string' && value.remoteFileId.trim().length > 0
      ? value.remoteFileId.trim()
      : remoteFileIdFromLegacy

  return {
    enabled: Boolean(value?.enabled),
    provider: typeof value?.provider === 'string' && ACCOUNT_SYNC_PROVIDERS.has(value.provider) ? value.provider : fallback.provider,
    authToken: typeof value?.authToken === 'string' ? value.authToken.trim() : fallback.authToken,
    remoteFileId: remoteFileId ?? fallback.remoteFileId,
    filename: typeof value?.filename === 'string' && value.filename.trim().length > 0 ? value.filename.trim() : fallback.filename,
    autoSync: Boolean(value?.autoSync),
    lastSyncedIso: typeof value?.lastSyncedIso === 'string' ? value.lastSyncedIso : fallback.lastSyncedIso,
    lastError: typeof value?.lastError === 'string' ? value.lastError : fallback.lastError,
    lastSyncDirection: value?.lastSyncDirection === 'push' || value?.lastSyncDirection === 'pull' ? value.lastSyncDirection : fallback.lastSyncDirection,
  }
}

function normalizeAlarm(item: Partial<AlarmItem>, index: number): AlarmItem {
  const defaultTarget = new Date(Date.now() + (index + 1) * 60 * 60 * 1000).toISOString()

  return {
    id: typeof item.id === 'string' && item.id.length > 0 ? item.id : randomUUID(),
    label: typeof item.label === 'string' && item.label.trim().length > 0 ? item.label.trim() : `提醒 ${index + 1}`,
    targetIso: typeof item.targetIso === 'string' && item.targetIso.length > 0 ? item.targetIso : defaultTarget,
    enabled: item.enabled ?? true,
    repeat: normalizeRepeatRule(item.repeat),
    action: normalizeAction(item.action),
  }
}

function normalizeCountdown(item: Partial<CountdownItem>, index: number): CountdownItem {
  const durationMinutes = clampNumber(item.durationMinutes, 15, 1, 24 * 60)

  return {
    id: typeof item.id === 'string' && item.id.length > 0 ? item.id : randomUUID(),
    label: typeof item.label === 'string' && item.label.trim().length > 0 ? item.label.trim() : `倒數 ${index + 1}`,
    durationMinutes,
    endsAtIso: typeof item.endsAtIso === 'string' && item.endsAtIso.length > 0
      ? item.endsAtIso
      : new Date(Date.now() + durationMinutes * 60 * 1000).toISOString(),
    enabled: item.enabled ?? true,
    autoRestart: Boolean(item.autoRestart),
    action: normalizeAction(item.action),
  }
}

export function sanitizeSettings(candidate: Partial<AppSettings> = {}): AppSettings {
  const defaults = cloneDefaultSettings()
  const accountSyncCandidate = candidate.accountSync as (Partial<AppSettings['accountSync']> & { gistId?: string | null }) | undefined

  return {
    themeMode: normalizeThemeMode(candidate.themeMode, defaults.themeMode),
    backgroundColor: normalizeColor(candidate.backgroundColor, defaults.backgroundColor),
    accentColor: normalizeColor(candidate.accentColor, defaults.accentColor),
    fontScale: clampNumber(candidate.fontScale, defaults.fontScale, MIN_FONT_SCALE, MAX_FONT_SCALE),
    alwaysOnTop: Boolean(candidate.alwaysOnTop),
    showMilliseconds: candidate.showMilliseconds ?? defaults.showMilliseconds,
    windowBounds: normalizeWindowBounds(candidate.windowBounds),
    alarms: Array.isArray(candidate.alarms)
      ? candidate.alarms.map((item, index) => normalizeAlarm(item, index)).slice(0, 24)
      : defaults.alarms,
    countdowns: Array.isArray(candidate.countdowns)
      ? candidate.countdowns.map((item, index) => normalizeCountdown(item, index)).slice(0, 24)
      : defaults.countdowns,
    timeSync: {
      enabled: Boolean(candidate.timeSync?.enabled),
      intervalMinutes: clampNumber(candidate.timeSync?.intervalMinutes, defaults.timeSync.intervalMinutes, 15, 1440),
      lastSuccessfulSyncIso:
        typeof candidate.timeSync?.lastSuccessfulSyncIso === 'string' ? candidate.timeSync.lastSuccessfulSyncIso : defaults.timeSync.lastSuccessfulSyncIso,
      lastError: typeof candidate.timeSync?.lastError === 'string' ? candidate.timeSync.lastError : defaults.timeSync.lastError,
      offsetMs: clampNumber(candidate.timeSync?.offsetMs, defaults.timeSync.offsetMs, -MAX_TIME_OFFSET_MS, MAX_TIME_OFFSET_MS),
      source: typeof candidate.timeSync?.source === 'string' ? candidate.timeSync.source : defaults.timeSync.source,
      resyncOnResume: candidate.timeSync?.resyncOnResume ?? defaults.timeSync.resyncOnResume,
    },
    accountSync: normalizeAccountSync(accountSyncCandidate, defaults.accountSync),
  }
}

export function mergeSettings(currentSettings: AppSettings, patch: Partial<AppSettings>): AppSettings {
  return sanitizeSettings({
    ...currentSettings,
    ...patch,
    windowBounds: {
      ...currentSettings.windowBounds,
      ...patch.windowBounds,
    },
    timeSync: {
      ...currentSettings.timeSync,
      ...patch.timeSync,
    },
    accountSync: {
      ...currentSettings.accountSync,
      ...patch.accountSync,
    },
  })
}

export function saveSettings(settings: AppSettings): AppSettings {
  const normalizedSettings = sanitizeSettings(settings)
  const filePath = getSettingsFilePath()

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, JSON.stringify(normalizedSettings, null, 2), 'utf8')

  return normalizedSettings
}

export function loadSettings(): AppSettings {
  const filePath = getSettingsFilePath()

  try {
    migrateLegacySettingsFile(filePath)

    if (!fs.existsSync(filePath)) {
      return saveSettings(cloneDefaultSettings())
    }

    const fileContents = fs.readFileSync(filePath, 'utf8')
    const parsedSettings = JSON.parse(fileContents) as Partial<AppSettings>

    return saveSettings(sanitizeSettings(parsedSettings))
  } catch {
    return saveSettings(cloneDefaultSettings())
  }
}

export function resetSettings(): AppSettings {
  return saveSettings(cloneDefaultSettings())
}