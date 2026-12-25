import { newCode } from './auth';
import { text } from './db';
import { addDays, localDate, weekdayOf, zonedTime } from './time';
import { MEAL_TYPES } from '../src/types/api';

import type { Db } from './db';
import type { RecordedMeal } from './forecast';
import type { MealLog, MealType, MenuItem, MessSettings, WeeklyMenuSlot } from '../src/types/api';

/** Students can answer for today and the six days after it. */
export const DAYS_AHEAD = 6;

const HOUR_MS = 3_600_000;

export interface MealRow {
  id: number;
  date: string;
  type: MealType;
  menu: MenuItem[];
  serveAt: number;
  cutoffAt: number;
  log: MealLog | null;
  frozen: { students: number; yes: number; no: number; forecast: number } | null;
}

export async function readKv(db: Db, key: string): Promise<string | null> {
  const { rows } = await db.execute({ sql: 'SELECT value FROM kv WHERE key = ?', args: [key] });
  return rows.length ? text(rows[0].value) : null;
}

export async function writeKv(db: Db, key: string, value: string): Promise<void> {
  await db.execute({
    sql: `INSERT INTO kv (key, value) VALUES (?, ?)
          ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    args: [key, value],
  });
}

export function defaultSettings(messName: string): MessSettings {
  return {
    messName,
    timezone: 'Asia/Kolkata',
    joinCode: newCode(),
    timings: {
      breakfast: { serve: '07:30', cutoffHours: 10 },
      lunch: { serve: '12:30', cutoffHours: 4 },
      dinner: { serve: '19:30', cutoffHours: 4 },
    },
  };
}

export async function readSettings(db: Db): Promise<MessSettings | null> {
  const value = await readKv(db, 'settings');
  return value ? (JSON.parse(value) as MessSettings) : null;
}

export const writeSettings = (db: Db, settings: MessSettings) =>
  writeKv(db, 'settings', JSON.stringify(settings));

/**
 * Proves the person creating the first staff account runs the server: they either set
 * SETUP_CODE or can read the generated code in the server log.
 */
export async function setupCode(db: Db): Promise<string> {
  if (process.env.SETUP_CODE) return process.env.SETUP_CODE.toUpperCase();
  await db.execute({
    sql: `INSERT OR IGNORE INTO kv (key, value) VALUES ('setup_code', ?)`,
    args: [newCode()],
  });
  return (await readKv(db, 'setup_code'))!;
}

export async function readWeeklyMenu(db: Db): Promise<WeeklyMenuSlot[]> {
  const { rows } = await db.execute('SELECT weekday, type, items FROM weekly_menu');
  const saved = new Map(rows.map(r => [`${Number(r.weekday)}-${text(r.type)}`, text(r.items)]));
  return [0, 1, 2, 3, 4, 5, 6].flatMap(weekday =>
    MEAL_TYPES.map(type => ({
      weekday,
      type,
      items: JSON.parse(saved.get(`${weekday}-${type}`) ?? '[]') as MenuItem[],
    }))
  );
}

/** Creates the rows for the coming week from the weekly menu. Existing meals are left alone. */
export async function ensureMeals(db: Db, today: string): Promise<void> {
  const last = addDays(today, DAYS_AHEAD);
  const { rows } = await db.execute({
    sql: 'SELECT COUNT(*) AS n FROM meals WHERE date BETWEEN ? AND ?',
    args: [today, last],
  });
  if (Number(rows[0].n) === (DAYS_AHEAD + 1) * MEAL_TYPES.length) return;

  const weekly = await readWeeklyMenu(db);
  const inserts = [];
  for (let day = 0; day <= DAYS_AHEAD; day++) {
    const date = addDays(today, day);
    for (const slot of weekly.filter(s => s.weekday === weekdayOf(date))) {
      inserts.push({
        sql: 'INSERT OR IGNORE INTO meals (date, type, menu) VALUES (?, ?, ?)',
        args: [date, slot.type, JSON.stringify(slot.items)],
      });
    }
  }
  await db.batch(inserts, 'write');
}

/**
 * Saves the weekly menu and applies it to meals that haven't been served.
 * Clearing a slot hides the meal but keeps its answers in case the slot is refilled.
 */
export async function writeWeeklyMenu(
  db: Db,
  slots: WeeklyMenuSlot[],
  settings: MessSettings,
  now: number
): Promise<void> {
  const today = localDate(now, settings.timezone);
  await ensureMeals(db, today);
  const statements = slots.map(slot => ({
    sql: `INSERT INTO weekly_menu (weekday, type, items) VALUES (?, ?, ?)
          ON CONFLICT (weekday, type) DO UPDATE SET items = excluded.items`,
    args: [slot.weekday, slot.type as string, JSON.stringify(slot.items)] as (string | number)[],
  }));
  for (let day = 0; day <= DAYS_AHEAD; day++) {
    const date = addDays(today, day);
    for (const slot of slots.filter(s => s.weekday === weekdayOf(date))) {
      if (zonedTime(date, settings.timings[slot.type].serve, settings.timezone) <= now) continue;
      statements.push({
        sql: 'UPDATE meals SET menu = ? WHERE date = ? AND type = ?',
        args: [JSON.stringify(slot.items), date, slot.type],
      });
    }
  }
  await db.batch(statements, 'write');
}

/** Meals the mess actually serves in a date range, oldest first. */
export async function readMeals(
  db: Db,
  settings: MessSettings,
  from: string,
  to: string
): Promise<MealRow[]> {
  const { rows } = await db.execute({
    sql: `SELECT * FROM meals WHERE date BETWEEN ? AND ? AND menu <> '[]'`,
    args: [from, to],
  });
  return rows
    .map(row => {
      const type = row.type as MealType;
      const date = text(row.date);
      const timing = settings.timings[type];
      const serveAt = zonedTime(date, timing.serve, settings.timezone);
      const recorded = row.headcount !== null;
      return {
        id: Number(row.id),
        date,
        type,
        menu: JSON.parse(text(row.menu)) as MenuItem[],
        serveAt,
        cutoffAt: serveAt - timing.cutoffHours * HOUR_MS,
        log: recorded
          ? {
              headcount: Number(row.headcount),
              plateKg: Number(row.plate_kg),
              prepKg: Number(row.prep_kg),
              leftoverKg: Number(row.leftover_kg),
            }
          : null,
        frozen: recorded
          ? {
              students: Number(row.students),
              yes: Number(row.yes),
              no: Number(row.no),
              forecast: Number(row.forecast),
            }
          : null,
      };
    })
    .sort((a, b) => a.serveAt - b.serveAt);
}

export const toRecorded = (meals: MealRow[]): RecordedMeal[] =>
  meals.flatMap(meal =>
    meal.frozen && meal.log
      ? [{ date: meal.date, type: meal.type, ...meal.frozen, headcount: meal.log.headcount }]
      : []
  );

/** Yes/no totals per meal, counting active students only. */
export async function readTallies(
  db: Db,
  from: string,
  to: string
): Promise<Map<number, { yes: number; no: number }>> {
  const { rows } = await db.execute({
    sql: `SELECT r.meal_id, SUM(r.eating) AS yes, SUM(1 - r.eating) AS no
          FROM responses r
          JOIN meals m ON m.id = r.meal_id
          JOIN users u ON u.id = r.user_id AND u.active = 1 AND u.role = 'student'
          WHERE m.date BETWEEN ? AND ?
          GROUP BY r.meal_id`,
    args: [from, to],
  });
  return new Map(rows.map(r => [Number(r.meal_id), { yes: Number(r.yes), no: Number(r.no) }]));
}

export async function readStudentJoinTimes(db: Db): Promise<number[]> {
  const { rows } = await db.execute(
    `SELECT created_at FROM users WHERE role = 'student' AND active = 1`
  );
  return rows.map(r => Number(r.created_at));
}
