import type { CSSProperties } from 'react'
import { useEffect, useMemo, useState } from 'react'

import type { AlarmItem, AppSettings, CountdownItem } from '../shared/app-types'
import { defaultSettings } from '../shared/default-settings'
import { desktopApi } from './desktop-api'
import './App.css'

const localeDateOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  fractionalSecondDigits: 3,
} satisfies Intl.DateTimeFormatOptions

function pad(value: number): string {
  return value.toString().padStart(2, '0')
}

function formatClock(now: Date, showMilliseconds: boolean): { dateLine: string; timeLine: string } {
  const dateLine = `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())}`
  const baseTime = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  const timeLine = showMilliseconds ? `${baseTime}:${now.getMilliseconds().toString().padStart(3, '0')}` : baseTime

  return { dateLine, timeLine }
}

function formatListDate(iso: string): string {
  const value = new Date(iso)

  if (Number.isNaN(value.getTime())) {
    return '未設定'
  }

  return value.toLocaleString('zh-TW', localeDateOptions)
}

function getCorrectedNow(offsetMs: number): Date {
  return new Date(Date.now() + offsetMs)
}

function formatOffset(offsetMs: number): string {
  const sign = offsetMs >= 0 ? '+' : '-'
  return `${sign}${Math.abs(offsetMs).toLocaleString('zh-TW')} ms`
}

function toDateTimeLocalValue(date: Date): string {
  const year = date.getFullYear()
  const month = pad(date.getMonth() + 1)
  const day = pad(date.getDate())
  const hours = pad(date.getHours())
  const minutes = pad(date.getMinutes())

  return `${year}-${month}-${day}T${hours}:${minutes}`
}

function App() {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [now, setNow] = useState(() => getCorrectedNow(defaultSettings.timeSync.offsetMs))
  const [isTimeSyncing, setIsTimeSyncing] = useState(false)
  const [alarmLabel, setAlarmLabel] = useState('')
  const [alarmTarget, setAlarmTarget] = useState(() => toDateTimeLocalValue(new Date(Date.now() + 60 * 60 * 1000)))
  const [alarmUrl, setAlarmUrl] = useState('')
  const [countdownLabel, setCountdownLabel] = useState('')
  const [countdownMinutes, setCountdownMinutes] = useState('15')
  const [countdownUrl, setCountdownUrl] = useState('')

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

  async function persistSettings(patch: Partial<AppSettings>) {
    try {
      const nextSettings = await desktopApi.settings.update(patch)
      setSettings(nextSettings)
      setErrorMessage(null)
    } catch {
      setErrorMessage('設定寫入失敗，請稍後再試。')
    }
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

  async function removeAlarm(alarmId: string) {
    await persistSettings({
      alarms: settings.alarms.filter((alarm) => alarm.id !== alarmId),
    })
  }

  async function removeCountdown(countdownId: string) {
    await persistSettings({
      countdowns: settings.countdowns.filter((countdown) => countdown.id !== countdownId),
    })
  }

  async function toggleAlarm(alarmId: string, enabled: boolean) {
    await persistSettings({
      alarms: settings.alarms.map((alarm) => (alarm.id === alarmId ? { ...alarm, enabled } : alarm)),
    })
  }

  async function toggleCountdown(countdownId: string, enabled: boolean) {
    await persistSettings({
      countdowns: settings.countdowns.map((countdown) =>
        countdown.id === countdownId ? { ...countdown, enabled } : countdown,
      ),
    })
  }

  async function addAlarm() {
    if (!alarmLabel.trim() || !alarmTarget) {
      setErrorMessage('提醒需要標題與時間。')
      return
    }

    const nextAlarm: AlarmItem = {
      id: crypto.randomUUID(),
      label: alarmLabel.trim(),
      targetIso: new Date(alarmTarget).toISOString(),
      enabled: true,
      action: {
        playSound: true,
        openUrl: alarmUrl.trim(),
      },
    }

    await persistSettings({
      alarms: [...settings.alarms, nextAlarm],
    })

    setAlarmLabel('')
    setAlarmUrl('')
    setAlarmTarget(toDateTimeLocalValue(new Date(getCorrectedNow(settings.timeSync.offsetMs).getTime() + 60 * 60 * 1000)))
  }

  async function addCountdown() {
    const durationMinutes = Number(countdownMinutes)

    if (!countdownLabel.trim() || Number.isNaN(durationMinutes) || durationMinutes <= 0) {
      setErrorMessage('倒數需要標題與大於 0 的分鐘數。')
      return
    }

    const nextCountdown: CountdownItem = {
      id: crypto.randomUUID(),
      label: countdownLabel.trim(),
      durationMinutes,
      endsAtIso: new Date(getCorrectedNow(settings.timeSync.offsetMs).getTime() + durationMinutes * 60 * 1000).toISOString(),
      enabled: true,
      action: {
        playSound: true,
        openUrl: countdownUrl.trim(),
      },
    }

    await persistSettings({
      countdowns: [...settings.countdowns, nextCountdown],
    })

    setCountdownLabel('')
    setCountdownMinutes('15')
    setCountdownUrl('')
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

  const timeSyncLabel = settings.timeSync.enabled
    ? `Auto sync 每 ${settings.timeSync.intervalMinutes} 分鐘${settings.timeSync.source ? ` • ${settings.timeSync.source}` : ''}`
    : settings.timeSync.offsetMs !== 0
      ? '手動校時已套用'
      : 'Auto sync 關閉'

  const syncStatusText = settings.timeSync.lastError ?? '最近一次校時成功'
  const syncOffsetText = formatOffset(settings.timeSync.offsetMs)
  const syncSourceText = settings.timeSync.source ?? '等待首次校時'

  return (
    <main className="app-shell" style={themeStyle}>
      <section className="clock-stage">
        <div className="status-strip">
          <span className="status-pill">{settings.alwaysOnTop ? 'Always on Top' : '一般視窗'}</span>
          <span className="status-pill">{`${settings.alarms.length} 組提醒`}</span>
          <span className="status-pill">{`${settings.countdowns.length} 組倒數`}</span>
          <span className="status-pill">{timeSyncLabel}</span>
        </div>

        <section className="clock-card">
          <p className="eyebrow">WinClockCustom MVP</p>
          <p className="date-line">{dateLine}</p>
          <h1 className="time-line">{timeLine}</h1>
          <p className="footnote">格式固定為 YYYY/MM/DD HH:MM:SS:DDD。啟用網路校時後，畫面會套用 NTP 校正偏移，不直接修改 Windows 系統時間。</p>
        </section>

        <section className="progress-card">
          <div>
            <p className="section-label">目前已開始實作</p>
            <h2>Phase 1 介面與 Phase 2 網路校時</h2>
          </div>
          <p>
            畫面目前已接上 NTP 校時服務，可做手動校時，也能依設定週期自動重新校正；時鐘顯示會即時套用最新偏移值。
          </p>
          <div className="meta-grid">
            <article>
              <span>最後校時</span>
              <strong>{settings.timeSync.lastSuccessfulSyncIso ? formatListDate(settings.timeSync.lastSuccessfulSyncIso) : '尚未執行'}</strong>
            </article>
            <article>
              <span>校時狀態</span>
              <strong>{syncStatusText}</strong>
            </article>
            <article>
              <span>目前偏移</span>
              <strong>{syncOffsetText}</strong>
            </article>
            <article>
              <span>校時來源</span>
              <strong>{syncSourceText}</strong>
            </article>
          </div>
        </section>
      </section>

      <aside className="control-panel">
        <header className="panel-header">
          <div>
            <p className="section-label">設定面板</p>
            <h2>桌面與提醒設定</h2>
          </div>
          <button type="button" className="secondary-button" onClick={handleReset}>
            重置預設
          </button>
        </header>

        {loading ? <p className="helper-text">讀取設定中…</p> : null}
        {errorMessage ? <p className="error-banner">{errorMessage}</p> : null}

        <section className="panel-section">
          <h3>顯示</h3>
          <label className="field-row switch-row">
            <span>Always on Top</span>
            <input
              type="checkbox"
              checked={settings.alwaysOnTop}
              onChange={(event) => {
                void persistSettings({ alwaysOnTop: event.target.checked })
              }}
            />
          </label>
          <label className="field-row switch-row">
            <span>顯示毫秒</span>
            <input
              type="checkbox"
              checked={settings.showMilliseconds}
              onChange={(event) => {
                void persistSettings({ showMilliseconds: event.target.checked })
              }}
            />
          </label>
          <label className="field-stack">
            <span>字體比例 {settings.fontScale.toFixed(2)}x</span>
            <input
              type="range"
              min="0.7"
              max="1.8"
              step="0.05"
              value={settings.fontScale}
              onChange={(event) => {
                void persistSettings({ fontScale: Number(event.target.value) })
              }}
            />
          </label>
          <div className="color-row">
            <label className="field-stack compact-field">
              <span>背景</span>
              <input
                type="color"
                value={settings.backgroundColor}
                onChange={(event) => {
                  void persistSettings({ backgroundColor: event.target.value })
                }}
              />
            </label>
            <label className="field-stack compact-field">
              <span>數字</span>
              <input
                type="color"
                value={settings.accentColor}
                onChange={(event) => {
                  void persistSettings({ accentColor: event.target.value })
                }}
              />
            </label>
          </div>
        </section>

        <section className="panel-section">
          <div className="section-heading">
            <h3>提醒</h3>
            <span className="helper-badge">Phase 2 排程待串接</span>
          </div>
          <div className="list-block">
            {settings.alarms.length === 0 ? <p className="empty-state">尚無提醒，先加入資料以便後續排程引擎接手。</p> : null}
            {settings.alarms.map((alarm) => (
              <article key={alarm.id} className="item-card">
                <div>
                  <strong>{alarm.label}</strong>
                  <p>{formatListDate(alarm.targetIso)}</p>
                  {alarm.action.openUrl ? (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => {
                        void handleOpenUrl(alarm.action.openUrl)
                      }}
                    >
                      測試網址
                    </button>
                  ) : null}
                </div>
                <div className="item-actions">
                  <label className="switch-row small-switch">
                    <span>{alarm.enabled ? '啟用' : '停用'}</span>
                    <input
                      type="checkbox"
                      checked={alarm.enabled}
                      onChange={(event) => {
                        void toggleAlarm(alarm.id, event.target.checked)
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => {
                      void removeAlarm(alarm.id)
                    }}
                  >
                    刪除
                  </button>
                </div>
              </article>
            ))}
          </div>
          <div className="form-grid">
            <label className="field-stack">
              <span>提醒名稱</span>
              <input value={alarmLabel} onChange={(event) => setAlarmLabel(event.target.value)} placeholder="例：會議開始" />
            </label>
            <label className="field-stack">
              <span>提醒時間</span>
              <input type="datetime-local" value={alarmTarget} onChange={(event) => setAlarmTarget(event.target.value)} />
            </label>
            <label className="field-stack full-width">
              <span>時間到開啟網址</span>
              <input value={alarmUrl} onChange={(event) => setAlarmUrl(event.target.value)} placeholder="https://example.com" />
            </label>
            <button type="button" className="primary-button" onClick={() => {
              void addAlarm()
            }}>
              新增提醒
            </button>
          </div>
        </section>

        <section className="panel-section">
          <div className="section-heading">
            <h3>倒數</h3>
            <span className="helper-badge">資料已持久化</span>
          </div>
          <div className="list-block">
            {settings.countdowns.length === 0 ? <p className="empty-state">尚無倒數，適合先建立常用情境如休息或簡報結束。</p> : null}
            {settings.countdowns.map((countdown) => (
              <article key={countdown.id} className="item-card">
                <div>
                  <strong>{countdown.label}</strong>
                  <p>{`${countdown.durationMinutes} 分鐘，預計 ${formatListDate(countdown.endsAtIso)}`}</p>
                  {countdown.action.openUrl ? (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => {
                        void handleOpenUrl(countdown.action.openUrl)
                      }}
                    >
                      測試網址
                    </button>
                  ) : null}
                </div>
                <div className="item-actions">
                  <label className="switch-row small-switch">
                    <span>{countdown.enabled ? '啟用' : '停用'}</span>
                    <input
                      type="checkbox"
                      checked={countdown.enabled}
                      onChange={(event) => {
                        void toggleCountdown(countdown.id, event.target.checked)
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => {
                      void removeCountdown(countdown.id)
                    }}
                  >
                    刪除
                  </button>
                </div>
              </article>
            ))}
          </div>
          <div className="form-grid">
            <label className="field-stack">
              <span>倒數名稱</span>
              <input value={countdownLabel} onChange={(event) => setCountdownLabel(event.target.value)} placeholder="例：休息結束" />
            </label>
            <label className="field-stack">
              <span>分鐘數</span>
              <input type="number" min="1" max="1440" value={countdownMinutes} onChange={(event) => setCountdownMinutes(event.target.value)} />
            </label>
            <label className="field-stack full-width">
              <span>時間到開啟網址</span>
              <input value={countdownUrl} onChange={(event) => setCountdownUrl(event.target.value)} placeholder="https://example.com" />
            </label>
            <button type="button" className="primary-button" onClick={() => {
              void addCountdown()
            }}>
              新增倒數
            </button>
          </div>
        </section>

        <section className="panel-section">
          <div className="section-heading">
            <h3>網路校時</h3>
            <div className="section-heading-actions">
              <span className="helper-badge">{isTimeSyncing ? '校時中' : 'NTP 就緒'}</span>
              <button
                type="button"
                className="secondary-button compact-button"
                disabled={isTimeSyncing}
                onClick={() => {
                  void handleManualTimeSync()
                }}
              >
                {isTimeSyncing ? '校時中…' : '立即校時'}
              </button>
            </div>
          </div>
          <label className="field-row switch-row">
            <span>啟用自動校時</span>
            <input
              type="checkbox"
              checked={settings.timeSync.enabled}
              onChange={(event) => {
                void persistSettings({
                  timeSync: {
                    ...settings.timeSync,
                    enabled: event.target.checked,
                  },
                })
              }}
            />
          </label>
          <label className="field-stack">
            <span>校時間隔（分鐘）</span>
            <input
              type="number"
              min="15"
              max="1440"
              value={settings.timeSync.intervalMinutes}
              onChange={(event) => {
                void persistSettings({
                  timeSync: {
                    ...settings.timeSync,
                    intervalMinutes: Number(event.target.value),
                  },
                })
              }}
            />
          </label>
          <p className="helper-text">來源：{syncSourceText}</p>
          <p className="helper-text">目前校正偏移：{syncOffsetText}</p>
          <p className="helper-text">{settings.timeSync.lastError ?? '已準備好手動或自動校時。'}</p>
        </section>
      </aside>
    </main>
  )
}

export default App
