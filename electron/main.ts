import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Notification, app, BrowserWindow, dialog, ipcMain, powerMonitor, screen, shell } from 'electron'

import type { AccountSyncDirection, AlarmItem, AppSettings, CountdownItem, NotificationAction, RuntimePlatform } from '../shared/app-types.js'
import { defaultSettings } from '../shared/default-settings.js'
import { pullSettingsFromProvider, pushSettingsToProvider } from './account-sync-service.js'
import { evaluateScheduledItems } from './schedule-utils.js'
import { loadSettings, mergeSettings, resetSettings, saveSettings } from './settings-store.js'
import { syncClockWithNetwork } from './time-sync-service.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const preloadPath = path.join(__dirname, 'preload.js')
const rendererDistPath = path.join(__dirname, '..', '..', 'dist')
const SETTINGS_CHANGED_CHANNEL = 'settings:changed'
const MEDIA_PLAY_SOUND_CHANNEL = 'media:playSound'
const REMINDER_POLL_INTERVAL_MS = 500
const AUTO_ACCOUNT_SYNC_DELAY_MS = 1_500

let mainWindow: BrowserWindow | null = null
let currentSettings: AppSettings = structuredClone(defaultSettings)
let timeSyncTimer: NodeJS.Timeout | null = null
let timeSyncInFlight: Promise<AppSettings> | null = null
let reminderTimer: NodeJS.Timeout | null = null
let reminderCheckInFlight = false
let accountSyncInFlight: Promise<AppSettings> | null = null
let autoAccountSyncTimer: NodeJS.Timeout | null = null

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

function applyWindowBounds(window: BrowserWindow, settings: AppSettings): void {
  window.setSize(settings.windowBounds.width, settings.windowBounds.height)

  if (isWindowBoundsVisible(settings.windowBounds)) {
    window.setPosition(settings.windowBounds.x, settings.windowBounds.y)
    return
  }

  window.center()
}

function isWindowBoundsVisible(bounds: AppSettings['windowBounds']): bounds is AppSettings['windowBounds'] & { x: number; y: number } {
  if (typeof bounds.x !== 'number' || typeof bounds.y !== 'number') {
    return false
  }

  const left = bounds.x
  const top = bounds.y
  const right = left + bounds.width
  const bottom = top + bounds.height

  return screen.getAllDisplays().some((display) => {
    const workArea = display.workArea

    return right > workArea.x && left < workArea.x + workArea.width && bottom > workArea.y && top < workArea.y + workArea.height
  })
}

function createStartupErrorPage(source: string, details: string): string {
  return `<!doctype html>
<html lang="zh-Hant">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>WinClockCustom 啟動失敗</title>
    <style>
      :root {
        color-scheme: dark;
      }

      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        font-family: "Segoe UI", sans-serif;
        background: linear-gradient(135deg, #031009, #071a10);
        color: #ecfff1;
      }

      main {
        width: min(720px, calc(100vw - 32px));
        padding: 24px;
        border: 1px solid rgba(88, 255, 138, 0.24);
        background: rgba(4, 13, 9, 0.92);
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
      }

      h1 {
        margin: 0 0 12px;
        font-size: 28px;
      }

      p {
        margin: 0 0 12px;
        line-height: 1.6;
      }

      pre {
        margin: 0;
        padding: 14px;
        overflow: auto;
        white-space: pre-wrap;
        word-break: break-word;
        background: rgba(255, 255, 255, 0.05);
        color: #9effbc;
      }
    </style>
  </head>
  <body>
    <main>
      <h1>WinClockCustom 啟動時無法載入主畫面</h1>
      <p>來源：${source}</p>
      <p>請保留此畫面內容以便後續除錯。</p>
      <pre>${details}</pre>
    </main>
  </body>
</html>`
}

async function revealWindow(window: BrowserWindow): Promise<void> {
  if (window.isDestroyed()) {
    return
  }

  if (window.isMinimized()) {
    window.restore()
  }

  if (!window.isVisible()) {
    window.show()
  }

  window.focus()
}

async function showStartupError(window: BrowserWindow, source: string, details: string): Promise<void> {
  if (window.isDestroyed()) {
    return
  }

  const errorPageUrl = `data:text/html;charset=UTF-8,${encodeURIComponent(createStartupErrorPage(source, details))}`

  await window.loadURL(errorPageUrl)
  await revealWindow(window)
}

function getCorrectedNowMs(settings: AppSettings = currentSettings): number {
  return Date.now() + settings.timeSync.offsetMs
}

function hasEnabledScheduledItems(settings: AppSettings = currentSettings): boolean {
  return settings.alarms.some((alarm) => alarm.enabled) || settings.countdowns.some((countdown) => countdown.enabled)
}

function formatReminderMoment(iso: string): string {
  const scheduledTime = new Date(iso)

  if (Number.isNaN(scheduledTime.getTime())) {
    return '未設定時間'
  }

  return scheduledTime.toLocaleString('zh-TW', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function showReminderNotification(title: string, body: string): void {
  if (!Notification.isSupported()) {
    return
  }

  new Notification({ title, body }).show()
}

function createPortableSettingsSnapshot(settings: AppSettings): AppSettings {
  return {
    ...structuredClone(settings),
    accountSync: {
      ...settings.accountSync,
      authToken: '',
      lastError: null,
    },
  }
}

function broadcastSoundPlayback(soundPath: string): boolean {
  if (!fs.existsSync(soundPath)) {
    return false
  }

  const audioFileUrl = pathToFileURL(soundPath).toString()
  let didBroadcast = false

  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(MEDIA_PLAY_SOUND_CHANNEL, audioFileUrl)
      didBroadcast = true
    }
  }

  return didBroadcast
}

function playNotificationSound(action: NotificationAction): void {
  if (!action.playSound) {
    return
  }

  if (action.soundPath && broadcastSoundPlayback(action.soundPath)) {
    return
  }

  shell.beep()
}

function queueAutoAccountSync(): void {
  if (autoAccountSyncTimer) {
    clearTimeout(autoAccountSyncTimer)
    autoAccountSyncTimer = null
  }

  if (!currentSettings.accountSync.enabled || !currentSettings.accountSync.autoSync || currentSettings.accountSync.authToken.trim().length === 0) {
    return
  }

  autoAccountSyncTimer = setTimeout(() => {
    autoAccountSyncTimer = null
    void runAccountSync('push').catch(() => undefined)
  }, AUTO_ACCOUNT_SYNC_DELAY_MS)
}

function finalizeAccountSyncState(direction: AccountSyncDirection, remoteFileId: string): AppSettings {
  return mergeSettings(currentSettings, {
    accountSync: {
      ...currentSettings.accountSync,
      remoteFileId,
      lastSyncedIso: new Date().toISOString(),
      lastError: null,
      lastSyncDirection: direction,
    },
  })
}

async function runAccountSync(direction: AccountSyncDirection): Promise<AppSettings> {
  if (accountSyncInFlight !== null) {
    return accountSyncInFlight
  }

  accountSyncInFlight = (async () => {
    try {
      if (direction === 'push') {
        const syncResult = await pushSettingsToProvider(currentSettings)

        return persistCurrentSettings(finalizeAccountSyncState(direction, syncResult.remoteFileId))
      }

      const syncResult = await pullSettingsFromProvider(currentSettings)
      const mergedRemoteSettings = mergeSettings(currentSettings, syncResult.settings)

      return persistCurrentSettings(
        mergeSettings(mergedRemoteSettings, {
          accountSync: {
            ...mergedRemoteSettings.accountSync,
            provider: currentSettings.accountSync.provider,
            authToken: currentSettings.accountSync.authToken,
            remoteFileId: syncResult.remoteFileId,
            lastSyncedIso: new Date().toISOString(),
            lastError: null,
            lastSyncDirection: direction,
          },
        }),
      )
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '帳號同步失敗。'

      persistCurrentSettings(
        mergeSettings(currentSettings, {
          accountSync: {
            ...currentSettings.accountSync,
            lastError: errorMessage,
          },
        }),
      )

      throw error instanceof Error ? error : new Error(errorMessage)
    } finally {
      accountSyncInFlight = null
    }
  })()

  return accountSyncInFlight
}

async function triggerScheduledItem(kind: 'alarm' | 'countdown', item: AlarmItem | CountdownItem): Promise<void> {
  const scheduledIso = 'targetIso' in item ? item.targetIso : item.endsAtIso
  const title = kind === 'alarm' ? 'WinClockCustom 提醒' : 'WinClockCustom 倒數結束'
  const body = `${item.label}\n排定時間：${formatReminderMoment(scheduledIso)}`

  showReminderNotification(title, body)

  playNotificationSound(item.action)

  if (item.action.openUrl) {
    try {
      await shell.openExternal(item.action.openUrl)
    } catch {
      // Ignore invalid URLs here; the renderer already validates on input.
    }
  }
}

async function checkDueScheduledItems(): Promise<void> {
  if (reminderCheckInFlight) {
    return
  }

  reminderCheckInFlight = true

  try {
    const settingsSnapshot = currentSettings
    const correctedNowMs = getCorrectedNowMs(settingsSnapshot)
    const evaluation = evaluateScheduledItems(settingsSnapshot, correctedNowMs)
    const { dueAlarms, dueCountdowns } = evaluation

    if (dueAlarms.length === 0 && dueCountdowns.length === 0) {
      return
    }

    currentSettings = persistCurrentSettings(
      mergeSettings(settingsSnapshot, {
        alarms: evaluation.alarms,
        countdowns: evaluation.countdowns,
      }),
    )
    refreshReminderScheduler()

    for (const alarm of dueAlarms) {
      await triggerScheduledItem('alarm', alarm)
    }

    for (const countdown of dueCountdowns) {
      await triggerScheduledItem('countdown', countdown)
    }
  } finally {
    reminderCheckInFlight = false
  }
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

function refreshReminderScheduler(): void {
  if (reminderTimer) {
    clearInterval(reminderTimer)
    reminderTimer = null
  }

  if (!hasEnabledScheduledItems()) {
    return
  }

  reminderTimer = setInterval(() => {
    void checkDueScheduledItems()
  }, REMINDER_POLL_INTERVAL_MS)

  void checkDueScheduledItems()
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

async function importSettingsFromFile(): Promise<AppSettings> {
  const result = await dialog.showOpenDialog({
    defaultPath: path.join(app.getPath('home'), '.winclockcustom'),
    properties: ['openFile'],
    filters: [{ name: 'JSON', extensions: ['json'] }],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return currentSettings
  }

  const importedContents = fs.readFileSync(result.filePaths[0], 'utf8')
  const importedSettings = JSON.parse(importedContents) as Partial<AppSettings>

  currentSettings = persistCurrentSettings(mergeSettings(currentSettings, importedSettings))

  if (mainWindow) {
    applyWindowSettings(mainWindow, currentSettings)
    applyWindowBounds(mainWindow, currentSettings)
  }

  refreshTimeSyncScheduler({ syncImmediately: currentSettings.timeSync.enabled })
  refreshReminderScheduler()
  queueAutoAccountSync()

  return currentSettings
}

async function exportSettingsToFile(): Promise<string | null> {
  const result = await dialog.showSaveDialog({
    defaultPath: path.join(app.getPath('home'), '.winclockcustom', currentSettings.accountSync.filename),
    filters: [{ name: 'JSON', extensions: ['json'] }],
  })

  if (result.canceled || !result.filePath) {
    return null
  }

  fs.mkdirSync(path.dirname(result.filePath), { recursive: true })
  fs.writeFileSync(result.filePath, JSON.stringify(createPortableSettingsSnapshot(currentSettings), null, 2), 'utf8')

  return result.filePath
}

async function chooseSoundFile(): Promise<string | null> {
  const result = await dialog.showOpenDialog({
    defaultPath: path.join(app.getPath('home'), '.winclockcustom'),
    properties: ['openFile'],
    filters: [
      {
        name: 'Audio',
        extensions: ['aac', 'flac', 'm4a', 'mp3', 'ogg', 'wav'],
      },
    ],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  return result.filePaths[0] ?? null
}

function getRuntimePlatform(): RuntimePlatform {
  switch (process.platform) {
    case 'darwin':
    case 'linux':
    case 'win32':
      return process.platform
    default:
      return 'unknown'
  }
}

async function createMainWindow(): Promise<void> {
  const { width, height, x, y } = currentSettings.windowBounds
  let handledLoadFailure = false

  mainWindow = new BrowserWindow({
    width,
    height,
    ...(typeof x === 'number' && typeof y === 'number' ? { x, y } : {}),
    minWidth: 540,
    minHeight: 420,
    autoHideMenuBar: true,
    backgroundColor: currentSettings.backgroundColor,
    title: 'WinClockCustom',
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  applyWindowSettings(mainWindow, currentSettings)
  applyWindowBounds(mainWindow, currentSettings)
  queueWindowBoundsPersistence(mainWindow)

  mainWindow.once('ready-to-show', () => {
    if (mainWindow) {
      void revealWindow(mainWindow)
    }
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url)) {
      void shell.openExternal(url)
    }

    return { action: 'deny' }
  })

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedUrl, isMainFrame) => {
    if (!mainWindow || !isMainFrame || handledLoadFailure) {
      return
    }

    handledLoadFailure = true
    void showStartupError(mainWindow, validatedUrl || 'renderer', `${errorDescription} (${errorCode})`)
  })

  const devServerUrl = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL

  try {
    if (devServerUrl) {
      await mainWindow.loadURL(devServerUrl)
    } else {
      await mainWindow.loadFile(path.join(rendererDistPath, 'index.html'))
    }
  } catch (error) {
    if (mainWindow && !handledLoadFailure) {
      handledLoadFailure = true
      const errorMessage = error instanceof Error ? error.message : '未知錯誤'
      const sourceLabel = devServerUrl ?? path.join(rendererDistPath, 'index.html')

      await showStartupError(mainWindow, sourceLabel, errorMessage)
    }
  }

  await revealWindow(mainWindow)

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function registerIpcHandlers(): void {
  ipcMain.handle('settings:get', () => currentSettings)

  ipcMain.handle('settings:update', (_event, patch: Partial<AppSettings>) => {
    const hadTimeSyncPatch = patch.timeSync !== undefined
    const wasAutoSyncEnabled = currentSettings.timeSync.enabled
    const shouldRefreshReminderScheduler =
      patch.alarms !== undefined || patch.countdowns !== undefined || patch.timeSync !== undefined

    currentSettings = persistCurrentSettings(mergeSettings(currentSettings, patch))

    if (hadTimeSyncPatch) {
      refreshTimeSyncScheduler({
        syncImmediately: currentSettings.timeSync.enabled && (!wasAutoSyncEnabled || patch.timeSync?.intervalMinutes !== undefined),
      })
    }

    if (shouldRefreshReminderScheduler) {
      refreshReminderScheduler()
    }

    queueAutoAccountSync()

    return currentSettings
  })

  ipcMain.handle('settings:reset', () => {
    currentSettings = resetSettings()

    if (mainWindow) {
      applyWindowSettings(mainWindow, currentSettings)
      applyWindowBounds(mainWindow, currentSettings)
    }

    broadcastSettings()
    refreshTimeSyncScheduler()
    refreshReminderScheduler()
    queueAutoAccountSync()

    return currentSettings
  })

  ipcMain.handle('settings:importFromFile', async () => importSettingsFromFile())

  ipcMain.handle('settings:exportToFile', async () => exportSettingsToFile())

  ipcMain.handle('timeSync:syncNow', async () => runTimeSync())

  ipcMain.handle('media:chooseSoundFile', async () => chooseSoundFile())

  ipcMain.handle('accountSync:push', async () => runAccountSync('push'))

  ipcMain.handle('accountSync:pull', async () => runAccountSync('pull'))

  ipcMain.handle('system:getRuntimeInfo', async () => ({
    platform: getRuntimePlatform(),
    appVersion: app.getVersion(),
  }))

  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    if (isHttpUrl(url)) {
      await shell.openExternal(url)
    }
  })
}

function registerPowerMonitorHandlers(): void {
  powerMonitor.on('resume', () => {
    refreshReminderScheduler()

    if (currentSettings.timeSync.enabled && currentSettings.timeSync.resyncOnResume) {
      void runTimeSync().catch(() => undefined)
    }
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

async function bootstrapApp(): Promise<void> {
  currentSettings = loadSettings()
  registerIpcHandlers()
  await createMainWindow()
  registerPowerMonitorHandlers()
  refreshTimeSyncScheduler({ syncImmediately: currentSettings.timeSync.enabled })
  refreshReminderScheduler()
}

app.on('ready', () => {
  void bootstrapApp().catch((error) => {
    const errorMessage = error instanceof Error ? error.message : '未知錯誤'
    dialog.showErrorBox('WinClockCustom 啟動失敗', errorMessage)
  })
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createMainWindow()
  }
})