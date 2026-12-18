import { Announcement, WeekdayIndex } from '../types/audio';

/**
 * Computes the next trigger timestamp (ms) for an enabled announcement.
 */
export function getNextTriggerTimestamp(
  announcement: Announcement,
  nowMs: number
): number | null {
  if (!announcement.enabled) return null;

  if (announcement.scheduleType === 'interval') {
    const mins = Math.max(1, announcement.intervalMinutes || 30);
    const anchor = announcement.lastTriggeredAt ?? announcement.createdAt ?? nowMs;
    const next = anchor + mins * 60_000;
    return next;
  }

  // Fixed time schedule (HH:MM + daysOfWeek)
  const [hoursStr, minutesStr] = (announcement.fixedTime || '08:00').split(':');
  const targetHour = Number(hoursStr);
  const targetMinute = Number(minutesStr);
  if (Number.isNaN(targetHour) || Number.isNaN(targetMinute)) return null;

  const activeDays =
    announcement.daysOfWeek.length > 0
      ? announcement.daysOfWeek
      : ([0, 1, 2, 3, 4, 5, 6] as WeekdayIndex[]);

  const nowDate = new Date(nowMs);
  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(nowDate);
    candidate.setDate(nowDate.getDate() + offset);
    candidate.setHours(targetHour, targetMinute, 0, 0);

    const dayIdx = candidate.getDay() as WeekdayIndex;
    if (!activeDays.includes(dayIdx)) continue;

    const candidateMs = candidate.getTime();
    // Skip if already passed by more than 45 seconds, or already triggered in this exact minute
    const alreadyFiredThisMinute =
      announcement.lastTriggeredAt !== undefined &&
      Math.abs(announcement.lastTriggeredAt - candidateMs) < 59_000;

    if (candidateMs >= nowMs - 1000 && !alreadyFiredThisMinute) {
      return candidateMs;
    }
  }

  return null;
}

/**
 * Checks whether an announcement should fire right now at `nowMs`.
 */
export function shouldTriggerNow(
  announcement: Announcement,
  nowMs: number
): boolean {
  if (!announcement.enabled) return false;

  if (announcement.scheduleType === 'interval') {
    const mins = Math.max(1, announcement.intervalMinutes || 30);
    const anchor = announcement.lastTriggeredAt ?? announcement.createdAt ?? nowMs;
    return nowMs >= anchor + mins * 60_000;
  }

  const nowDate = new Date(nowMs);
  const dayIdx = nowDate.getDay() as WeekdayIndex;
  if (announcement.daysOfWeek.length > 0 && !announcement.daysOfWeek.includes(dayIdx)) {
    return false;
  }

  const [hoursStr, minutesStr] = (announcement.fixedTime || '08:00').split(':');
  const targetHour = Number(hoursStr);
  const targetMinute = Number(minutesStr);
  if (nowDate.getHours() !== targetHour || nowDate.getMinutes() !== targetMinute) {
    return false;
  }

  // Only fire once per scheduled minute
  if (announcement.lastTriggeredAt) {
    const last = new Date(announcement.lastTriggeredAt);
    if (
      last.getFullYear() === nowDate.getFullYear() &&
      last.getMonth() === nowDate.getMonth() &&
      last.getDate() === nowDate.getDate() &&
      last.getHours() === targetHour &&
      last.getMinutes() === targetMinute
    ) {
      return false;
    }
  }

  return true;
}

export function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return 'Agora';
  const totalSec = Math.ceil(msRemaining / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

export function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export function formatClockHMS(date: Date): string {
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatFullDatePtBr(date: Date): string {
  const formatted = date.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}
