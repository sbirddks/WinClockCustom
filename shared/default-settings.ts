import type { AppSettings } from './app-types.js'

export const defaultSettings = {
  themeMode: 'matrix',
  backgroundColor: '#020b05',
  accentColor: '#58ff8a',
  fontScale: 1,
  alwaysOnTop: false,
  showMilliseconds: true,
  windowBounds: {
    width: 1180,
    height: 760,
  },
  alarms: [],
  countdowns: [],
  timeSync: {
    enabled: false,
    intervalMinutes: 60,
    lastSuccessfulSyncIso: null,
    lastError: '尚未啟用網路校時',
    offsetMs: 0,
    source: null,
  },
} satisfies AppSettings