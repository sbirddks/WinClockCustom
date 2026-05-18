import type { DesktopBridge } from '../shared/app-types'

declare global {
  interface Window {
    winClock?: DesktopBridge
  }
}

export {}