import type { MealType } from '../types';

export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
};

export const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const asUtc = (date: string) => new Date(`${date}T00:00:00Z`);

/** "2 Mar" */
export const shortDate = (date: string) =>
  asUtc(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** "Today", "Tomorrow", "Yesterday" or "Wed 4 Mar" */
export function dayLabel(date: string, today: string): string {
  const days = (asUtc(date).getTime() - asUtc(today).getTime()) / 86_400_000;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return `${WEEKDAYS[asUtc(date).getUTCDay()].slice(0, 3)} ${shortDate(date)}`;
}

/** "7:30 pm" in the mess timezone */
export const clockTime = (at: number, timezone: string) =>
  new Date(at)
    .toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: timezone,
    })
    .toLowerCase();

/** "2 days", "3 h 20 min", "8 min" */
export function duration(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes >= 2880) return `${Math.floor(minutes / 1440)} days`;
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`;
}

export const kilos = (kg: number) =>
  `${kg.toLocaleString('en-IN', { maximumFractionDigits: 1 })} kg`;
