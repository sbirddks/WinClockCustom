import { contextBridge, ipcRenderer } from 'electron'

import type { AppSettings, DesktopBridge, SettingsChangeListener } from '../shared/app-types.js'

const desktopBridge: DesktopBridge = {
  settings: {
    get: () => ipcRenderer.invoke('settings:get') as Promise<AppSettings>,
    update: (patch) => ipcRenderer.invoke('settings:update', patch) as Promise<AppSettings>,
    reset: () => ipcRenderer.invoke('settings:reset') as Promise<AppSettings>,
    subscribe: (listener: SettingsChangeListener) => {
      const handleSettingsChanged = (_event: Electron.IpcRendererEvent, settings: AppSettings) => {
        listener(settings)
      }

      ipcRenderer.on('settings:changed', handleSettingsChanged)

      return () => {
        ipcRenderer.removeListener('settings:changed', handleSettingsChanged)
      }
    },
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url) as Promise<void>,
  },
  timeSync: {
    syncNow: () => ipcRenderer.invoke('timeSync:syncNow') as Promise<AppSettings>,
  },
}

contextBridge.exposeInMainWorld('winClock', desktopBridge)