import { networkInterfaces } from 'node:os';

import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';

import { createApp } from './app';
import { openConfiguredDb } from './db';
import { announceSetup } from './setup';

const db = await openConfiguredDb();
const port = Number(process.env.PORT) || 3000;

const server = new Hono();
server.route('/', createApp({ db }));
server.use('/assets/*', async (c, next) => {
  await next();
  if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
});
server.use(serveStatic({ root: 'dist' }));
server.get('*', serveStatic({ path: 'dist/index.html' }));

serve({ fetch: server.fetch, port }, () => {
  console.log(`Smart Mess is running at http://localhost:${port}`);
  for (const address of Object.values(networkInterfaces()).flat()) {
    if (address?.family === 'IPv4' && !address.internal) {
      console.log(`  on this network: http://${address.address}:${port}`);
    }
  }
  void announceSetup(db);
});
