export interface TimeRange {
  startsAt: Date
  endsAt: Date
}

/** Gaps shorter than this are not worth offering as bookable time. */
const MIN_FREE_MS = 30 * 60 * 1000

/**
 * The bookable gaps left in `day` once `busy` is taken out, ignoring time that
 * has already passed. `busy` may be unsorted, overlap, or reach outside the day.
 */
export function freeSlots(day: TimeRange, busy: TimeRange[], now: Date): TimeRange[] {
  const slots: TimeRange[] = []
  let cursor = Math.max(day.startsAt.getTime(), now.getTime())
  const addUntil = (end: number) => {
    if (end - cursor >= MIN_FREE_MS) slots.push({ startsAt: new Date(cursor), endsAt: new Date(end) })
  }
  for (const range of [...busy].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())) {
    addUntil(Math.min(range.startsAt.getTime(), day.endsAt.getTime()))
    cursor = Math.max(cursor, range.endsAt.getTime())
  }
  addUntil(day.endsAt.getTime())
  return slots
}
