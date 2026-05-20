import type { AlarmRepeatMode, AppSettings, RuntimeInfo, ThemeMode } from '../../shared/app-types'
import {
  alarmRepeatModeOptions,
  formatListDate,
  formatRepeatRule,
  formatRuntimePlatform,
  getFileName,
  themePresets,
} from './app-ui'

type DisplaySettingsPanelProps = {
  settings: AppSettings
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>
  onApplyTheme: (themeMode: ThemeMode) => Promise<void>
}

type AlarmSettingsPanelProps = {
  settings: AppSettings
  alarmLabel: string
  alarmTarget: string
  alarmUrl: string
  alarmRepeatMode: AlarmRepeatMode
  alarmRepeatInterval: string
  alarmPlaySound: boolean
  alarmSoundPath: string
  onAlarmLabelChange: (value: string) => void
  onAlarmTargetChange: (value: string) => void
  onAlarmUrlChange: (value: string) => void
  onAlarmRepeatModeChange: (value: AlarmRepeatMode) => void
  onAlarmRepeatIntervalChange: (value: string) => void
  onAlarmPlaySoundChange: (value: boolean) => void
  onChooseNewAlarmSound: () => Promise<void>
  onClearNewAlarmSound: () => void
  onOpenUrl: (url: string) => Promise<void>
  onToggleAlarm: (alarmId: string, enabled: boolean) => Promise<void>
  onRemoveAlarm: (alarmId: string) => Promise<void>
  onUpdateAlarmRepeat: (alarmId: string, mode: AlarmRepeatMode, interval: string) => Promise<void>
  onToggleAlarmSound: (alarmId: string, playSound: boolean) => Promise<void>
  onChooseAlarmSound: (alarmId: string) => Promise<void>
  onClearAlarmSound: (alarmId: string) => Promise<void>
  onAddAlarm: () => Promise<void>
}

type CountdownSettingsPanelProps = {
  settings: AppSettings
  countdownLabel: string
  countdownMinutes: string
  countdownUrl: string
  countdownAutoRestart: boolean
  countdownPlaySound: boolean
  countdownSoundPath: string
  onCountdownLabelChange: (value: string) => void
  onCountdownMinutesChange: (value: string) => void
  onCountdownUrlChange: (value: string) => void
  onCountdownAutoRestartChange: (value: boolean) => void
  onCountdownPlaySoundChange: (value: boolean) => void
  onChooseNewCountdownSound: () => Promise<void>
  onClearNewCountdownSound: () => void
  onOpenUrl: (url: string) => Promise<void>
  onToggleCountdown: (countdownId: string, enabled: boolean) => Promise<void>
  onRemoveCountdown: (countdownId: string) => Promise<void>
  onToggleCountdownAutoRestart: (countdownId: string, autoRestart: boolean) => Promise<void>
  onToggleCountdownSound: (countdownId: string, playSound: boolean) => Promise<void>
  onChooseCountdownSound: (countdownId: string) => Promise<void>
  onClearCountdownSound: (countdownId: string) => Promise<void>
  onAddCountdown: () => Promise<void>
}

type TimeSyncSettingsPanelProps = {
  settings: AppSettings
  isTimeSyncing: boolean
  syncStatusText: string
  syncOffsetText: string
  syncSourceText: string
  onManualSync: () => Promise<void>
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>
}

type SyncSettingsPanelProps = {
  settings: AppSettings
  runtimeInfo: RuntimeInfo
  exportMessage: string | null
  syncBusyDirection: 'push' | 'pull' | null
  onImportSettings: () => Promise<void>
  onExportSettings: () => Promise<void>
  onRunAccountSync: (direction: 'push' | 'pull') => Promise<void>
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>
}

export function DisplaySettingsPanel({ settings, onUpdate, onApplyTheme }: Readonly<DisplaySettingsPanelProps>) {
  return (
    <section className="panel-section sidebar-detail-card">
      <div className="section-heading">
        <h3>顯示</h3>
        <span className="helper-badge">主畫面視覺</span>
      </div>
      <div className="theme-grid">
        {Object.values(themePresets).map((themePreset) => (
          <button
            key={themePreset.id}
            type="button"
            className={`theme-preset-button${settings.themeMode === themePreset.id ? ' is-active' : ''}`}
            onClick={() => {
              void onApplyTheme(themePreset.id)
            }}
          >
            <span className="theme-preset-copy">
              <strong>{themePreset.label}</strong>
              <span>{themePreset.description}</span>
            </span>
            <span className="theme-preset-swatch" style={{ background: `linear-gradient(135deg, ${themePreset.backgroundColor}, ${themePreset.accentColor})` }} />
          </button>
        ))}
      </div>
      <label className="field-row switch-row">
        <span>Always on Top</span>
        <input
          type="checkbox"
          checked={settings.alwaysOnTop}
          onChange={(event) => {
            void onUpdate({ alwaysOnTop: event.target.checked })
          }}
        />
      </label>
      <label className="field-row switch-row">
        <span>顯示毫秒</span>
        <input
          type="checkbox"
          checked={settings.showMilliseconds}
          onChange={(event) => {
            void onUpdate({ showMilliseconds: event.target.checked })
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
            void onUpdate({ fontScale: Number(event.target.value) })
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
              void onUpdate({ backgroundColor: event.target.value })
            }}
          />
        </label>
        <label className="field-stack compact-field">
          <span>數字</span>
          <input
            type="color"
            value={settings.accentColor}
            onChange={(event) => {
              void onUpdate({ accentColor: event.target.value })
            }}
          />
        </label>
      </div>
    </section>
  )
}

export function AlarmSettingsPanel({
  settings,
  alarmLabel,
  alarmTarget,
  alarmUrl,
  alarmRepeatMode,
  alarmRepeatInterval,
  alarmPlaySound,
  alarmSoundPath,
  onAlarmLabelChange,
  onAlarmTargetChange,
  onAlarmUrlChange,
  onAlarmRepeatModeChange,
  onAlarmRepeatIntervalChange,
  onAlarmPlaySoundChange,
  onChooseNewAlarmSound,
  onClearNewAlarmSound,
  onOpenUrl,
  onToggleAlarm,
  onRemoveAlarm,
  onUpdateAlarmRepeat,
  onToggleAlarmSound,
  onChooseAlarmSound,
  onClearAlarmSound,
  onAddAlarm,
}: Readonly<AlarmSettingsPanelProps>) {
  return (
    <section className="panel-section sidebar-detail-card">
      <div className="section-heading">
        <h3>提醒</h3>
        <span className="helper-badge">依校正時間觸發</span>
      </div>
      <div className="list-block">
        {settings.alarms.length === 0 ? <p className="empty-state">尚無提醒，先加入資料以便後續排程引擎接手。</p> : null}
        {settings.alarms.map((alarm) => (
          <article key={alarm.id} className="item-card">
            <div className="item-primary-copy">
              <strong>{alarm.label}</strong>
              <p>{`${formatListDate(alarm.targetIso)}｜${formatRepeatRule(alarm)}`}</p>
              <p>{alarm.action.playSound ? `提示音：${getFileName(alarm.action.soundPath)}` : '提示音：關閉'}</p>
              {alarm.action.openUrl ? (
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    void onOpenUrl(alarm.action.openUrl)
                  }}
                >
                  測試網址
                </button>
              ) : null}
              <div className="inline-controls-grid">
                <label className="field-stack compact-field">
                  <span>重複規則</span>
                  <select
                    value={alarm.repeat.mode}
                    onChange={(event) => {
                      void onUpdateAlarmRepeat(alarm.id, event.target.value as AlarmRepeatMode, alarm.repeat.interval.toString())
                    }}
                  >
                    {alarmRepeatModeOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                {alarm.repeat.mode === 'once' || alarm.repeat.mode === 'weekday' ? null : (
                  <label className="field-stack compact-field">
                    <span>間隔</span>
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={alarm.repeat.interval}
                      onChange={(event) => {
                        void onUpdateAlarmRepeat(alarm.id, alarm.repeat.mode, event.target.value)
                      }}
                    />
                  </label>
                )}
              </div>
              <div className="inline-button-row">
                <label className="switch-row small-switch inline-switch">
                  <span>提示音</span>
                  <input
                    type="checkbox"
                    checked={alarm.action.playSound}
                    onChange={(event) => {
                      void onToggleAlarmSound(alarm.id, event.target.checked)
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="secondary-button compact-button"
                  onClick={() => {
                    void onChooseAlarmSound(alarm.id)
                  }}
                >
                  選擇音效
                </button>
                {alarm.action.soundPath ? (
                  <button
                    type="button"
                    className="ghost-button compact-button"
                    onClick={() => {
                      void onClearAlarmSound(alarm.id)
                    }}
                  >
                    清除音效
                  </button>
                ) : null}
              </div>
            </div>
            <div className="item-actions">
              <label className="switch-row small-switch">
                <span>{alarm.enabled ? '啟用' : '停用'}</span>
                <input
                  type="checkbox"
                  checked={alarm.enabled}
                  onChange={(event) => {
                    void onToggleAlarm(alarm.id, event.target.checked)
                  }}
                />
              </label>
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  void onRemoveAlarm(alarm.id)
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
          <input value={alarmLabel} onChange={(event) => onAlarmLabelChange(event.target.value)} placeholder="例：會議開始" />
        </label>
        <label className="field-stack">
          <span>提醒時間</span>
          <input type="datetime-local" value={alarmTarget} onChange={(event) => onAlarmTargetChange(event.target.value)} />
        </label>
        <label className="field-stack full-width">
          <span>時間到開啟網址</span>
          <input value={alarmUrl} onChange={(event) => onAlarmUrlChange(event.target.value)} placeholder="https://example.com" />
        </label>
        <label className="field-stack">
          <span>重複規則</span>
          <select value={alarmRepeatMode} onChange={(event) => onAlarmRepeatModeChange(event.target.value as AlarmRepeatMode)}>
            {alarmRepeatModeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {alarmRepeatMode === 'once' || alarmRepeatMode === 'weekday' ? null : (
          <label className="field-stack">
            <span>間隔</span>
            <input type="number" min="1" max="365" value={alarmRepeatInterval} onChange={(event) => onAlarmRepeatIntervalChange(event.target.value)} />
          </label>
        )}
        <label className="field-row switch-row full-width">
          <span>播放提示音</span>
          <input type="checkbox" checked={alarmPlaySound} onChange={(event) => onAlarmPlaySoundChange(event.target.checked)} />
        </label>
        <div className="full-width form-meta-card">
          <div className="inline-button-row">
            <button
              type="button"
              className="secondary-button compact-button"
              onClick={() => {
                void onChooseNewAlarmSound()
              }}
            >
              選擇自訂音效
            </button>
            {alarmSoundPath ? (
              <button type="button" className="ghost-button compact-button" onClick={onClearNewAlarmSound}>
                清除音效
              </button>
            ) : null}
          </div>
          <p className="helper-text">{alarmPlaySound ? `目前音效：${getFileName(alarmSoundPath)}` : '已關閉提示音'}</p>
        </div>
        <button
          type="button"
          className="primary-button"
          onClick={() => {
            void onAddAlarm()
          }}
        >
          新增提醒
        </button>
      </div>
    </section>
  )
}

export function CountdownSettingsPanel({
  settings,
  countdownLabel,
  countdownMinutes,
  countdownUrl,
  countdownAutoRestart,
  countdownPlaySound,
  countdownSoundPath,
  onCountdownLabelChange,
  onCountdownMinutesChange,
  onCountdownUrlChange,
  onCountdownAutoRestartChange,
  onCountdownPlaySoundChange,
  onChooseNewCountdownSound,
  onClearNewCountdownSound,
  onOpenUrl,
  onToggleCountdown,
  onRemoveCountdown,
  onToggleCountdownAutoRestart,
  onToggleCountdownSound,
  onChooseCountdownSound,
  onClearCountdownSound,
  onAddCountdown,
}: Readonly<CountdownSettingsPanelProps>) {
  return (
    <section className="panel-section sidebar-detail-card">
      <div className="section-heading">
        <h3>倒數</h3>
        <span className="helper-badge">依校正時間觸發</span>
      </div>
      <div className="list-block">
        {settings.countdowns.length === 0 ? <p className="empty-state">尚無倒數，適合先建立常用情境如休息或簡報結束。</p> : null}
        {settings.countdowns.map((countdown) => (
          <article key={countdown.id} className="item-card">
            <div className="item-primary-copy">
              <strong>{countdown.label}</strong>
              <p>{`${countdown.durationMinutes} 分鐘，預計 ${formatListDate(countdown.endsAtIso)}`}</p>
              <p>{countdown.autoRestart ? '到期後會自動重啟' : '到期後停用'}</p>
              <p>{countdown.action.playSound ? `提示音：${getFileName(countdown.action.soundPath)}` : '提示音：關閉'}</p>
              {countdown.action.openUrl ? (
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    void onOpenUrl(countdown.action.openUrl)
                  }}
                >
                  測試網址
                </button>
              ) : null}
              <div className="inline-button-row">
                <label className="switch-row small-switch inline-switch">
                  <span>自動重啟</span>
                  <input
                    type="checkbox"
                    checked={countdown.autoRestart}
                    onChange={(event) => {
                      void onToggleCountdownAutoRestart(countdown.id, event.target.checked)
                    }}
                  />
                </label>
                <label className="switch-row small-switch inline-switch">
                  <span>提示音</span>
                  <input
                    type="checkbox"
                    checked={countdown.action.playSound}
                    onChange={(event) => {
                      void onToggleCountdownSound(countdown.id, event.target.checked)
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="secondary-button compact-button"
                  onClick={() => {
                    void onChooseCountdownSound(countdown.id)
                  }}
                >
                  選擇音效
                </button>
                {countdown.action.soundPath ? (
                  <button
                    type="button"
                    className="ghost-button compact-button"
                    onClick={() => {
                      void onClearCountdownSound(countdown.id)
                    }}
                  >
                    清除音效
                  </button>
                ) : null}
              </div>
            </div>
            <div className="item-actions">
              <label className="switch-row small-switch">
                <span>{countdown.enabled ? '啟用' : '停用'}</span>
                <input
                  type="checkbox"
                  checked={countdown.enabled}
                  onChange={(event) => {
                    void onToggleCountdown(countdown.id, event.target.checked)
                  }}
                />
              </label>
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  void onRemoveCountdown(countdown.id)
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
          <input value={countdownLabel} onChange={(event) => onCountdownLabelChange(event.target.value)} placeholder="例：休息結束" />
        </label>
        <label className="field-stack">
          <span>分鐘數</span>
          <input type="number" min="1" max="1440" value={countdownMinutes} onChange={(event) => onCountdownMinutesChange(event.target.value)} />
        </label>
        <label className="field-stack full-width">
          <span>時間到開啟網址</span>
          <input value={countdownUrl} onChange={(event) => onCountdownUrlChange(event.target.value)} placeholder="https://example.com" />
        </label>
        <label className="field-row switch-row">
          <span>到期後自動重啟</span>
          <input type="checkbox" checked={countdownAutoRestart} onChange={(event) => onCountdownAutoRestartChange(event.target.checked)} />
        </label>
        <label className="field-row switch-row">
          <span>播放提示音</span>
          <input type="checkbox" checked={countdownPlaySound} onChange={(event) => onCountdownPlaySoundChange(event.target.checked)} />
        </label>
        <div className="full-width form-meta-card">
          <div className="inline-button-row">
            <button
              type="button"
              className="secondary-button compact-button"
              onClick={() => {
                void onChooseNewCountdownSound()
              }}
            >
              選擇自訂音效
            </button>
            {countdownSoundPath ? (
              <button type="button" className="ghost-button compact-button" onClick={onClearNewCountdownSound}>
                清除音效
              </button>
            ) : null}
          </div>
          <p className="helper-text">{countdownPlaySound ? `目前音效：${getFileName(countdownSoundPath)}` : '已關閉提示音'}</p>
        </div>
        <button
          type="button"
          className="primary-button"
          onClick={() => {
            void onAddCountdown()
          }}
        >
          新增倒數
        </button>
      </div>
    </section>
  )
}

export function TimeSyncSettingsPanel({
  settings,
  isTimeSyncing,
  syncStatusText,
  syncOffsetText,
  syncSourceText,
  onManualSync,
  onUpdate,
}: Readonly<TimeSyncSettingsPanelProps>) {
  return (
    <section className="panel-section sidebar-detail-card">
      <div className="section-heading">
        <h3>網路校時</h3>
        <div className="section-heading-actions">
          <span className="helper-badge">{isTimeSyncing ? '校時中' : 'NTP 就緒'}</span>
          <button
            type="button"
            className="secondary-button compact-button"
            disabled={isTimeSyncing}
            onClick={() => {
              void onManualSync()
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
            void onUpdate({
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
            void onUpdate({
              timeSync: {
                ...settings.timeSync,
                intervalMinutes: Number(event.target.value),
              },
            })
          }}
        />
      </label>
      <label className="field-row switch-row">
        <span>睡眠喚醒後自動再校時</span>
        <input
          type="checkbox"
          checked={settings.timeSync.resyncOnResume}
          onChange={(event) => {
            void onUpdate({
              timeSync: {
                ...settings.timeSync,
                resyncOnResume: event.target.checked,
              },
            })
          }}
        />
      </label>
      <div className="upcoming-grid compact-meta-grid">
        <article>
          <span>校時來源</span>
          <strong>{syncSourceText}</strong>
        </article>
        <article>
          <span>目前偏移</span>
          <strong>{syncOffsetText}</strong>
        </article>
        <article>
          <span>最後成功</span>
          <strong>{settings.timeSync.lastSuccessfulSyncIso ? formatListDate(settings.timeSync.lastSuccessfulSyncIso) : '尚未執行'}</strong>
        </article>
        <article>
          <span>校時狀態</span>
          <strong>{syncStatusText}</strong>
        </article>
      </div>
    </section>
  )
}

export function SyncSettingsPanel({
  settings,
  runtimeInfo,
  exportMessage,
  syncBusyDirection,
  onImportSettings,
  onExportSettings,
  onRunAccountSync,
  onUpdate,
}: Readonly<SyncSettingsPanelProps>) {
  const remoteFieldLabel = settings.accountSync.provider === 'google' ? 'Google Drive File ID' : 'GitHub Gist ID'

  return (
    <section className="panel-section sidebar-detail-card">
      <div className="section-heading">
        <h3>設定匯入與帳號同步</h3>
        <span className="helper-badge">Google / GitHub</span>
      </div>
      <div className="form-meta-card">
        <p className="helper-text">本機設定檔預設會寫入使用者家目錄下的 .winclockcustom/settings.json。</p>
        <div className="inline-button-row">
          <button type="button" className="secondary-button compact-button" onClick={() => { void onImportSettings() }}>
            匯入設定
          </button>
          <button type="button" className="secondary-button compact-button" onClick={() => { void onExportSettings() }}>
            匯出設定
          </button>
        </div>
        {exportMessage ? <p className="helper-text">{exportMessage}</p> : null}
      </div>
      <label className="field-row switch-row">
        <span>啟用帳號同步</span>
        <input
          type="checkbox"
          checked={settings.accountSync.enabled}
          onChange={(event) => {
            void onUpdate({
              accountSync: {
                ...settings.accountSync,
                enabled: event.target.checked,
              },
            })
          }}
        />
      </label>
      <label className="field-row switch-row">
        <span>自動同步設定變更</span>
        <input
          type="checkbox"
          checked={settings.accountSync.autoSync}
          onChange={(event) => {
            void onUpdate({
              accountSync: {
                ...settings.accountSync,
                autoSync: event.target.checked,
              },
            })
          }}
        />
      </label>
      <label className="field-stack">
        <span>同步 Provider</span>
        <select
          value={settings.accountSync.provider}
          onChange={(event) => {
            void onUpdate({
              accountSync: {
                ...settings.accountSync,
                provider: event.target.value === 'google' ? 'google' : 'github',
                remoteFileId: null,
                lastError: null,
              },
            })
          }}
        >
          <option value="github">GitHub</option>
          <option value="google">Google</option>
        </select>
      </label>
      <label className="field-stack">
        <span>同步檔名</span>
        <input
          value={settings.accountSync.filename}
          onChange={(event) => {
            void onUpdate({
              accountSync: {
                ...settings.accountSync,
                filename: event.target.value,
              },
            })
          }}
          placeholder="winclockcustom-settings.json"
        />
      </label>
      <label className="field-stack">
        <span>存取權杖</span>
        <input
          type="password"
          value={settings.accountSync.authToken}
          onChange={(event) => {
            void onUpdate({
              accountSync: {
                ...settings.accountSync,
                authToken: event.target.value,
              },
            })
          }}
          placeholder={settings.accountSync.provider === 'google' ? 'Google OAuth Access Token' : 'GitHub Personal Access Token'}
        />
      </label>
      <label className="field-stack">
        <span>{remoteFieldLabel}</span>
        <input
          value={settings.accountSync.remoteFileId ?? ''}
          onChange={(event) => {
            void onUpdate({
              accountSync: {
                ...settings.accountSync,
                remoteFileId: event.target.value || null,
              },
            })
          }}
          placeholder="首次推送可留空，系統會建立遠端檔案"
        />
      </label>
      <div className="inline-button-row">
        <button
          type="button"
          className="primary-button"
          disabled={syncBusyDirection !== null}
          onClick={() => {
            void onRunAccountSync('push')
          }}
        >
          {syncBusyDirection === 'push' ? '推送中…' : '推送到雲端'}
        </button>
        <button
          type="button"
          className="secondary-button"
          disabled={syncBusyDirection !== null}
          onClick={() => {
            void onRunAccountSync('pull')
          }}
        >
          {syncBusyDirection === 'pull' ? '拉取中…' : '從雲端拉取'}
        </button>
      </div>
      <div className="upcoming-grid compact-meta-grid">
        <article>
          <span>目前平台</span>
          <strong>{formatRuntimePlatform(runtimeInfo.platform)}</strong>
        </article>
        <article>
          <span>App 版本</span>
          <strong>{runtimeInfo.appVersion}</strong>
        </article>
        <article>
          <span>最後同步</span>
          <strong>{settings.accountSync.lastSyncedIso ? formatListDate(settings.accountSync.lastSyncedIso) : '尚未同步'}</strong>
        </article>
        <article>
          <span>同步狀態</span>
          <strong>{settings.accountSync.lastError ?? '待命中'}</strong>
        </article>
      </div>
    </section>
  )
}
