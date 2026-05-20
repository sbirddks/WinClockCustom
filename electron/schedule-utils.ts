import type { AlarmItem, AppSettings, CountdownItem } from '../shared/app-types.js'

type ScheduleEvaluationResult = {
  alarms: AlarmItem[]
  countdowns: CountdownItem[]
  dueAlarms: AlarmItem[]
  dueCountdowns: CountdownItem[]
}

function parseIsoTimeMs(iso: string): number | null {
  const parsedTimeMs = Date.parse(iso)

  if (Number.isNaN(parsedTimeMs)) {
    return null
  }

  return parsedTimeMs
}

function advanceWeekday(date: Date): Date {
  const nextDate = new Date(date)

  do {
    nextDate.setDate(nextDate.getDate() + 1)
  } while (nextDate.getDay() === 0 || nextDate.getDay() === 6)

  return nextDate
}

function getNextRecurringAlarmIso(alarm: AlarmItem, referenceTimeMs: number): string {
  const baseDate = new Date(alarm.targetIso)
  let nextDate = new Date(baseDate)
  let iterations = 0

  while (nextDate.getTime() <= referenceTimeMs && iterations < 2048) {
    switch (alarm.repeat.mode) {
      case 'minute':
        nextDate = new Date(nextDate.getTime() + alarm.repeat.interval * 60_000)
        break
      case 'hour':
        nextDate = new Date(nextDate.getTime() + alarm.repeat.interval * 60 * 60_000)
        break
      case 'day':
        nextDate = new Date(nextDate.getTime() + alarm.repeat.interval * 24 * 60 * 60_000)
        break
      case 'week':
        nextDate = new Date(nextDate.getTime() + alarm.repeat.interval * 7 * 24 * 60 * 60_000)
        break
      case 'weekday':
        nextDate = advanceWeekday(nextDate)
        break
      case 'once':
      default:
        return new Date(referenceTimeMs + 60_000).toISOString()
    }

    iterations += 1
  }

  return nextDate.toISOString()
}

export function evaluateScheduledItems(settings: AppSettings, correctedNowMs: number): ScheduleEvaluationResult {
  const dueAlarms: AlarmItem[] = []
  const dueCountdowns: CountdownItem[] = []

  const alarms = settings.alarms.map((alarm) => {
    if (!alarm.enabled) {
      return alarm
    }

    const scheduledTimeMs = parseIsoTimeMs(alarm.targetIso)

    if (scheduledTimeMs === null || scheduledTimeMs > correctedNowMs) {
      return alarm
    }

    dueAlarms.push(alarm)

    if (alarm.repeat.mode === 'once') {
      return {
        ...alarm,
        enabled: false,
      }
    }

    return {
      ...alarm,
      targetIso: getNextRecurringAlarmIso(alarm, correctedNowMs),
    }
  })

  const countdowns = settings.countdowns.map((countdown) => {
    if (!countdown.enabled) {
      return countdown
    }

    const scheduledTimeMs = parseIsoTimeMs(countdown.endsAtIso)

    if (scheduledTimeMs === null || scheduledTimeMs > correctedNowMs) {
      return countdown
    }

    dueCountdowns.push(countdown)

    if (!countdown.autoRestart) {
      return {
        ...countdown,
        enabled: false,
      }
    }

    return {
      ...countdown,
      endsAtIso: new Date(correctedNowMs + countdown.durationMinutes * 60_000).toISOString(),
    }
  })

  return {
    alarms,
    countdowns,
    dueAlarms,
    dueCountdowns,
  }
}
