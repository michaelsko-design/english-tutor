import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, loadEnv, type Plugin, type ResolvedConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { buildSiteBlocks, fillSiteMarkers } from './src/site/renderSite';

/**
 * Serves the /api/tts Vercel Function from the dev server, with AZURE_* from .env.local. Without
 * the VITE_ prefix those values never reach the client bundle.
 */
function ttsApiDevPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'tts-api-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/tts', async (req, res) => {
        try {
          const { handleTtsRequest } = await server.ssrLoadModule('/api/tts.ts');
          const url = `http://${req.headers.host ?? 'localhost'}${req.originalUrl ?? req.url ?? ''}`;
          // Emulator sign-ins aren't signed by Google, so the dev server skips the sign-in check
          const request = new Request(url, { headers: { 'X-Firebase-Token': String(req.headers['x-firebase-token'] ?? '') } });
          const response: Response = await handleTtsRequest(request, { ...env, TTS_AUTH: 'off' });
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          server.config.logger.error(`tts-api-dev: ${error instanceof Error ? error.message : String(error)}`);
          res.statusCode = 500;
          res.end();
        }
      });
    },
  };
}

const DEV_PAYMENT_PATHS = ['/api/checkout', '/api/subscription', '/api/mock-pay', '/api/redeem-invite', '/api/erase-account-data'];
const MAX_DEV_BODY_BYTES = 8 * 1024;

/**
 * Emulator mode only: the payment functions against the local emulators, with the stand-in gateway
 * (api/_lib/devPaymentsApi.ts). They never run like this anywhere else.
 */
function paymentsApiDevPlugin(): Plugin {
  const firestoreOrigin = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}`;
  return {
    name: 'payments-api-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (!DEV_PAYMENT_PATHS.includes(path)) return next();
        try {
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const chunk of req) {
            size += (chunk as Buffer).length;
            if (size > MAX_DEV_BODY_BYTES) throw new Error('body too large');
            chunks.push(chunk as Buffer);
          }
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(key, value);
          const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url ?? ''}`, {
            method: req.method,
            headers,
            ...(req.method === 'POST' ? { body: Buffer.concat(chunks) } : {}),
          });
          const { handleDevPaymentsRequest } = await server.ssrLoadModule('/api/_lib/devPaymentsApi.ts');
          const response: Response | null = await handleDevPaymentsRequest(path, request, {
            firestoreOrigin,
            projectId: 'demo-english-vibe',
          });
          if (!response) return next();
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          server.config.logger.error(`payments-api-dev: ${error instanceof Error ? error.message : String(error)}`);
          res.statusCode = 500;
          res.end();
        }
      });
    },
  };
}

const SW_BUILD_ID_LINE = "const BUILD_ID = 'dev';";
const SW_PRECACHE_LINE = 'const PRECACHE_ASSETS = [];';

/**
 * Fills in the build id and the built JS/CSS list in dist/sw.js (copied from public/sw.js), so
 * every build gets its own app cache and the app starts offline without visiting each screen.
 */
function swPrecachePlugin(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'sw-precache',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    writeBundle(options, bundle) {
      const files = Object.keys(bundle).sort();
      const assets = files.filter((file) => /\.(js|css)$/.test(file)).map((file) => `${config.base}${file}`);
      const hash = createHash('sha256');
      for (const file of files) {
        const output = bundle[file];
        hash.update(file);
        if (output.type === 'asset') hash.update(output.source);
      }
      const buildId = hash.digest('hex').slice(0, 12);

      const swPath = join(options.dir ?? config.build.outDir, 'sw.js');
      const source = readFileSync(swPath, 'utf8');
      if (!source.includes(SW_BUILD_ID_LINE) || !source.includes(SW_PRECACHE_LINE)) {
        throw new Error('sw-precache: public/sw.js no longer has the BUILD_ID / PRECACHE_ASSETS lines');
      }
      writeFileSync(
        swPath,
        source
          .replace(SW_BUILD_ID_LINE, `const BUILD_ID = '${buildId}';`)
          .replace(SW_PRECACHE_LINE, `const PRECACHE_ASSETS = ${JSON.stringify(assets)};`),
      );
    },
  };
}

/** The public landing site's pages (static HTML next to the app; docs/architecture.md §4.32) */
const SITE_PAGES = ['home', 'parents', 'terms', 'privacy', 'refunds', 'accessibility'] as const;

/**
 * Fills the landing site's `<!--site:name-->` markers (prices, contact, legal texts) from
 * src/site/renderSite.ts, in dev and in the build. Pages without markers (the app) pass through.
 */
function sitePagesPlugin(): Plugin {
  const readRepoText = (relativePath: string): string => readFileSync(resolve(__dirname, relativePath), 'utf8');
  return {
    name: 'site-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.includes('<!--site:') ? fillSiteMarkers(html, buildSiteBlocks(readRepoText)) : html;
      },
    },
  };
}

/**
 * Libraries in their own chunks: their file names (content hashes) stay the same between releases,
 * so returning learners download only the app code that changed.
 */
function vendorChunk(id: string): string | undefined {
  if (/node_modules[\\/](firebase|@firebase)[\\/]/.test(id)) return 'firebase';
  if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
  return undefined;
}

export default defineConfig(({ mode }) => ({
  // Release id for error reports: the deployed commit on Vercel (firestore.rules allows up to 20 characters)
  define: { __APP_VERSION__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? mode).slice(0, 12)) },
  resolve: { alias: { 'emoji-jsx': resolve(__dirname, 'src/emojiJsx') } },
  // The JSX runtime is app source (it reads the icon map): served as is, not pre-bundled as a stale copy
  optimizeDeps: { exclude: ['emoji-jsx/jsx-runtime', 'emoji-jsx/jsx-dev-runtime'] },
  plugins: [
    react({ jsxImportSource: 'emoji-jsx' }),
    ttsApiDevPlugin(loadEnv(mode, process.cwd(), 'AZURE_')),
    ...(mode === 'emulator' ? [paymentsApiDevPlugin()] : []),
    swPrecachePlugin(),
    sitePagesPlugin(),
  ],
  build: {
    rollupOptions: {
      // HTML entries: the learner app, the owner's installable mini-app (/owner/) and the landing site
      input: {
        main: resolve(__dirname, 'index.html'),
        owner: resolve(__dirname, 'owner/index.html'),
        ...Object.fromEntries(SITE_PAGES.map((page) => [`site-${page}`, resolve(__dirname, `${page}/index.html`)])),
      },
      output: { manualChunks: vendorChunk },
    },
  },
}));
