import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';

import { hashPassword, hashToken, LoginThrottle, newCode, newToken, verifyPassword } from './auth';
import { text } from './db';
import { forecastAttendance, HISTORY_DAYS } from './forecast';
import {
  DAYS_AHEAD,
  defaultSettings,
  ensureMeals,
  readMeals,
  readSettings,
  readStudentJoinTimes,
  readTallies,
  readWeeklyMenu,
  setupCode,
  toRecorded,
  writeSettings,
  writeWeeklyMenu,
} from './store';
import { addDays, isTimezone, localDate } from './time';
import { MEAL_TYPES } from '../src/types/api';

import type { Db } from './db';
import type { MealRow } from './store';
import type {
  AdminMeal,
  AdminMeals,
  HistoryMeal,
  MessSettings,
  Person,
  SessionInfo,
  StudentMeals,
  StudentStats,
  User,
} from '../src/types/api';
import type { Row } from '@libsql/client';

interface Env {
  Variables: { user: User; settings: MessSettings };
}

interface AppOptions {
  db: Db;
  now?: () => number;
}

const SESSION_COOKIE = 'mess_session';
const SESSION_MS = 30 * 86_400_000;
const LOG_DAYS_BACK = 7;
const STATS_DAYS = 30;
// Checked when an email is unknown, so a miss takes as long as a wrong password.
const DUMMY_HASH = `${'0'.repeat(32)}:${'0'.repeat(128)}`;

const name = z.string().trim().min(1, 'Enter a name.').max(80);
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(200)
  .pipe(z.email('Enter a valid email address.'));
const password = z.string().min(8, 'Use at least 8 characters for the password.').max(200);
const mealType = z.enum(MEAL_TYPES);
const kg = z.number().min(0, 'Weights can’t be negative.').max(10_000);

const setupBody = z.object({ code: z.string(), messName: name, name, email, password });
const registerBody = z.object({
  joinCode: z.string(),
  name,
  email,
  room: z.string().trim().max(40),
  password,
});
const loginBody = z.object({ email, password: z.string().max(200) });
const passwordBody = z.object({ current: z.string().max(200), next: password });
const responseBody = z.object({ eating: z.boolean().nullable() });
const logBody = z.object({
  headcount: z.number().int('Enter a whole number of people.').min(0).max(100_000),
  plateKg: kg,
  prepKg: kg,
  leftoverKg: kg,
});
const menuBody = z.array(
  z.object({
    weekday: z.number().int().min(0).max(6),
    type: mealType,
    items: z
      .array(
        z.object({
          name: z.string().trim().min(1, 'Every dish needs a name.').max(60),
          grams: z.number().positive('Portions must be more than 0 g.').max(5000).nullable(),
        })
      )
      .max(20),
  })
);
const timing = z.object({
  serve: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a serving time.'),
  cutoffHours: z.number().min(0, 'The deadline can’t be after serving.').max(72),
});
const settingsBody = z.object({
  messName: name,
  timezone: z.string().refine(isTimezone, 'Choose a valid timezone.'),
  timings: z.object({ breakfast: timing, lunch: timing, dinner: timing }),
});
const personBody = z.object({
  active: z.boolean().optional(),
  role: z.enum(['student', 'admin']).optional(),
});

function fail(status: 400 | 401 | 403 | 404 | 409 | 429, message: string): never {
  throw new HTTPException(status, { message });
}

async function readBody<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  // Requiring JSON means a form on another site can't submit here without a CORS preflight.
  if (!c.req.header('content-type')?.startsWith('application/json')) fail(400, 'Send JSON.');
  const result = schema.safeParse(await c.req.json().catch(() => undefined));
  if (!result.success) fail(400, result.error.issues[0].message);
  return result.data;
}

const toUser = (row: Row): User => ({
  id: Number(row.id),
  name: text(row.name),
  email: text(row.email),
  room: text(row.room),
  role: row.role as User['role'],
});

const isDuplicate = (error: unknown) =>
  error instanceof Error && error.message.includes('UNIQUE constraint failed');

export function createApp({ db, now = Date.now }: AppOptions) {
  const app = new Hono<Env>().basePath('/api');
  const throttle = new LoginThrottle();

  async function startSession(c: Context, userId: number): Promise<void> {
    const token = newToken();
    const expiresAt = now() + SESSION_MS;
    await db.batch(
      [
        { sql: 'DELETE FROM sessions WHERE expires_at <= ?', args: [now()] },
        {
          sql: 'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
          args: [hashToken(token), userId, expiresAt],
        },
      ],
      'write'
    );
    const secure = c.req.header('x-forwarded-proto') === 'https' || c.req.url.startsWith('https:');
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure,
      path: '/',
      maxAge: SESSION_MS / 1000,
    });
  }

  async function currentUser(c: Context): Promise<User | null> {
    const token = getCookie(c, SESSION_COOKIE);
    if (!token) return null;
    const { rows } = await db.execute({
      sql: `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`,
      args: [hashToken(token), now()],
    });
    return rows.length ? toUser(rows[0]) : null;
  }

  async function findMeal(settings: MessSettings, id: string): Promise<MealRow> {
    const { rows } = await db.execute({
      sql: 'SELECT date FROM meals WHERE id = ?',
      args: [Number(id) || 0],
    });
    if (!rows.length) fail(404, 'That meal doesn’t exist.');
    const date = text(rows[0].date);
    const meal = (await readMeals(db, settings, date, date)).find(m => m.id === Number(id));
    return meal ?? fail(404, 'That meal is no longer on the menu.');
  }

  /** Adds tallies and a forecast. Recorded meals keep the numbers frozen at recording time. */
  async function describeMeals(
    settings: MessSettings,
    from: string,
    to: string
  ): Promise<AdminMeal[]> {
    const [all, tallies, joined] = await Promise.all([
      readMeals(db, settings, addDays(from, -HISTORY_DAYS), to),
      readTallies(db, from, to),
      readStudentJoinTimes(db),
    ]);
    const history = toRecorded(all);
    return all
      .filter(meal => meal.date >= from)
      .map(({ frozen, ...meal }) => {
        const live = tallies.get(meal.id) ?? { yes: 0, no: 0 };
        const counts = frozen ?? {
          ...live,
          students: joined.filter(at => at <= meal.cutoffAt).length,
        };
        const { students, yes, no } = counts;
        const forecast = forecastAttendance({ ...meal, students, yes, no }, history);
        if (frozen) forecast.expected = frozen.forecast;
        return { ...meal, students, yes, no, forecast };
      });
  }

  app.use(bodyLimit({ maxSize: 256 * 1024 }));

  app.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    console.error(error);
    return c.json({ error: 'Something went wrong on the server. Try again.' }, 500);
  });
  app.notFound(c => c.json({ error: 'Not found.' }, 404));

  // ── Open to everyone ──────────────────────────────────────────

  app.get('/session', async c => {
    const settings = await readSettings(db);
    const info: SessionInfo = {
      setupDone: settings !== null,
      messName: settings?.messName ?? 'Smart Mess',
      timezone: settings?.timezone ?? 'Asia/Kolkata',
      user: settings ? await currentUser(c) : null,
    };
    return c.json(info);
  });

  app.post('/setup', async c => {
    const body = await readBody(c, setupBody);
    if (await readSettings(db)) fail(409, 'This mess is already set up. Log in instead.');
    if (throttle.isBlocked('setup', now())) fail(429, 'Too many wrong codes. Wait 15 minutes.');
    if (body.code.trim().toUpperCase() !== (await setupCode(db))) {
      throttle.fail('setup', now());
      fail(403, 'That setup code is wrong. Copy it from the server log.');
    }
    const settings = JSON.stringify(defaultSettings(body.messName));
    const passwordHash = await hashPassword(body.password);
    const [created] = await db.batch(
      [
        {
          sql: `INSERT INTO users (name, email, password_hash, role, created_at)
                SELECT ?, ?, ?, 'admin', ? WHERE NOT EXISTS (SELECT 1 FROM users)`,
          args: [body.name, body.email, passwordHash, now()],
        },
        {
          sql: `INSERT OR IGNORE INTO kv (key, value) VALUES ('settings', ?)`,
          args: [settings],
        },
      ],
      'write'
    );
    if (!created.rowsAffected) fail(409, 'This mess is already set up. Log in instead.');
    await startSession(c, Number(created.lastInsertRowid));
    return c.json({ ok: true });
  });

  app.post('/register', async c => {
    const body = await readBody(c, registerBody);
    const settings = await readSettings(db);
    if (!settings) fail(409, 'This mess isn’t set up yet.');
    if (body.joinCode.trim().toUpperCase() !== settings.joinCode) {
      fail(403, 'That join code is wrong. Ask your mess office for the current one.');
    }
    const passwordHash = await hashPassword(body.password);
    const created = await db
      .execute({
        sql: `INSERT INTO users (name, email, room, password_hash, role, created_at)
              VALUES (?, ?, ?, ?, 'student', ?)`,
        args: [body.name, body.email, body.room, passwordHash, now()],
      })
      .catch((error: unknown) => {
        if (isDuplicate(error)) fail(409, 'That email already has an account. Log in instead.');
        throw error;
      });
    await startSession(c, Number(created.lastInsertRowid));
    return c.json({ ok: true });
  });

  app.post('/login', async c => {
    const body = await readBody(c, loginBody);
    if (throttle.isBlocked(body.email, now())) {
      fail(429, 'Too many wrong passwords. Wait 15 minutes and try again.');
    }
    const { rows } = await db.execute({
      sql: 'SELECT id, password_hash, active FROM users WHERE email = ?',
      args: [body.email],
    });
    const stored = rows.length ? text(rows[0].password_hash) : DUMMY_HASH;
    if (!(await verifyPassword(body.password, stored)) || !rows.length) {
      throttle.fail(body.email, now());
      fail(401, 'Wrong email or password.');
    }
    if (!rows[0].active) fail(403, 'This account is turned off. Contact your mess office.');
    throttle.clear(body.email);
    await startSession(c, Number(rows[0].id));
    return c.json({ ok: true });
  });

  app.post('/logout', async c => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) {
      await db.execute({
        sql: 'DELETE FROM sessions WHERE token_hash = ?',
        args: [hashToken(token)],
      });
    }
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  // ── Everything below needs a login ────────────────────────────

  app.use(async (c, next) => {
    const user = await currentUser(c);
    if (!user) fail(401, 'Log in to continue.');
    c.set('user', user);
    c.set('settings', (await readSettings(db))!);
    await next();
  });

  app.put('/me/password', async c => {
    const body = await readBody(c, passwordBody);
    const { id } = c.get('user');
    const key = `password:${id}`;
    if (throttle.isBlocked(key, now())) fail(429, 'Too many wrong passwords. Wait 15 minutes.');
    const { rows } = await db.execute({
      sql: 'SELECT password_hash FROM users WHERE id = ?',
      args: [id],
    });
    if (!(await verifyPassword(body.current, text(rows[0].password_hash)))) {
      throttle.fail(key, now());
      fail(403, 'Your current password is wrong.');
    }
    await db.batch(
      [
        {
          sql: 'UPDATE users SET password_hash = ? WHERE id = ?',
          args: [await hashPassword(body.next), id],
        },
        { sql: 'DELETE FROM sessions WHERE user_id = ?', args: [id] },
      ],
      'write'
    );
    await startSession(c, id);
    return c.json({ ok: true });
  });

  // ── Students ──────────────────────────────────────────────────

  const student = new Hono<Env>();
  student.use(async (c, next) => {
    if (c.get('user').role !== 'student') fail(403, 'Only students can do this.');
    await next();
  });

  student.get('/meals', async c => {
    const settings = c.get('settings');
    const today = localDate(now(), settings.timezone);
    await ensureMeals(db, today);
    const [meals, answers] = await Promise.all([
      readMeals(db, settings, today, addDays(today, DAYS_AHEAD)),
      db.execute({
        sql: 'SELECT meal_id, eating FROM responses WHERE user_id = ?',
        args: [c.get('user').id],
      }),
    ]);
    const mine = new Map(answers.rows.map(r => [Number(r.meal_id), Boolean(r.eating)]));
    const result: StudentMeals = {
      today,
      meals: meals.map(({ id, date, type, menu, serveAt, cutoffAt }) => ({
        id,
        date,
        type,
        menu,
        serveAt,
        cutoffAt,
        eating: mine.get(id) ?? null,
      })),
    };
    return c.json(result);
  });

  student.put('/meals/:id/response', async c => {
    const { eating } = await readBody(c, responseBody);
    const meal = await findMeal(c.get('settings'), c.req.param('id'));
    if (meal.cutoffAt <= now()) {
      fail(409, 'Answers for this meal have closed. The kitchen is already working from them.');
    }
    const userId = c.get('user').id;
    await db.execute(
      eating === null
        ? {
            sql: 'DELETE FROM responses WHERE meal_id = ? AND user_id = ?',
            args: [meal.id, userId],
          }
        : {
            sql: `INSERT INTO responses (meal_id, user_id, eating, updated_at) VALUES (?, ?, ?, ?)
                  ON CONFLICT (meal_id, user_id)
                  DO UPDATE SET eating = excluded.eating, updated_at = excluded.updated_at`,
            args: [meal.id, userId, eating ? 1 : 0, now()],
          }
    );
    return c.json({ ok: true });
  });

  student.get('/stats', async c => {
    const settings = c.get('settings');
    const userId = c.get('user').id;
    const today = localDate(now(), settings.timezone);
    const [account, answers] = await Promise.all([
      db.execute({ sql: 'SELECT created_at FROM users WHERE id = ?', args: [userId] }),
      db.execute({
        sql: 'SELECT meal_id, eating FROM responses WHERE user_id = ?',
        args: [userId],
      }),
    ]);
    const joinedAt = Number(account.rows[0].created_at);
    const mine = new Map(answers.rows.map(r => [Number(r.meal_id), Boolean(r.eating)]));
    const closed = (
      await readMeals(db, settings, localDate(joinedAt, settings.timezone), addDays(today, 3))
    ).filter(meal => meal.cutoffAt <= now() && meal.cutoffAt >= joinedAt);
    const recent = closed.filter(meal => meal.date > addDays(today, -STATS_DAYS));
    const skipped = closed.filter(meal => mine.get(meal.id) === false);
    const grams = skipped.flatMap(m => m.menu).reduce((sum, item) => sum + (item.grams ?? 0), 0);
    const stats: StudentStats = {
      recentMeals: recent.length,
      recentAnswered: recent.filter(meal => mine.has(meal.id)).length,
      saidYes: closed.filter(meal => mine.get(meal.id) === true).length,
      skipped: skipped.length,
      notCookedKg: grams / 1000,
    };
    return c.json(stats);
  });

  // ── Mess staff ────────────────────────────────────────────────

  const admin = new Hono<Env>();
  admin.use(async (c, next) => {
    if (c.get('user').role !== 'admin') fail(403, 'Only mess staff can do this.');
    await next();
  });

  admin.get('/meals', async c => {
    const settings = c.get('settings');
    const today = localDate(now(), settings.timezone);
    await ensureMeals(db, today);
    const result: AdminMeals = {
      today,
      meals: await describeMeals(
        settings,
        addDays(today, -LOG_DAYS_BACK),
        addDays(today, DAYS_AHEAD)
      ),
    };
    return c.json(result);
  });

  admin.put('/meals/:id/log', async c => {
    const body = await readBody(c, logBody);
    const settings = c.get('settings');
    const meal = await findMeal(settings, c.req.param('id'));
    if (meal.serveAt > now()) fail(409, 'You can record this meal once serving starts.');
    const described = (await describeMeals(settings, meal.date, meal.date)).find(
      m => m.id === meal.id
    )!;
    await db.execute({
      sql: `UPDATE meals SET
              students = COALESCE(students, ?), yes = COALESCE(yes, ?), no = COALESCE(no, ?),
              forecast = COALESCE(forecast, ?),
              headcount = ?, plate_kg = ?, prep_kg = ?, leftover_kg = ?, logged_by = ?
            WHERE id = ?`,
      args: [
        described.students,
        described.yes,
        described.no,
        described.forecast.expected,
        body.headcount,
        body.plateKg,
        body.prepKg,
        body.leftoverKg,
        c.get('user').id,
        meal.id,
      ],
    });
    return c.json({ ok: true });
  });

  admin.get('/history', async c => {
    const settings = c.get('settings');
    const today = localDate(now(), settings.timezone);
    const days = Math.min(365, Math.max(1, Number(c.req.query('days')) || 28));
    const meals = await readMeals(db, settings, addDays(today, 1 - days), today);
    const result: HistoryMeal[] = meals.flatMap(({ date, type, frozen, log }) =>
      frozen && log
        ? [{ date, type, students: frozen.students, forecast: frozen.forecast, ...log }]
        : []
    );
    return c.json(result);
  });

  admin.get('/menu', async c => c.json(await readWeeklyMenu(db)));

  admin.put('/menu', async c => {
    const slots = await readBody(c, menuBody);
    await writeWeeklyMenu(db, slots, c.get('settings'), now());
    return c.json(await readWeeklyMenu(db));
  });

  admin.get('/settings', c => c.json(c.get('settings')));

  admin.put('/settings', async c => {
    const settings = { ...c.get('settings'), ...(await readBody(c, settingsBody)) };
    await writeSettings(db, settings);
    return c.json(settings);
  });

  admin.post('/settings/join-code', async c => {
    const settings = { ...c.get('settings'), joinCode: newCode() };
    await writeSettings(db, settings);
    return c.json(settings);
  });

  admin.get('/people', async c => {
    const { rows } = await db.execute('SELECT * FROM users ORDER BY name COLLATE NOCASE');
    const people: Person[] = rows.map(row => ({
      ...toUser(row),
      active: Boolean(row.active),
      createdAt: Number(row.created_at),
    }));
    return c.json(people);
  });

  /** Staff can't lock themselves out, which also guarantees one admin always remains. */
  function otherPersonId(c: Context<Env>): number {
    const id = Number(c.req.param('id'));
    if (id === c.get('user').id) fail(409, 'You can’t change your own access.');
    return id;
  }

  admin.patch('/people/:id', async c => {
    const id = otherPersonId(c);
    const { active, role } = await readBody(c, personBody);
    const [updated] = await db.batch(
      [
        {
          sql: 'UPDATE users SET active = COALESCE(?, active), role = COALESCE(?, role) WHERE id = ?',
          args: [active === undefined ? null : Number(active), role ?? null, id],
        },
        {
          sql: `DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE id = ? AND active = 0)`,
          args: [id],
        },
      ],
      'write'
    );
    if (!updated.rowsAffected) fail(404, 'That person doesn’t exist.');
    return c.json({ ok: true });
  });

  admin.post('/people/:id/reset-password', async c => {
    const id = otherPersonId(c);
    const temporaryPassword = newCode(10);
    const [updated] = await db.batch(
      [
        {
          sql: 'UPDATE users SET password_hash = ? WHERE id = ?',
          args: [await hashPassword(temporaryPassword), id],
        },
        { sql: 'DELETE FROM sessions WHERE user_id = ?', args: [id] },
      ],
      'write'
    );
    if (!updated.rowsAffected) fail(404, 'That person doesn’t exist.');
    return c.json({ temporaryPassword });
  });

  app.route('/student', student);
  app.route('/admin', admin);
  return app;
}
