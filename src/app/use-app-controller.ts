import { useEffect, useState } from 'react'

import type { AppSettings, RuntimeInfo, ThemeMode } from '../../shared/app-types'
import { defaultSettings } from '../../shared/default-settings'
import { themePresets } from './app-ui'
import { desktopApi } from '../desktop-api'

export function useAppController() {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [exportMessage, setExportMessage] = useState<string | null>(null)
  const [isTimeSyncing, setIsTimeSyncing] = useState(false)
  const [syncBusyDirection, setSyncBusyDirection] = useState<'push' | 'pull' | null>(null)
  const [runtimeInfo, setRuntimeInfo] = useState<RuntimeInfo>({ platform: 'browser', appVersion: 'preview' })

  useEffect(() => {
    let cancelled = false
    const unsubscribe = desktopApi.settings.subscribe((nextSettings) => {
      if (!cancelled) {
        setSettings(nextSettings)
      }
    })

    desktopApi.settings
      .get()
      .then((loadedSettings) => {
        if (!cancelled) {
          setSettings(loadedSettings)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('設定讀取失敗，已改用暫存預設值。')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    desktopApi.system
      .getRuntimeInfo()
      .then((nextRuntimeInfo) => {
        if (!cancelled) {
          setRuntimeInfo(nextRuntimeInfo)
        }
      })
      .catch(() => undefined)

    const unsubscribeSound = desktopApi.media.onPlaySound((audioFileUrl) => {
      const audio = new Audio(audioFileUrl)
      audio.volume = 1
      void audio.play().catch(() => undefined)
    })

    return () => {
      cancelled = true
      unsubscribeSound()
    }
  }, [])

  async function persistSettings(patch: Partial<AppSettings>) {
    try {
      const nextSettings = await desktopApi.settings.update(patch)
      setSettings(nextSettings)
      setErrorMessage(null)
    } catch {
      setErrorMessage('設定寫入失敗，請稍後再試。')
    }
  }

  async function pickSoundFile(): Promise<string | null> {
    try {
      return await desktopApi.media.chooseSoundFile()
    } catch {
      setErrorMessage('音效檔選取失敗。')
      return null
    }
  }

  async function handleApplyTheme(themeMode: ThemeMode) {
    const themePreset = themePresets[themeMode]

    await persistSettings({
      themeMode,
      backgroundColor: themePreset.backgroundColor,
      accentColor: themePreset.accentColor,
    })
  }

  async function handleReset() {
    try {
      const nextSettings = await desktopApi.settings.reset()
      setSettings(nextSettings)
      setErrorMessage(null)
    } catch {
      setErrorMessage('設定重置失敗。')
    }
  }

  async function handleImportSettings() {
    try {
      const nextSettings = await desktopApi.settings.importFromFile()
      setSettings(nextSettings)
      setExportMessage('已匯入設定檔。')
      setErrorMessage(null)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '設定匯入失敗。')
    }
  }

  async function handleExportSettings() {
    try {
      const exportPath = await desktopApi.settings.exportToFile()
      setExportMessage(exportPath ? `已匯出到 ${exportPath}` : '已取消匯出。')
      setErrorMessage(null)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '設定匯出失敗。')
    }
  }

  async function handleRunAccountSync(direction: 'push' | 'pull') {
    setSyncBusyDirection(direction)

    try {
      const nextSettings = direction === 'push' ? await desktopApi.accountSync.push() : await desktopApi.accountSync.pull()
      setSettings(nextSettings)
      setErrorMessage(null)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '帳號同步失敗。')
    } finally {
      setSyncBusyDirection(null)
    }
  }

  async function handleOpenUrl(url: string) {
    if (!url) {
      return
    }

    try {
      await desktopApi.shell.openExternal(url)
    } catch {
      setErrorMessage('網址開啟失敗，請確認格式是否為 http 或 https。')
    }
  }

  async function handleManualTimeSync() {
    setIsTimeSyncing(true)

    try {
      const nextSettings = await desktopApi.timeSync.syncNow()
      setSettings(nextSettings)
      setErrorMessage(null)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '網路校時失敗，請稍後再試。')
    } finally {
      setIsTimeSyncing(false)
    }
  }

  async function handleQuickAlwaysOnTopToggle() {
    await persistSettings({ alwaysOnTop: !settings.alwaysOnTop })
  }

  return {
    settings,
    loading,
    errorMessage,
    exportMessage,
    isTimeSyncing,
    syncBusyDirection,
    runtimeInfo,
    persistSettings,
    pickSoundFile,
    handleApplyTheme,
    handleReset,
    handleImportSettings,
    handleExportSettings,
    handleRunAccountSync,
    handleOpenUrl,
    handleManualTimeSync,
    handleQuickAlwaysOnTopToggle,
    setErrorMessage,
  }
}