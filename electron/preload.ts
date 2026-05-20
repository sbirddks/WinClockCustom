import { contextBridge, ipcRenderer } from 'electron'

import type { AppSettings, DesktopBridge, RuntimeInfo, SettingsChangeListener } from '../shared/app-types.js'

const SETTINGS_CHANGED_CHANNEL = 'settings:changed'
const MEDIA_PLAY_SOUND_CHANNEL = 'media:playSound'

const desktopBridge: DesktopBridge = {
  settings: {
    get: () => ipcRenderer.invoke('settings:get') as Promise<AppSettings>,
    update: (patch) => ipcRenderer.invoke('settings:update', patch) as Promise<AppSettings>,
    reset: () => ipcRenderer.invoke('settings:reset') as Promise<AppSettings>,
    importFromFile: () => ipcRenderer.invoke('settings:importFromFile') as Promise<AppSettings>,
    exportToFile: () => ipcRenderer.invoke('settings:exportToFile') as Promise<string | null>,
    subscribe: (listener: SettingsChangeListener) => {
      const handleSettingsChanged = (_event: Electron.IpcRendererEvent, settings: AppSettings) => {
        listener(settings)
      }

      ipcRenderer.on(SETTINGS_CHANGED_CHANNEL, handleSettingsChanged)

      return () => {
        ipcRenderer.removeListener(SETTINGS_CHANGED_CHANNEL, handleSettingsChanged)
      }
    },
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url) as Promise<void>,
  },
  timeSync: {
    syncNow: () => ipcRenderer.invoke('timeSync:syncNow') as Promise<AppSettings>,
  },
  media: {
    chooseSoundFile: () => ipcRenderer.invoke('media:chooseSoundFile') as Promise<string | null>,
    onPlaySound: (listener) => {
      const handlePlaySound = (_event: Electron.IpcRendererEvent, audioFileUrl: string) => {
        listener(audioFileUrl)
      }

      ipcRenderer.on(MEDIA_PLAY_SOUND_CHANNEL, handlePlaySound)

      return () => {
        ipcRenderer.removeListener(MEDIA_PLAY_SOUND_CHANNEL, handlePlaySound)
      }
    },
  },
  accountSync: {
    push: () => ipcRenderer.invoke('accountSync:push') as Promise<AppSettings>,
    pull: () => ipcRenderer.invoke('accountSync:pull') as Promise<AppSettings>,
  },
  system: {
    getRuntimeInfo: () => ipcRenderer.invoke('system:getRuntimeInfo') as Promise<RuntimeInfo>,
  },
}

contextBridge.exposeInMainWorld('winClock', desktopBridge)