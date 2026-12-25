import type { BookingHours } from '@/types'

export type TimePreset = 'full' | 'am' | 'pm' | 'custom'

const DEFAULT_HOURS: BookingHours = { start: '07:00', end: '19:00', enforce: false }

/**
 * The clock times each preset books. "Full Day" is the building's working
 * hours. Morning and afternoon are trimmed to fit them only when they are
 * enforced, because the API rejects anything outside. HH:mm strings compare
 * correctly as text.
 */
export function presetTimes(
  preset: TimePreset, hours: BookingHours = DEFAULT_HOURS, custom: { start: string; end: string },
): { start: string; end: string } {
  if (preset === 'custom') return custom
  if (preset === 'full') return { start: hours.start, end: hours.end }
  const half = preset === 'am' ? { start: '08:00', end: '13:00' } : { start: '13:00', end: '18:00' }
  if (!hours.enforce) return half
  const trimmed = {
    start: half.start < hours.start ? hours.start : half.start,
    end: half.end > hours.end ? hours.end : half.end,
  }
  return trimmed.start < trimmed.end ? trimmed : half
}

export const WEEKDAYS = [
  { value: 1, label: 'Mon' }, { value: 2, label: 'Tue' }, { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' }, { value: 5, label: 'Fri' }, { value: 6, label: 'Sat' }, { value: 0, label: 'Sun' },
] as const
