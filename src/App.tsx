import type { CSSProperties, ReactElement } from 'react'
import { useEffect, useMemo, useState } from 'react'

import type { AppSettings } from '../shared/app-types'
import { defaultSettings } from '../shared/default-settings'
import type { ScheduledPreviewItem, SettingsSectionId } from './app/app-ui'
import {
  formatClock,
  formatListDate,
  formatOffset,
  formatRemainingTime,
  getCorrectedNow,
  getSyncMenuMeta,
  parseScheduledTimeMs,
} from './app/app-ui'
import type { IconProps } from './app/icons'
import {
  BellIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloudSyncIcon,
  CountdownIcon,
  DisplayIcon,
  PinIcon,
  SyncIcon,
  ThemeSkinArtwork,
} from './app/icons'
import {
  AlarmSettingsPanel,
  CountdownSettingsPanel,
  DisplaySettingsPanel,
  SyncSettingsPanel,
  TimeSyncSettingsPanel,
} from './app/settings-panels'
import { useAppController } from './app/use-app-controller.ts'
import { useScheduleManager } from './app/use-schedule-manager.ts'
import './App.css'

type SettingsMenuItem = {
  id: SettingsSectionId
  label: string
  meta: string
  Icon: (props: IconProps) => ReactElement
}

function getDisplayMenuMeta(alwaysOnTop: boolean): string {
  return alwaysOnTop ? '置頂顯示中' : '一般視窗'
}

function getTimeSyncMenuMeta(settings: AppSettings, isTimeSyncing: boolean): string {
  if (isTimeSyncing) {
    return '校時中'
  }

  if (settings.timeSync.enabled) {
    return `每 ${settings.timeSync.intervalMinutes} 分鐘`
  }

  return '手動校時'
}

function App() {
  const {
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
  } = useAppController()
  const [now, setNow] = useState(() => getCorrectedNow(defaultSettings.timeSync.offsetMs))
  const [isSettingsPopupOpen, setIsSettingsPopupOpen] = useState(false)
  const [activeSettingsSection, setActiveSettingsSection] = useState<SettingsSectionId>('display')

  useEffect(() => {
    let animationFrameId = 0

    const updateClock = () => {
      setNow(getCorrectedNow(settings.timeSync.offsetMs))
      animationFrameId = globalThis.requestAnimationFrame(updateClock)
    }

    animationFrameId = globalThis.requestAnimationFrame(updateClock)

    return () => {
      globalThis.cancelAnimationFrame(animationFrameId)
    }
  }, [settings.timeSync.offsetMs])

  const { alarmPanelProps, countdownPanelProps } = useScheduleManager({
    settings,
    persistSettings,
    pickSoundFile,
    setErrorMessage,
  })

  function handleSettingsMenuSelect(sectionId: SettingsSectionId) {
    const isSameSection = activeSettingsSection === sectionId

    setActiveSettingsSection(sectionId)
    setIsSettingsPopupOpen(isSameSection ? !isSettingsPopupOpen : true)
  }

  const { dateLine, timeLine } = useMemo(
    () => formatClock(now, settings.showMilliseconds),
    [now, settings.showMilliseconds],
  )

  const themeStyle = {
    '--accent-color': settings.accentColor,
    '--background-color': settings.backgroundColor,
    '--font-scale': settings.fontScale.toString(),
  } as CSSProperties

  const correctedNowMs = now.getTime()
  const syncStatusText = settings.timeSync.lastError ?? '最近一次校時成功'
  const syncOffsetText = formatOffset(settings.timeSync.offsetMs)
  const syncSourceText = settings.timeSync.source ?? '等待首次校時'

  const nextUpcomingItem = useMemo(() => {
    const candidates: ScheduledPreviewItem[] = []

    for (const alarm of settings.alarms) {
      const scheduledTimeMs = parseScheduledTimeMs(alarm.targetIso)

      if (alarm.enabled && scheduledTimeMs !== null) {
        candidates.push({
          id: alarm.id,
          kindLabel: '提醒',
          label: alarm.label,
          openUrl: alarm.action.openUrl,
          scheduledIso: alarm.targetIso,
          scheduledTimeMs,
        })
      }
    }

    for (const countdown of settings.countdowns) {
      const scheduledTimeMs = parseScheduledTimeMs(countdown.endsAtIso)

      if (countdown.enabled && scheduledTimeMs !== null) {
        candidates.push({
          id: countdown.id,
          kindLabel: '倒數',
          label: countdown.label,
          openUrl: countdown.action.openUrl,
          scheduledIso: countdown.endsAtIso,
          scheduledTimeMs,
        })
      }
    }

    candidates.sort((left, right) => left.scheduledTimeMs - right.scheduledTimeMs)

    return candidates[0] ?? null
  }, [settings.alarms, settings.countdowns])

  const nextUpcomingRemainingText = nextUpcomingItem
    ? formatRemainingTime(nextUpcomingItem.scheduledTimeMs - correctedNowMs)
    : '待命中'

  const settingsMenuItems = [
    { id: 'display', label: '顯示', meta: getDisplayMenuMeta(settings.alwaysOnTop), Icon: DisplayIcon },
    { id: 'alarms', label: '提醒', meta: `${settings.alarms.length} 組項目`, Icon: BellIcon },
    { id: 'countdowns', label: '倒數', meta: `${settings.countdowns.length} 組項目`, Icon: CountdownIcon },
    { id: 'timeSync', label: '校時', meta: getTimeSyncMenuMeta(settings, isTimeSyncing), Icon: SyncIcon },
    {
      id: 'sync',
      label: '同步',
      meta: getSyncMenuMeta(settings.accountSync.enabled, settings.accountSync.provider, syncBusyDirection),
      Icon: CloudSyncIcon,
    },
  ] satisfies SettingsMenuItem[]

  const panelTitles = {
    display: '顯示設定',
    alarms: '提醒管理',
    countdowns: '倒數管理',
    timeSync: '網路校時',
    sync: '設定與同步',
  } satisfies Record<SettingsSectionId, string>

  const activeSettingsMenuItem = settingsMenuItems.find(({ id }) => id === activeSettingsSection) ?? settingsMenuItems[0]

  const activeSettingsPanel = {
    display: <DisplaySettingsPanel settings={settings} onUpdate={persistSettings} onApplyTheme={handleApplyTheme} />,
    alarms: (
      <AlarmSettingsPanel
        settings={settings}
        onOpenUrl={handleOpenUrl}
        {...alarmPanelProps}
      />
    ),
    countdowns: (
      <CountdownSettingsPanel
        settings={settings}
        onOpenUrl={handleOpenUrl}
        {...countdownPanelProps}
      />
    ),
    timeSync: (
      <TimeSyncSettingsPanel
        settings={settings}
        isTimeSyncing={isTimeSyncing}
        syncStatusText={syncStatusText}
        syncOffsetText={syncOffsetText}
        syncSourceText={syncSourceText}
        onManualSync={handleManualTimeSync}
        onUpdate={persistSettings}
      />
    ),
    sync: (
      <SyncSettingsPanel
        settings={settings}
        runtimeInfo={runtimeInfo}
        exportMessage={exportMessage}
        syncBusyDirection={syncBusyDirection}
        onImportSettings={handleImportSettings}
        onExportSettings={handleExportSettings}
        onRunAccountSync={handleRunAccountSync}
        onUpdate={persistSettings}
      />
    ),
  } satisfies Record<SettingsSectionId, ReactElement>

  return (
    <main className={`app-shell theme-${settings.themeMode}`} style={themeStyle}>
      <aside className="sidebar sidebar-rail">
        <div className="sidebar-header">
          <button
            type="button"
            className="sidebar-toggle"
            aria-label={isSettingsPopupOpen ? '收合設定 popup' : '展開設定 popup'}
            onClick={() => {
              setIsSettingsPopupOpen((previousState) => !previousState)
            }}
          >
            {isSettingsPopupOpen ? <ChevronLeftIcon /> : <ChevronRightIcon />}
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="設定與功能選單">
          {settingsMenuItems.map(({ id, label, meta, Icon }) => (
            <button
              key={id}
              type="button"
              className={`sidebar-nav-button${activeSettingsSection === id ? ' is-active' : ''}`}
              aria-pressed={activeSettingsSection === id}
              aria-label={`${label}，${meta}`}
              title={`${label}｜${meta}`}
              onClick={() => {
                handleSettingsMenuSelect(id)
              }}
            >
              <span className="sidebar-nav-icon">
                <Icon />
              </span>
              <span className="sidebar-nav-copy">
                <span className="sidebar-nav-label">{label}</span>
                <span className="sidebar-nav-meta">{meta}</span>
              </span>
            </button>
          ))}
        </nav>

      </aside>

      {isSettingsPopupOpen ? (
        <section className="settings-popup" aria-label={`${panelTitles[activeSettingsSection]} popup`}>
          <div className="settings-popup-header">
            <div>
              <p className="section-label">設定與功能</p>
              <h2>{panelTitles[activeSettingsSection]}</h2>
              <p className="helper-text">{activeSettingsMenuItem.meta}</p>
            </div>
            <div className="settings-popup-actions">
              <button type="button" className="secondary-button compact-button" onClick={handleReset}>
                重置預設
              </button>
              <button
                type="button"
                className="icon-action"
                aria-label="關閉設定 popup"
                title="關閉設定 popup"
                onClick={() => {
                  setIsSettingsPopupOpen(false)
                }}
              >
                <ChevronLeftIcon />
              </button>
            </div>
          </div>

          <div className="settings-popup-body">
            {loading ? <p className="helper-text">讀取設定中…</p> : null}
            {errorMessage ? <p className="error-banner">{errorMessage}</p> : null}

            {activeSettingsPanel[activeSettingsSection]}
          </div>
        </section>
      ) : null}

      <section className="main-stage">
        <section className="clock-focus-card">
          <ThemeSkinArtwork themeMode={settings.themeMode} />
          <p className="eyebrow">WinClockCustom</p>
          <p className="date-line">{dateLine}</p>
          <h1 className="time-line">{timeLine}</h1>
        </section>

        <div className="main-toolbar">
          <div className="summary-row">
            <span className="summary-pill">
              <BellIcon />
              <strong>{settings.alarms.length}</strong>
              <span>組提醒</span>
            </span>
            <span className="summary-pill">
              <CountdownIcon />
              <strong>{settings.countdowns.length}</strong>
              <span>組倒數</span>
            </span>
          </div>

          <div className="quick-action-row">
            <button
              type="button"
              className={`icon-action${isTimeSyncing ? ' is-busy' : ''}`}
              aria-label="快速網路校正同步"
              title="快速網路校正同步"
              disabled={isTimeSyncing}
              onClick={() => {
                void handleManualTimeSync()
              }}
            >
              <SyncIcon />
            </button>
            <button
              type="button"
              className={`icon-action${settings.alwaysOnTop ? ' is-active' : ''}`}
              aria-label="Always On Top 釘選"
              title="Always On Top 釘選"
              onClick={() => {
                void handleQuickAlwaysOnTopToggle()
              }}
            >
              <PinIcon />
            </button>
          </div>
        </div>

        <section className="upcoming-card">
          <div className="upcoming-header">
            <div>
              <p className="section-label">下一個即將到提醒</p>
              <h2>{nextUpcomingItem ? nextUpcomingItem.label : '目前沒有待觸發項目'}</h2>
            </div>
            <span className="helper-badge">{nextUpcomingItem ? nextUpcomingItem.kindLabel : '待命中'}</span>
          </div>

          {nextUpcomingItem ? (
            <div className="upcoming-grid">
              <article>
                <span>預定時間</span>
                <strong>{formatListDate(nextUpcomingItem.scheduledIso)}</strong>
              </article>
              <article>
                <span>剩餘時間</span>
                <strong>{nextUpcomingRemainingText}</strong>
              </article>
            </div>
          ) : (
            <p className="helper-text">目前沒有啟用中的提醒或倒數。新增項目後，這裡會自動顯示最接近的下一筆事件。</p>
          )}
        </section>
      </section>
    </main>
  )
}

export default App
