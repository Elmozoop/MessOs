/**
 * Fills an empty database with an invented hostel: 120 students and four weeks of meals.
 * For demos and development only. Every login uses DEMO_PASSWORD.
 */
import { hashPassword } from './auth';
import { openDb } from './db';
import { forecastAttendance, type RecordedMeal } from './forecast';
import { defaultSettings, ensureMeals, readMeals, writeSettings, writeWeeklyMenu } from './store';
import { addDays, localDate, weekdayOf } from './time';
import { SAMPLE_MENU } from '../src/lib/sampleMenu';

const DEMO_PASSWORD = 'demo-mess-2026';
const DEMO_DB = 'file:data/demo.db';
const STUDENTS = 120;
const DAYS = 28;

const db = await openDb(DEMO_DB);
const existing = await db.execute('SELECT COUNT(*) AS n FROM users');
if (Number(existing.rows[0].n) > 0) {
  console.error('data/demo.db already has data. Delete that file to create the demo again.');
  process.exit(1);
}

// Small seeded generator, so the demo looks the same every time.
let seed = 7;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const around = (value: number, spread: number) => value * (1 + (random() - 0.5) * spread);
const tenth = (value: number) => Math.round(value * 10) / 10;

const now = Date.now();
const settings = { ...defaultSettings('Demo Hostel Mess'), joinCode: 'DEMO2026' };
const today = localDate(now, settings.timezone);
const start = addDays(today, -DAYS);
const createdAt = now - (DAYS + 3) * 86_400_000;
await writeSettings(db, settings);

const passwordHash = await hashPassword(DEMO_PASSWORD);
const FIRST = ['Asha', 'Ravi', 'Meera', 'Karan', 'Divya', 'Arjun', 'Nisha', 'Imran', 'Sara', 'Dev'];
const LAST = ['Rao', 'Singh', 'Iyer', 'Khan', 'Das', 'Patel', 'Nair', 'Gupta', 'Bose', 'Joshi'];
const people = [
  ['Demo Staff', 'staff@demo.test', '', 'admin'],
  ...Array.from({ length: STUDENTS }, (_, i) => [
    `${FIRST[i % 10]} ${LAST[(i + Math.floor(i / 10)) % 10]}`,
    `student${i + 1}@demo.test`,
    `${'ABC'[i % 3]}-${101 + Math.floor(i / 3)}`,
    'student',
  ]),
];
await db.batch(
  people.map(([name, email, room, role]) => ({
    sql: `INSERT INTO users (name, email, room, password_hash, role, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [name, email, room, passwordHash, role, createdAt],
  })),
  'write'
);
const { rows: users } = await db.execute(`SELECT id FROM users WHERE role = 'student' ORDER BY id`);

await writeWeeklyMenu(db, SAMPLE_MENU, settings, now);
for (let date = start; date < today; date = addDays(date, DAYS / 4)) await ensureMeals(db, date);

const history: RecordedMeal[] = [];
for (const meal of await readMeals(db, settings, start, addDays(today, 1))) {
  const weekend = [0, 6].includes(weekdayOf(meal.date));
  const eats = (weekend ? 0.55 : 0.82) - (meal.type === 'breakfast' ? 0.18 : 0);
  const closed = meal.cutoffAt <= now;
  let yes = 0;
  let no = 0;
  let served = 0;
  const answers = [];
  for (const { id } of users) {
    const eating = random() < eats;
    const answered = random() < (closed ? 0.72 : 0.4);
    if (answered) {
      if (eating) yes++;
      else no++;
      answers.push({
        sql: 'INSERT INTO responses (meal_id, user_id, eating, updated_at) VALUES (?, ?, ?, ?)',
        args: [meal.id, Number(id), eating ? 1 : 0, meal.cutoffAt - 3_600_000],
      });
    }
    if (eating ? random() < 0.97 : !answered && random() < 0.1) served++;
  }
  if (meal.date < today) {
    const counts = { date: meal.date, type: meal.type, students: STUDENTS, yes, no };
    const { expected } = forecastAttendance(counts, history);
    history.push({ ...counts, headcount: served });
    const spare = Math.max(0, expected - served);
    answers.push({
      sql: `UPDATE meals SET headcount = ?, students = ?, yes = ?, no = ?, forecast = ?,
              plate_kg = ?, prep_kg = ?, leftover_kg = ? WHERE id = ?`,
      args: [
        served,
        STUDENTS,
        yes,
        no,
        expected,
        tenth(around(served * 0.045, 0.5)),
        tenth(around(served * 0.025, 0.3)),
        tenth(spare * 0.4 + around(1, 1)),
        meal.id,
      ],
    });
  }
  await db.batch(answers, 'write');
}

db.close();
console.log(`Demo database ready. Start it with: npm run demo
  Staff:   staff@demo.test
  Student: student1@demo.test
  Password for both: ${DEMO_PASSWORD}`);
