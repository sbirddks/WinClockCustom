import { useState } from 'react'

import type { AlarmItem, AlarmRepeatMode, AppSettings, CountdownItem } from '../../shared/app-types'
import { getCorrectedNow, requiresRepeatInterval, toDateTimeLocalValue } from './app-ui'

type UseScheduleManagerOptions = Readonly<{
  settings: AppSettings
  persistSettings: (patch: Partial<AppSettings>) => Promise<void>
  pickSoundFile: () => Promise<string | null>
  setErrorMessage: (message: string | null) => void
}>

function createInitialAlarmTarget() {
  return toDateTimeLocalValue(new Date(Date.now() + 60 * 60 * 1000))
}

function createNextAlarmTarget(offsetMs: number) {
  return toDateTimeLocalValue(new Date(getCorrectedNow(offsetMs).getTime() + 60 * 60 * 1000))
}

export function useScheduleManager({ settings, persistSettings, pickSoundFile, setErrorMessage }: UseScheduleManagerOptions) {
  const [alarmLabel, setAlarmLabel] = useState('')
  const [alarmTarget, setAlarmTarget] = useState(() => createInitialAlarmTarget())
  const [alarmUrl, setAlarmUrl] = useState('')
  const [alarmRepeatMode, setAlarmRepeatMode] = useState<AlarmRepeatMode>('once')
  const [alarmRepeatInterval, setAlarmRepeatInterval] = useState('1')
  const [alarmPlaySound, setAlarmPlaySound] = useState(true)
  const [alarmSoundPath, setAlarmSoundPath] = useState('')
  const [countdownLabel, setCountdownLabel] = useState('')
  const [countdownMinutes, setCountdownMinutes] = useState('15')
  const [countdownUrl, setCountdownUrl] = useState('')
  const [countdownAutoRestart, setCountdownAutoRestart] = useState(false)
  const [countdownPlaySound, setCountdownPlaySound] = useState(true)
  const [countdownSoundPath, setCountdownSoundPath] = useState('')

  async function updateAlarmItem(alarmId: string, updater: (alarm: AlarmItem) => AlarmItem) {
    await persistSettings({
      alarms: settings.alarms.map((alarm) => (alarm.id === alarmId ? updater(alarm) : alarm)),
    })
  }

  async function updateCountdownItem(countdownId: string, updater: (countdown: CountdownItem) => CountdownItem) {
    await persistSettings({
      countdowns: settings.countdowns.map((countdown) => (countdown.id === countdownId ? updater(countdown) : countdown)),
    })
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

  async function updateAlarmRepeat(alarmId: string, mode: AlarmRepeatMode, intervalText: string) {
    const interval = requiresRepeatInterval(mode) ? Math.max(1, Number(intervalText) || 1) : 1

    await updateAlarmItem(alarmId, (alarm) => ({
      ...alarm,
      repeat: {
        mode,
        interval,
      },
    }))
  }

  async function toggleAlarmSound(alarmId: string, playSound: boolean) {
    await updateAlarmItem(alarmId, (alarm) => ({
      ...alarm,
      action: {
        ...alarm.action,
        playSound,
      },
    }))
  }

  async function chooseAlarmSound(alarmId: string) {
    const soundPath = await pickSoundFile()

    if (!soundPath) {
      return
    }

    await updateAlarmItem(alarmId, (alarm) => ({
      ...alarm,
      action: {
        ...alarm.action,
        playSound: true,
        soundPath,
      },
    }))
  }

  async function clearAlarmSound(alarmId: string) {
    await updateAlarmItem(alarmId, (alarm) => ({
      ...alarm,
      action: {
        ...alarm.action,
        soundPath: '',
      },
    }))
  }

  async function toggleCountdown(countdownId: string, enabled: boolean) {
    await persistSettings({
      countdowns: settings.countdowns.map((countdown) =>
        countdown.id === countdownId ? { ...countdown, enabled } : countdown,
      ),
    })
  }

  async function toggleCountdownAutoRestart(countdownId: string, autoRestart: boolean) {
    await updateCountdownItem(countdownId, (countdown) => ({
      ...countdown,
      autoRestart,
    }))
  }

  async function toggleCountdownSound(countdownId: string, playSound: boolean) {
    await updateCountdownItem(countdownId, (countdown) => ({
      ...countdown,
      action: {
        ...countdown.action,
        playSound,
      },
    }))
  }

  async function chooseCountdownSound(countdownId: string) {
    const soundPath = await pickSoundFile()

    if (!soundPath) {
      return
    }

    await updateCountdownItem(countdownId, (countdown) => ({
      ...countdown,
      action: {
        ...countdown.action,
        playSound: true,
        soundPath,
      },
    }))
  }

  async function clearCountdownSound(countdownId: string) {
    await updateCountdownItem(countdownId, (countdown) => ({
      ...countdown,
      action: {
        ...countdown.action,
        soundPath: '',
      },
    }))
  }

  async function chooseNewAlarmSound() {
    const soundPath = await pickSoundFile()

    if (!soundPath) {
      return
    }

    setAlarmPlaySound(true)
    setAlarmSoundPath(soundPath)
  }

  function clearNewAlarmSound() {
    setAlarmSoundPath('')
  }

  async function chooseNewCountdownSound() {
    const soundPath = await pickSoundFile()

    if (!soundPath) {
      return
    }

    setCountdownPlaySound(true)
    setCountdownSoundPath(soundPath)
  }

  function clearNewCountdownSound() {
    setCountdownSoundPath('')
  }

  async function addAlarm() {
    if (!alarmLabel.trim() || !alarmTarget) {
      setErrorMessage('提醒需要標題與時間。')
      return
    }

    const repeatInterval = requiresRepeatInterval(alarmRepeatMode) ? Math.max(1, Number(alarmRepeatInterval) || 1) : 1

    const nextAlarm: AlarmItem = {
      id: crypto.randomUUID(),
      label: alarmLabel.trim(),
      targetIso: new Date(alarmTarget).toISOString(),
      enabled: true,
      repeat: {
        mode: alarmRepeatMode,
        interval: repeatInterval,
      },
      action: {
        playSound: alarmPlaySound,
        soundPath: alarmSoundPath,
        openUrl: alarmUrl.trim(),
      },
    }

    await persistSettings({
      alarms: [...settings.alarms, nextAlarm],
    })

    setAlarmLabel('')
    setAlarmUrl('')
    setAlarmRepeatMode('once')
    setAlarmRepeatInterval('1')
    setAlarmPlaySound(true)
    setAlarmSoundPath('')
    setAlarmTarget(createNextAlarmTarget(settings.timeSync.offsetMs))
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
      autoRestart: countdownAutoRestart,
      action: {
        playSound: countdownPlaySound,
        soundPath: countdownSoundPath,
        openUrl: countdownUrl.trim(),
      },
    }

    await persistSettings({
      countdowns: [...settings.countdowns, nextCountdown],
    })

    setCountdownLabel('')
    setCountdownMinutes('15')
    setCountdownUrl('')
    setCountdownAutoRestart(false)
    setCountdownPlaySound(true)
    setCountdownSoundPath('')
  }

  return {
    alarmPanelProps: {
      alarmLabel,
      alarmTarget,
      alarmUrl,
      alarmRepeatMode,
      alarmRepeatInterval,
      alarmPlaySound,
      alarmSoundPath,
      onAlarmLabelChange: setAlarmLabel,
      onAlarmTargetChange: setAlarmTarget,
      onAlarmUrlChange: setAlarmUrl,
      onAlarmRepeatModeChange: setAlarmRepeatMode,
      onAlarmRepeatIntervalChange: setAlarmRepeatInterval,
      onAlarmPlaySoundChange: setAlarmPlaySound,
      onChooseNewAlarmSound: chooseNewAlarmSound,
      onClearNewAlarmSound: clearNewAlarmSound,
      onToggleAlarm: toggleAlarm,
      onRemoveAlarm: removeAlarm,
      onUpdateAlarmRepeat: updateAlarmRepeat,
      onToggleAlarmSound: toggleAlarmSound,
      onChooseAlarmSound: chooseAlarmSound,
      onClearAlarmSound: clearAlarmSound,
      onAddAlarm: addAlarm,
    },
    countdownPanelProps: {
      countdownLabel,
      countdownMinutes,
      countdownUrl,
      countdownAutoRestart,
      countdownPlaySound,
      countdownSoundPath,
      onCountdownLabelChange: setCountdownLabel,
      onCountdownMinutesChange: setCountdownMinutes,
      onCountdownUrlChange: setCountdownUrl,
      onCountdownAutoRestartChange: setCountdownAutoRestart,
      onCountdownPlaySoundChange: setCountdownPlaySound,
      onChooseNewCountdownSound: chooseNewCountdownSound,
      onClearNewCountdownSound: clearNewCountdownSound,
      onToggleCountdown: toggleCountdown,
      onRemoveCountdown: removeCountdown,
      onToggleCountdownAutoRestart: toggleCountdownAutoRestart,
      onToggleCountdownSound: toggleCountdownSound,
      onChooseCountdownSound: chooseCountdownSound,
      onClearCountdownSound: clearCountdownSound,
      onAddCountdown: addCountdown,
    },
  }
}