/**
 * The contract between the server and the web app.
 * Both sides import these types, so a mismatch fails the type check.
 * All timestamps are epoch milliseconds; `date` is YYYY-MM-DD in the mess timezone.
 */

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export type Role = 'student' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  room: string;
  role: Role;
}

export interface SessionInfo {
  setupDone: boolean;
  messName: string;
  timezone: string;
  user: User | null;
}

export interface MenuItem {
  name: string;
  /** Uncooked or cooked weight planned per person. Null when the kitchen doesn't weigh it. */
  grams: number | null;
}

export interface StudentMeal {
  id: number;
  date: string;
  type: MealType;
  menu: MenuItem[];
  serveAt: number;
  cutoffAt: number;
  /** null means the student has not answered. */
  eating: boolean | null;
}

export interface StudentMeals {
  today: string;
  meals: StudentMeal[];
}

export interface StudentStats {
  /** Closed meals in the last 30 days that this student could have answered. */
  recentMeals: number;
  recentAnswered: number;
  saidYes: number;
  skipped: number;
  /** Planned weight of the meals this student skipped in time. */
  notCookedKg: number;
}

export interface Forecast {
  expected: number;
  /** Recorded meals the estimate is based on. 0 means there is not enough history yet. */
  basedOnMeals: number;
  /** Share of students who didn't answer but are assumed to turn up, 0 to 1. */
  silentShowRate: number;
}

export interface MealLog {
  headcount: number;
  plateKg: number;
  prepKg: number;
  leftoverKg: number;
}

export interface AdminMeal {
  id: number;
  date: string;
  type: MealType;
  menu: MenuItem[];
  serveAt: number;
  cutoffAt: number;
  students: number;
  yes: number;
  no: number;
  forecast: Forecast;
  log: MealLog | null;
}

export interface AdminMeals {
  today: string;
  meals: AdminMeal[];
}

export interface HistoryMeal {
  date: string;
  type: MealType;
  students: number;
  headcount: number;
  forecast: number;
  plateKg: number;
  prepKg: number;
  leftoverKg: number;
}

/** Weekday 0 is Sunday, matching Date.getUTCDay(). */
export interface WeeklyMenuSlot {
  weekday: number;
  type: MealType;
  items: MenuItem[];
}

export interface MealTiming {
  /** HH:MM, 24 hour, in the mess timezone. */
  serve: string;
  /** How long before serving answers close. */
  cutoffHours: number;
}

export interface MessSettings {
  messName: string;
  timezone: string;
  joinCode: string;
  timings: Record<MealType, MealTiming>;
}

export interface Person extends User {
  active: boolean;
  createdAt: number;
}
