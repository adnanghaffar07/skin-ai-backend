export const timeSlots = ['10:30 AM', '12:00 PM', '2:30 PM'];

export type BookingDay = { id: string; weekday: string; day: string; month: string };

/** Bookable days start tomorrow, so no slot offered is already in the past. */
const firstBookableDay = (today: Date) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

/** Three consecutive days starting tomorrow; "See next week" moves in steps of seven days. */
export function bookingDays(week: number, today: Date = new Date()): BookingDay[] {
  return [0, 1, 2].map(index => {
    const date = firstBookableDay(today);
    date.setDate(date.getDate() + week * 7 + index);
    return {
      id: `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`,
      weekday: date.toLocaleDateString('en-US', { weekday: 'short' }),
      day: String(date.getDate()),
      month: date.toLocaleDateString('en-US', { month: 'short' }),
    };
  });
}

/** "yyyy-m-d" (the day id) -> "Wednesday, October 21, 2026". */
export const fullDate = (dayId: string) => {
  const [year, month, day] = dayId.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
};

/** "12:00 PM" -> "12:00 PM - 12:30 PM": consultations are 30 minutes long. */
export const timeRange = (slot: string) => {
  const [clock, period] = slot.split(' ');
  const [hours, minutes] = clock.split(':').map(Number);
  let end = minutes + 30;
  let endHours = hours;
  let endPeriod = period;
  if (end >= 60) {
    end -= 60;
    endHours += 1;
    if (endHours === 12) {
      endPeriod = period === 'AM' ? 'PM' : 'AM';
    } else if (endHours === 13) {
      endHours = 1;
    }
  }
  return `${slot} - ${endHours}:${String(end).padStart(2, '0')} ${endPeriod}`;
};

/** Figma breaks the reason after "like a"; do the same for the sample text and let any other text wrap by itself. */
export const breakReason = (reason: string) => reason.replace('would like a comprehensive', 'would like a\ncomprehensive');


const pad = (value: number) => String(value).padStart(2, '0');

/** Start and end of a booking as "yyyymmddThhmmss" (local time), the format calendar links expect. */
export function slotToCalendarDates(dayId: string, slot: string) {
  const [year, month, day] = dayId.split('-').map(Number);
  const [clock, period] = slot.split(' ');
  const [hours, minutes] = clock.split(':').map(Number);
  const hour24 = (hours % 12) + (period === 'PM' ? 12 : 0);
  const start = new Date(year, month - 1, day, hour24, minutes);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const format = (date: Date) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`;
  return `${format(start)}/${format(end)}`;
}
