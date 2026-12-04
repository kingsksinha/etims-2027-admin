import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Serves `api/*.ts` Vercel serverless handlers directly inside Vite dev mode
 * so `http://localhost:5174` works out-of-the-box without running a second server.
 */
function localApiPlugin(): Plugin {
  return {
    name: 'etims-admin-local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        const routeMap: Record<string, string> = {
          '/api/auth': '/api/auth.ts',
          '/api/delegates': '/api/delegates.ts',
          '/api/submissions': '/api/submissions.ts',
          '/api/audit': '/api/audit.ts',
          '/api/file': '/api/file.ts',
        };
        const modulePath = routeMap[pathname];
        if (!modulePath) {
          next();
          return;
        }

        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', async () => {
          let parsedBody: any = {};
          const raw = Buffer.concat(chunks).toString('utf8');
          if (raw) {
            try {
              parsedBody = JSON.parse(raw);
            } catch {
              parsedBody = {};
            }
          }

          const wrappedReq = Object.assign(req, { body: parsedBody });
          const wrappedRes: any = {
            statusCode: 200,
            setHeader(k: string, v: string) {
              res.setHeader(k, v);
              return wrappedRes;
            },
            status(code: number) {
              res.statusCode = code;
              return wrappedRes;
            },
            json(payload: unknown) {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(payload));
            },
            end(data?: any) {
              res.end(data);
            },
          };

          try {
            const mod = await server.ssrLoadModule(modulePath);
            await mod.default(wrappedReq, wrappedRes);
          } catch (err) {
            console.error('[localApiPlugin error]', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, message: 'Local API error' }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localApiPlugin()],
  server: {
    host: 'localhost',
    port: 5174,
    strictPort: true,
  },
});
