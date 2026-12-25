import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from './app';
import { openDb, type Db } from './db';
import { forecastAttendance, type RecordedMeal } from './forecast';
import { setupCode } from './store';
import { localDate, zonedTime } from './time';

import type {
  AdminMeal,
  AdminMeals,
  HistoryMeal,
  MessSettings,
  Person,
  SessionInfo,
  StudentMeals,
  StudentStats,
  WeeklyMenuSlot,
} from '../src/types/api';

const IST = 'Asia/Kolkata';
const HOUR = 3_600_000;
const at = (date: string, time: string) => zonedTime(date, time, IST);

let dir: string;
let db: Db;
let clock: number;
let app: ReturnType<typeof createApp>;

class Browser {
  cookie = '';

  async send(method: string, path: string, body?: unknown) {
    const res = await app.request(`/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', cookie: this.cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    return { status: res.status, body: (await res.json()) as unknown };
  }

  async get<T>(path: string): Promise<T> {
    const res = await this.send('GET', path);
    expect(res.status).toBe(200);
    return res.body as T;
  }
}

const everyDay: WeeklyMenuSlot[] = [0, 1, 2, 3, 4, 5, 6].flatMap(weekday => [
  { weekday, type: 'lunch' as const, items: [{ name: 'Rice', grams: 200 }] },
  {
    weekday,
    type: 'dinner' as const,
    items: [
      { name: 'Dal', grams: 150 },
      { name: 'Pickle', grams: null },
    ],
  },
]);

async function setUpMess(): Promise<Browser> {
  const staff = new Browser();
  const res = await staff.send('POST', '/setup', {
    code: await setupCode(db),
    messName: 'Block A Mess',
    name: 'Staff',
    email: 'staff@example.test',
    password: 'staff-pass-1',
  });
  expect(res.status).toBe(200);
  expect((await staff.send('PUT', '/admin/menu', everyDay)).status).toBe(200);
  return staff;
}

async function joinMess(staff: Browser, name: string): Promise<Browser> {
  const { joinCode } = await staff.get<MessSettings>('/admin/settings');
  const student = new Browser();
  const res = await student.send('POST', '/register', {
    joinCode,
    name,
    email: `${name}@example.test`,
    room: 'A-1',
    password: 'student-pass-1',
  });
  expect(res.status).toBe(200);
  return student;
}

async function mealOf(browser: Browser, date: string, type: string) {
  const { meals } = await browser.get<StudentMeals>('/student/meals');
  return meals.find(m => m.date === date && m.type === type)!;
}

async function adminMealOf(staff: Browser, date: string, type: string): Promise<AdminMeal> {
  const { meals } = await staff.get<AdminMeals>('/admin/meals');
  return meals.find(m => m.date === date && m.type === type)!;
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'mess-'));
  db = await openDb(`file:${join(dir, 'test.db')}`);
  clock = at('2026-03-02', '06:00'); // a Monday
  app = createApp({ db, now: () => clock });
});

afterEach(() => {
  db.close();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows can hold the closed file briefly; the OS clears its temp folder.
  }
});

describe('time', () => {
  it('converts wall clock time in both directions', () => {
    expect(at('2026-03-02', '06:00')).toBe(Date.UTC(2026, 2, 2, 0, 30));
    expect(localDate(Date.UTC(2026, 2, 1, 19, 0), IST)).toBe('2026-03-02');
  });

  it('handles daylight saving changes', () => {
    expect(zonedTime('2026-03-29', '12:00', 'Europe/London')).toBe(Date.UTC(2026, 2, 29, 11));
    expect(zonedTime('2026-03-28', '12:00', 'Europe/London')).toBe(Date.UTC(2026, 2, 28, 12));
  });
});

describe('forecast', () => {
  const target = { date: '2026-03-12', type: 'lunch' as const, students: 100, yes: 40, no: 20 };
  const past = (date: string, headcount: number): RecordedMeal => ({
    ...target,
    date,
    headcount,
  });

  it('assumes everyone who has not declined will eat until there is history', () => {
    const result = forecastAttendance(target, [past('2026-03-10', 60), past('2026-03-11', 60)]);
    expect(result).toEqual({ expected: 80, basedOnMeals: 0, silentShowRate: 1 });
  });

  it('learns how many silent students turn up', () => {
    const history = ['2026-03-09', '2026-03-10', '2026-03-11'].map(d => past(d, 60));
    expect(forecastAttendance(target, history)).toEqual({
      expected: 60,
      basedOnMeals: 3,
      silentShowRate: 0.5,
    });
  });

  it('prefers weekday history for a weekday and ignores later or other meals', () => {
    const history = [
      ...['2026-03-09', '2026-03-10', '2026-03-11'].map(d => past(d, 60)),
      ...['2026-03-01', '2026-03-07', '2026-03-08'].map(d => past(d, 40)),
      past('2026-03-13', 80),
      { ...past('2026-03-10', 80), type: 'dinner' as const },
    ];
    expect(forecastAttendance(target, history).expected).toBe(60);
  });

  it('never goes below the people who said yes', () => {
    const history = ['2026-03-09', '2026-03-10', '2026-03-11'].map(d => past(d, 10));
    expect(forecastAttendance(target, history).expected).toBe(40);
  });
});

describe('accounts', () => {
  it('needs the setup code, and only runs setup once', async () => {
    const intruder = new Browser();
    const attempt = {
      code: 'WRONG',
      messName: 'x',
      name: 'x',
      email: 'x@example.test',
      password: 'long-enough',
    };
    expect((await intruder.send('POST', '/setup', attempt)).status).toBe(403);
    await setUpMess();
    const code = await setupCode(db);
    expect((await intruder.send('POST', '/setup', { ...attempt, code })).status).toBe(409);
  });

  it('registers with the join code and logs in and out', async () => {
    const staff = await setUpMess();
    const student = await joinMess(staff, 'asha');
    expect((await student.get<SessionInfo>('/session')).user?.role).toBe('student');

    const wrongCode = await new Browser().send('POST', '/register', {
      joinCode: 'NOPE',
      name: 'x',
      email: 'x@example.test',
      room: '',
      password: 'long-enough',
    });
    expect(wrongCode.status).toBe(403);

    await student.send('POST', '/logout');
    expect((await student.send('GET', '/student/meals')).status).toBe(401);
    const login = { email: 'ASHA@example.test', password: 'student-pass-1' };
    expect((await student.send('POST', '/login', login)).status).toBe(200);
    expect((await student.send('GET', '/student/meals')).status).toBe(200);
  });

  it('blocks password guessing', async () => {
    await setUpMess();
    const browser = new Browser();
    const guess = { email: 'staff@example.test', password: 'wrong' };
    for (let i = 0; i < 10; i++) {
      expect((await browser.send('POST', '/login', guess)).status).toBe(401);
    }
    const correct = { ...guess, password: 'staff-pass-1' };
    expect((await browser.send('POST', '/login', correct)).status).toBe(429);
    clock += 16 * 60_000;
    expect((await browser.send('POST', '/login', correct)).status).toBe(200);
  });

  it('keeps students out of every staff route', async () => {
    const student = await joinMess(await setUpMess(), 'asha');
    for (const [method, path] of [
      ['GET', '/admin/meals'],
      ['PUT', '/admin/meals/1/log'],
      ['GET', '/admin/history'],
      ['PUT', '/admin/menu'],
      ['GET', '/admin/settings'],
      ['PUT', '/admin/settings'],
      ['POST', '/admin/settings/join-code'],
      ['GET', '/admin/people'],
      ['PATCH', '/admin/people/1'],
      ['POST', '/admin/people/1/reset-password'],
    ]) {
      const body = method === 'GET' ? undefined : {};
      expect((await student.send(method, path, body)).status, path).toBe(403);
    }
  });

  it('rejects requests that are not JSON', async () => {
    await setUpMess();
    const res = await app.request('/api/login', { method: 'POST', body: 'email=a' });
    expect(res.status).toBe(400);
  });

  it('turns accounts off, resets passwords, and protects your own access', async () => {
    const staff = await setUpMess();
    const student = await joinMess(staff, 'asha');
    const people = await staff.get<Person[]>('/admin/people');
    const id = people.find(p => p.name === 'asha')!.id;
    const own = people.find(p => p.role === 'admin')!.id;

    expect((await staff.send('PATCH', `/admin/people/${own}`, { active: false })).status).toBe(409);

    const reset = await staff.send('POST', `/admin/people/${id}/reset-password`);
    const { temporaryPassword } = reset.body as { temporaryPassword: string };
    expect((await student.send('GET', '/student/meals')).status).toBe(401);
    const login = { email: 'asha@example.test', password: temporaryPassword };
    expect((await student.send('POST', '/login', login)).status).toBe(200);

    await staff.send('PATCH', `/admin/people/${id}`, { active: false });
    expect((await student.send('GET', '/student/meals')).status).toBe(401);
    expect((await student.send('POST', '/login', login)).status).toBe(403);
  });
});

describe('answers', () => {
  it('reach the kitchen, can be changed, and are never counted twice', async () => {
    const staff = await setUpMess();
    const asha = await joinMess(staff, 'asha');
    const ravi = await joinMess(staff, 'ravi');
    await joinMess(staff, 'silent');
    const { id } = await mealOf(asha, '2026-03-02', 'lunch');

    for (const eating of [true, false, true]) {
      await asha.send('PUT', `/student/meals/${id}/response`, { eating });
    }
    await ravi.send('PUT', `/student/meals/${id}/response`, { eating: false });

    let meal = await adminMealOf(staff, '2026-03-02', 'lunch');
    expect(meal).toMatchObject({ students: 3, yes: 1, no: 1, forecast: { expected: 2 } });

    await asha.send('PUT', `/student/meals/${id}/response`, { eating: null });
    meal = await adminMealOf(staff, '2026-03-02', 'lunch');
    expect(meal).toMatchObject({ yes: 0, no: 1 });
    expect((await mealOf(asha, '2026-03-02', 'lunch')).eating).toBeNull();
  });

  it('close at the deadline', async () => {
    const student = await joinMess(await setUpMess(), 'asha');
    const { id, cutoffAt } = await mealOf(student, '2026-03-02', 'lunch');
    expect(cutoffAt).toBe(at('2026-03-02', '08:30'));
    const answer = () => student.send('PUT', `/student/meals/${id}/response`, { eating: true });
    clock = cutoffAt - 1;
    expect((await answer()).status).toBe(200);
    clock = cutoffAt;
    expect((await answer()).status).toBe(409);
  });

  it('are summarised for the student', async () => {
    const student = await joinMess(await setUpMess(), 'asha');
    const lunch = await mealOf(student, '2026-03-02', 'lunch');
    await student.send('PUT', `/student/meals/${lunch.id}/response`, { eating: false });
    clock = at('2026-03-02', '23:00');
    expect(await student.get<StudentStats>('/student/stats')).toEqual({
      recentMeals: 2,
      recentAnswered: 1,
      saidYes: 0,
      skipped: 1,
      notCookedKg: 0.2,
    });
  });
});

describe('kitchen', () => {
  const log = { headcount: 2, plateKg: 1.5, prepKg: 0.5, leftoverKg: 0 };

  it('records a served meal and freezes the forecast it was judged against', async () => {
    const staff = await setUpMess();
    await joinMess(staff, 'asha');
    await joinMess(staff, 'ravi');
    const meal = await adminMealOf(staff, '2026-03-02', 'lunch');
    const record = (body: object) => staff.send('PUT', `/admin/meals/${meal.id}/log`, body);

    expect((await record(log)).status).toBe(409);
    clock = meal.serveAt + HOUR;
    expect((await record({ ...log, headcount: -1 })).status).toBe(400);
    expect((await record(log)).status).toBe(200);

    const ravi = (await staff.get<Person[]>('/admin/people')).find(p => p.name === 'ravi')!;
    await staff.send('PATCH', `/admin/people/${ravi.id}`, { active: false });
    expect((await record({ ...log, headcount: 1 })).status).toBe(200);

    expect(await staff.get<HistoryMeal[]>('/admin/history')).toEqual([
      {
        date: '2026-03-02',
        type: 'lunch',
        students: 2,
        forecast: 2,
        ...log,
        headcount: 1,
      },
    ]);
  });

  it('applies menu changes to meals still to come, keeping past menus and answers', async () => {
    const staff = await setUpMess();
    const asha = await joinMess(staff, 'asha');
    const dinner = await mealOf(asha, '2026-03-02', 'dinner');
    await asha.send('PUT', `/student/meals/${dinner.id}/response`, { eating: true });
    clock = at('2026-03-02', '13:00');

    const items = [{ name: 'Biryani', grams: 300 }];
    const monday = (dinnerItems: typeof items) => [
      { weekday: 1, type: 'lunch', items },
      { weekday: 1, type: 'dinner', items: dinnerItems },
    ];
    await staff.send('PUT', '/admin/menu', monday([]));
    expect(await mealOf(asha, '2026-03-02', 'dinner')).toBeUndefined();
    expect((await mealOf(asha, '2026-03-02', 'lunch')).menu[0].name).toBe('Rice');

    await staff.send('PUT', '/admin/menu', monday(items));
    expect(await mealOf(asha, '2026-03-02', 'dinner')).toMatchObject({ menu: items, eating: true });
  });

  it('moves deadlines when serving times change', async () => {
    const staff = await setUpMess();
    const settings = await staff.get<MessSettings>('/admin/settings');
    settings.timings.lunch = { serve: '13:00', cutoffHours: 2.5 };
    expect((await staff.send('PUT', '/admin/settings', settings)).status).toBe(200);
    const meal = await adminMealOf(staff, '2026-03-02', 'lunch');
    expect(meal.cutoffAt).toBe(at('2026-03-02', '10:30'));
    const invalid = { ...settings, timezone: 'Mars/Base' };
    expect((await staff.send('PUT', '/admin/settings', invalid)).status).toBe(400);
  });
});
