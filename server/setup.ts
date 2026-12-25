import { readSettings, setupCode } from './store';

import type { Db } from './db';

/** Until the first staff account exists, prints the code needed to create it. */
export async function announceSetup(db: Db): Promise<void> {
  if (await readSettings(db)) return;
  console.log(`\nFirst run: open the app and enter setup code ${await setupCode(db)}\n`);
}
