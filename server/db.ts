import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createClient, type Client, type Value } from '@libsql/client';

export type Db = Client;

/** Reads a TEXT column, failing loudly if the schema and the code disagree. */
export function text(value: Value): string {
  if (typeof value !== 'string') throw new Error(`Expected text, got ${typeof value}`);
  return value;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    room TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('student', 'admin')),
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS weekly_menu (
    weekday INTEGER NOT NULL,
    type TEXT NOT NULL,
    items TEXT NOT NULL,
    PRIMARY KEY (weekday, type)
  )`,
  // students/yes/no/forecast are frozen when the headcount is first recorded, so later
  // sign-ups and removals can't rewrite how good a past forecast was.
  `CREATE TABLE IF NOT EXISTS meals (
    id INTEGER PRIMARY KEY,
    date TEXT NOT NULL,
    type TEXT NOT NULL,
    menu TEXT NOT NULL,
    headcount INTEGER,
    students INTEGER,
    yes INTEGER,
    no INTEGER,
    forecast INTEGER,
    plate_kg REAL NOT NULL DEFAULT 0,
    prep_kg REAL NOT NULL DEFAULT 0,
    leftover_kg REAL NOT NULL DEFAULT 0,
    logged_by INTEGER,
    UNIQUE (date, type)
  )`,
  `CREATE TABLE IF NOT EXISTS responses (
    meal_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    eating INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (meal_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS responses_by_user ON responses (user_id)`,
];

/** Opens a local SQLite file (`file:...`) or a hosted libSQL database (`libsql://...`). */
export async function openDb(url: string, authToken?: string): Promise<Db> {
  if (url.startsWith('file:')) {
    const path = url.startsWith('file://') ? fileURLToPath(url) : url.slice('file:'.length);
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = createClient({ url, authToken });
  await db.batch(SCHEMA, 'write');
  return db;
}

export function openConfiguredDb(): Promise<Db> {
  return openDb(process.env.DATABASE_URL ?? 'file:data/mess.db', process.env.DATABASE_AUTH_TOKEN);
}
