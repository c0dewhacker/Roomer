import { toZonedTime } from 'date-fns-tz'
import { fullDayWindow, type WorkingHours } from './timezone.js'

/**
 * When the check-in grace period starts for a booking. Usually its start time,
 * but never before the booker could have checked in:
 *
 * - A booking made, or approved, after its own start time counts from then.
 * - A booking that starts at local midnight is an all-day booking, not a
 *   midnight arrival, so it counts from the start of working hours that day.
 */
export function noShowGraceStart(
  booking: { startsAt: Date; endsAt: Date; createdAt: Date; approvedAt: Date | null },
  timeZone: string,
  hours: Pick<WorkingHours, 'start' | 'end'>,
): Date {
  let expectedArrival = booking.startsAt
  const localStart = toZonedTime(booking.startsAt, timeZone)
  if (localStart.getHours() === 0 && localStart.getMinutes() === 0) {
    const { startsAt: workStart } = fullDayWindow(
      localStart.getFullYear(), localStart.getMonth() + 1, localStart.getDate(), timeZone, hours,
    )
    if (workStart < booking.endsAt) expectedArrival = workStart
  }
  return new Date(Math.max(
    expectedArrival.getTime(),
    booking.createdAt.getTime(),
    booking.approvedAt?.getTime() ?? 0,
  ))
}
