import { addDays, weekdayOf } from './time';

import type { Forecast, MealType } from '../src/types/api';

export interface RecordedMeal {
  date: string;
  type: MealType;
  students: number;
  yes: number;
  no: number;
  headcount: number;
}

export interface ForecastInput {
  date: string;
  type: MealType;
  students: number;
  yes: number;
  no: number;
}

export const HISTORY_DAYS = 56;
const MIN_MEALS = 3;

const isWeekend = (date: string) => [0, 6].includes(weekdayOf(date));

/**
 * Expected headcount = everyone who said yes + a share of those who never answered.
 *
 * The share is learned from recorded headcounts of the same meal (breakfast, lunch or
 * dinner), preferring weekdays for weekdays and weekends for weekends. With fewer than
 * three recorded meals it assumes every silent student turns up, because running out of
 * food is worse than cooking what the mess would have cooked anyway.
 */
export function forecastAttendance(meal: ForecastInput, history: RecordedMeal[]): Forecast {
  const silent = Math.max(0, meal.students - meal.yes - meal.no);
  const since = addDays(meal.date, -HISTORY_DAYS);
  const sameType = history.filter(
    past => past.type === meal.type && past.date < meal.date && past.date >= since
  );
  const sameKindOfDay = sameType.filter(past => isWeekend(past.date) === isWeekend(meal.date));
  const basis = sameKindOfDay.length >= MIN_MEALS ? sameKindOfDay : sameType;

  let silentTotal = 0;
  let silentShowed = 0;
  for (const past of basis) {
    silentTotal += Math.max(0, past.students - past.yes - past.no);
    silentShowed += past.headcount - past.yes;
  }

  if (basis.length < MIN_MEALS || silentTotal === 0) {
    return { expected: meal.yes + silent, basedOnMeals: 0, silentShowRate: 1 };
  }

  const rate = Math.min(1, Math.max(0, silentShowed / silentTotal));
  return {
    expected: Math.round(meal.yes + silent * rate),
    basedOnMeals: basis.length,
    silentShowRate: rate,
  };
}
