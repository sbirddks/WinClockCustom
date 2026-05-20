import type { ThemeMode } from '../../shared/app-types'

export type IconProps = Readonly<{
  className?: string
}>

export function ClockFaceIcon({ className = 'ui-icon' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8.25" />
      <path d="M12 7.5V12l3 2.25" />
    </svg>
  )
}

export function CloudSyncIcon({ className = 'ui-icon' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7.5 17.5h8.75a3.25 3.25 0 1 0-.4-6.47 4.75 4.75 0 0 0-9.2-1.05A3.6 3.6 0 0 0 7.5 17.5Z" />
      <path d="m10 12.75 2-2 2 2" />
      <path d="M12 10.75v5" />
    </svg>
  )
}

export function DisplayIcon({ className = 'ui-icon' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="11" rx="2" />
      <path d="M9 19.5h6" />
      <path d="M12 15.5v4" />
    </svg>
  )
}

export function BellIcon({ className = 'ui-icon' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 10a5 5 0 0 1 10 0v3.25l1.5 2.25H5.5L7 13.25z" />
      <path d="M10.25 18a1.75 1.75 0 0 0 3.5 0" />
    </svg>
  )
}

export function CountdownIcon({ className = 'ui-icon' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="13" r="6.5" />
      <path d="M12 13V9.5" />
      <path d="M12 13l2.5 1.5" />
      <path d="M9 3.5h6" />
      <path d="M15.5 5.5 17 4" />
    </svg>
  )
}

export function SyncIcon({ className = 'ui-icon' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.5 8.5A6 6 0 0 0 7 7" />
      <path d="M17.5 8.5V5" />
      <path d="M17.5 8.5h-3.5" />
      <path d="M6.5 15.5A6 6 0 0 0 17 17" />
      <path d="M6.5 15.5V19" />
      <path d="M6.5 15.5H10" />
    </svg>
  )
}

export function PinIcon({ className = 'ui-icon' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14.5 4.5 19 9l-2.25 1.75v3.25l-2 1.5-1.75-1.75-4.75 4.75-.5-.5 4.75-4.75L10.75 11l1.5-2H15z" />
    </svg>
  )
}

export function ChevronLeftIcon({ className = 'ui-icon' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="m14.5 6.5-5 5.5 5 5.5" />
    </svg>
  )
}

export function ChevronRightIcon({ className = 'ui-icon' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="m9.5 6.5 5 5.5-5 5.5" />
    </svg>
  )
}

export function ThemeSkinArtwork({ themeMode }: Readonly<{ themeMode: ThemeMode }>) {
  if (themeMode === 'aurora') {
    return (
      <svg className="theme-skin-art" viewBox="0 0 640 320" aria-hidden="true">
        <path d="M0 245c88-41 124-47 190-38 56 7 116 43 178 40 59-3 101-44 144-66 33-17 73-25 128-15v154H0Z" />
        <path d="M0 211c76-20 143-4 204 18 52 18 100 31 155 19 63-13 99-58 161-74 42-10 76-8 120 10v136H0Z" />
      </svg>
    )
  }

  if (themeMode === 'vacuumTube') {
    return (
      <svg className="theme-skin-art" viewBox="0 0 640 320" aria-hidden="true">
        <rect x="70" y="64" width="92" height="182" rx="46" />
        <rect x="196" y="38" width="92" height="208" rx="46" />
        <rect x="322" y="50" width="92" height="196" rx="46" />
        <rect x="448" y="74" width="92" height="172" rx="46" />
      </svg>
    )
  }

  return (
    <svg className="theme-skin-art" viewBox="0 0 640 320" aria-hidden="true">
      <path d="M40 36h560v248H40z" />
      <path d="M40 98h560" />
      <path d="M40 160h560" />
      <path d="M40 222h560" />
      <path d="M144 36v248" />
      <path d="M248 36v248" />
      <path d="M352 36v248" />
      <path d="M456 36v248" />
    </svg>
  )
}
