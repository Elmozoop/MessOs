import { getRequestListener } from '@hono/node-server';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Serves the API from the dev server, so `npm run dev` is the only process needed. */
function apiServer(): Plugin {
  return {
    name: 'smart-mess-api',
    async configureServer(server) {
      const { openConfiguredDb } = (await server.ssrLoadModule(
        '/server/db.ts'
      )) as typeof import('./server/db');
      const { announceSetup } = (await server.ssrLoadModule(
        '/server/setup.ts'
      )) as typeof import('./server/setup');
      // `npm run demo` uses its own file, so demo data never mixes with a real mess.
      if (server.config.mode === 'demo') process.env.DATABASE_URL = 'file:data/demo.db';
      const db = await openConfiguredDb();
      await announceSetup(db);

      let loaded: typeof import('./server/app') | undefined;
      let app: ReturnType<typeof import('./server/app').createApp>;
      const listener = getRequestListener(async request => {
        // Vite returns the same module until a server file changes.
        const current = (await server.ssrLoadModule(
          '/server/app.ts'
        )) as typeof import('./server/app');
        if (current !== loaded) {
          loaded = current;
          app = current.createApp({ db });
        }
        return app.fetch(request);
      });
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/')) void listener(req, res);
        else next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), apiServer()],
  server: { port: 5173, watch: { ignored: ['**/data/**'] } },
});
