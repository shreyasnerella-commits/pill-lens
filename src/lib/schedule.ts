import { SlotTimes, TimeSlot } from '@/types/medication';

export const DEFAULT_SLOT_TIMES: SlotTimes = {
  morning: '08:00',
  afternoon: '14:00',
  night: '20:00',
};

export const DEFAULT_GRACE_MINUTES = 30;
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export interface ZonedNowParts {
  dateKey: string; // YYYY-MM-DD
  hour: number;
  minute: number;
  minutesSinceMidnight: number;
}

export function getZonedNowParts(
  timeZone: string = DEFAULT_TIMEZONE,
  now: Date = new Date()
): ZonedNowParts {
  let tz = timeZone || DEFAULT_TIMEZONE;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
  } catch {
    tz = DEFAULT_TIMEZONE;
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));

  return {
    dateKey: `${year}-${month}-${day}`,
    hour,
    minute,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

export function parseSlotMinutes(timeStr: string | undefined, fallback: string): number {
  const raw = timeStr && /^\d{1,2}:\d{2}$/.test(timeStr) ? timeStr : fallback;
  const [h, m] = raw.split(':').map(Number);
  return (h % 24) * 60 + (m % 60);
}

export function getScheduledSlotMinutes(
  slot: TimeSlot,
  slotTimes?: Partial<SlotTimes>
): number {
  const merged: SlotTimes = { ...DEFAULT_SLOT_TIMES, ...(slotTimes || {}) };
  return parseSlotMinutes(merged[slot], DEFAULT_SLOT_TIMES[slot]);
}

export function getScheduledTimeLabel(
  slot: TimeSlot,
  slotTimes?: Partial<SlotTimes>
): string {
  const merged: SlotTimes = { ...DEFAULT_SLOT_TIMES, ...(slotTimes || {}) };
  return merged[slot] || DEFAULT_SLOT_TIMES[slot];
}

export function isDoseDue(
  slot: TimeSlot,
  slotTimes?: Partial<SlotTimes>,
  timeZone: string = DEFAULT_TIMEZONE,
  now: Date = new Date()
): boolean {
  const zoned = getZonedNowParts(timeZone, now);
  const scheduledMins = getScheduledSlotMinutes(slot, slotTimes);
  return zoned.minutesSinceMidnight >= scheduledMins;
}

export function isDoseOverdue(
  slot: TimeSlot,
  slotTimes?: Partial<SlotTimes>,
  graceMinutes: number = DEFAULT_GRACE_MINUTES,
  timeZone: string = DEFAULT_TIMEZONE,
  now: Date = new Date()
): boolean {
  const zoned = getZonedNowParts(timeZone, now);
  const scheduledMins = getScheduledSlotMinutes(slot, slotTimes);
  const grace = typeof graceMinutes === 'number' && graceMinutes >= 0 ? graceMinutes : DEFAULT_GRACE_MINUTES;
  return zoned.minutesSinceMidnight >= scheduledMins + grace;
}