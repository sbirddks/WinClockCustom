import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, ipcMain, shell } from 'electron'

import type { AppSettings } from '../shared/app-types.js'
import { defaultSettings } from '../shared/default-settings.js'
import { loadSettings, mergeSettings, resetSettings, saveSettings } from './settings-store.js'
import { syncClockWithNetwork } from './time-sync-service.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const preloadPath = path.join(__dirname, 'preload.js')
const rendererDistPath = path.join(__dirname, '..', '..', 'dist')
const SETTINGS_CHANGED_CHANNEL = 'settings:changed'

let mainWindow: BrowserWindow | null = null
let currentSettings: AppSettings = structuredClone(defaultSettings)
let timeSyncTimer: NodeJS.Timeout | null = null
let timeSyncInFlight: Promise<AppSettings> | null = null

function isHttpUrl(url: string): boolean {
  try {
    const parsedUrl = new URL(url)
    return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:'
  } catch {
    return false
  }
}

function applyWindowSettings(window: BrowserWindow, settings: AppSettings): void {
  window.setAlwaysOnTop(settings.alwaysOnTop)
  window.setBackgroundColor(settings.backgroundColor)
}

function broadcastSettings(): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(SETTINGS_CHANGED_CHANNEL, currentSettings)
    }
  }
}

function persistCurrentSettings(nextSettings: AppSettings, options?: { applyWindow?: boolean; broadcast?: boolean }): AppSettings {
  currentSettings = saveSettings(nextSettings)

  if (options?.applyWindow !== false && mainWindow) {
    applyWindowSettings(mainWindow, currentSettings)
  }

  if (options?.broadcast !== false) {
    broadcastSettings()
  }

  return currentSettings
}

async function runTimeSync(): Promise<AppSettings> {
  if (timeSyncInFlight !== null) {
    return timeSyncInFlight
  }

  timeSyncInFlight = (async () => {
    try {
      const syncResult = await syncClockWithNetwork()

      return persistCurrentSettings(
        mergeSettings(currentSettings, {
          timeSync: {
            ...currentSettings.timeSync,
            lastSuccessfulSyncIso: syncResult.networkTimeIso,
            lastError: null,
            offsetMs: syncResult.offsetMs,
            source: syncResult.server,
          },
        }),
      )
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '網路校時失敗'

      persistCurrentSettings(
        mergeSettings(currentSettings, {
          timeSync: {
            ...currentSettings.timeSync,
            lastError: errorMessage,
          },
        }),
      )

      throw error instanceof Error ? error : new Error(errorMessage)
    } finally {
      timeSyncInFlight = null
    }
  })()

  return timeSyncInFlight
}

function refreshTimeSyncScheduler(options?: { syncImmediately?: boolean }): void {
  if (timeSyncTimer) {
    clearInterval(timeSyncTimer)
    timeSyncTimer = null
  }

  if (!currentSettings.timeSync.enabled) {
    return
  }

  if (options?.syncImmediately) {
    void runTimeSync().catch(() => undefined)
  }

  timeSyncTimer = setInterval(() => {
    void runTimeSync().catch(() => undefined)
  }, currentSettings.timeSync.intervalMinutes * 60_000)
}

function queueWindowBoundsPersistence(window: BrowserWindow): void {
  let windowBoundsTimer: NodeJS.Timeout | null = null

  const persistBounds = () => {
    const bounds = window.getBounds()

    currentSettings = persistCurrentSettings(
      mergeSettings(currentSettings, {
        windowBounds: {
          width: bounds.width,
          height: bounds.height,
          x: bounds.x,
          y: bounds.y,
        },
      }),
      { broadcast: false },
    )
  }

  const queuePersist = () => {
    if (windowBoundsTimer) {
      clearTimeout(windowBoundsTimer)
    }

    windowBoundsTimer = setTimeout(() => {
      persistBounds()
      windowBoundsTimer = null
    }, 160)
  }

  window.on('move', queuePersist)
  window.on('resize', queuePersist)
  window.on('close', persistBounds)
}

async function createMainWindow(): Promise<void> {
  const { width, height, x, y } = currentSettings.windowBounds

  mainWindow = new BrowserWindow({
    width,
    height,
    ...(typeof x === 'number' && typeof y === 'number' ? { x, y } : {}),
    minWidth: 540,
    minHeight: 420,
    autoHideMenuBar: true,
    backgroundColor: currentSettings.backgroundColor,
    title: 'WinClockCustom',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  applyWindowSettings(mainWindow, currentSettings)
  queueWindowBoundsPersistence(mainWindow)

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url)) {
      void shell.openExternal(url)
    }

    return { action: 'deny' }
  })

  const devServerUrl = process.env.VITE_DEV_SERVER_URL

  if (devServerUrl) {
    await mainWindow.loadURL(devServerUrl)
  } else {
    await mainWindow.loadFile(path.join(rendererDistPath, 'index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function registerIpcHandlers(): void {
  ipcMain.handle('settings:get', () => currentSettings)

  ipcMain.handle('settings:update', (_event, patch: Partial<AppSettings>) => {
    const hadTimeSyncPatch = patch.timeSync !== undefined
    const wasAutoSyncEnabled = currentSettings.timeSync.enabled

    currentSettings = persistCurrentSettings(mergeSettings(currentSettings, patch))

    if (hadTimeSyncPatch) {
      refreshTimeSyncScheduler({
        syncImmediately: currentSettings.timeSync.enabled && (!wasAutoSyncEnabled || patch.timeSync?.intervalMinutes !== undefined),
      })
    }

    return currentSettings
  })

  ipcMain.handle('settings:reset', () => {
    currentSettings = resetSettings()

    if (mainWindow) {
      applyWindowSettings(mainWindow, currentSettings)
      mainWindow.setSize(currentSettings.windowBounds.width, currentSettings.windowBounds.height)

      if (
        typeof currentSettings.windowBounds.x === 'number' &&
        typeof currentSettings.windowBounds.y === 'number'
      ) {
        mainWindow.setPosition(currentSettings.windowBounds.x, currentSettings.windowBounds.y)
      } else {
        mainWindow.center()
      }
    }

    broadcastSettings()
    refreshTimeSyncScheduler()

    return currentSettings
  })

  ipcMain.handle('timeSync:syncNow', async () => runTimeSync())

  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    if (isHttpUrl(url)) {
      await shell.openExternal(url)
    }
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

await app.whenReady()

currentSettings = loadSettings()
registerIpcHandlers()
await createMainWindow()
refreshTimeSyncScheduler({ syncImmediately: currentSettings.timeSync.enabled })

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createMainWindow()
  }
})