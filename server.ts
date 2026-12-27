import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createAdminAndCmsBundle } from './src/server/adminRouter.ts';
import { createBackupRouter } from './src/server/backupRouter.ts';
import { createCrmV1Router } from './src/server/crmRouter.ts';
import { createCrmExtensionsRouter } from './src/server/crmExtensionsRouter.ts';
import { parseAllowedOrigins } from './src/server/cmsHelpers.ts';
import { createOAuthCallbackHandler } from './src/server/integrationsRouter.ts';
import { handleIncomingWebhook } from './src/server/automationRouter.ts';
import { handleMcpJsonRpc } from './src/server/mcpServerRouter.ts';
import { startAutomationWorker, stopAutomationWorker } from './src/server/automationEngine.ts';
import { closeDbPool } from './src/db/index.ts';
import {
  globalErrorMiddleware,
  securityHeadersMiddleware,
} from './src/server/securityMiddleware.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const SOLUTION_CRITERIA: Record<string, string> = {
  whatsapp_ai_agent:
    'Automated customer replies, bookings, or order handling on WhatsApp or messaging apps.',
  voice_ai_agent:
    'Spoken phone calls, call qualification, or voice-based AI assistant workflows.',
  business_automation:
    'Connecting tools like Gmail, Sheets, webhooks, lead capture, CRM workflows, or automated follow-ups.',
  customer_support_ai:
    'Handling inbound support tickets, FAQ knowledge bots, or review management.',
  web_application:
    'Custom web app, link tool, dashboard, or interactive software product.',
  other: 'General inquiry, collaboration, or project outside the categories above.',
};

const IMPACT_RUBRIC = [
  'Unclear or informational: vague note without a concrete manual workflow or product scope.',
  'Small helper: minor single-step task with modest time savings.',
  'Solid automation candidate: clear repetitive workflow that saves hours each week.',
  'High-leverage system: end-to-end multi-step AI agent or product with strong operational impact.',
];

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);

  // Strict CORS allowlist for the standalone Admin App (ADMIN_ORIGIN env var + localhost:3001 in dev)
  const allowedOrigins = parseAllowedOrigins(
    process.env.ADMIN_ORIGIN,
    process.env.NODE_ENV === 'production'
  );
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-Admin-App-Key, X-Requested-With, X-Idempotency-Key, X-Google-Access-Token'
      );
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const captureRawBody = (req: express.Request & { rawBody?: Buffer }, _res: express.Response, buf: Buffer) => {
    if (buf?.length) req.rawBody = Buffer.from(buf);
  };

  // Allow up to 10 MB base64 payloads strictly on media upload route; keep 512kb everywhere else
  app.use('/api/admin/media', express.json({ limit: '10mb' }));
  app.use(express.json({ limit: '512kb', verify: captureRawBody }));
  const { router: adminRouter, store, verifySessionToken } = createAdminAndCmsBundle();
  app.use(adminRouter);
  app.use('/api/v1/backups', createBackupRouter({ verifySessionToken }));
  app.use('/api/v1', createCrmExtensionsRouter({ verifySessionToken }));
  app.use('/api/v1', createCrmV1Router({ store, verifySessionToken }));

  // Public signed webhook ingestion & Streamable HTTP MCP endpoint (token-authenticated)
  app.post('/api/webhooks/in/:token', handleIncomingWebhook);
  app.post('/mcp', handleMcpJsonRpc);

  // Official 3P OAuth 2.0 callback routes (with and without trailing slash)
  const oauthCallbackHandler = createOAuthCallbackHandler();
  app.get(['/auth/callback', '/auth/callback/'], oauthCallbackHandler);

  const GITHUB_USERNAME = 'a83017083-lab';
  const GITHUB_FALLBACK = {
    username: GITHUB_USERNAME,
    publicRepos: 31,
    followers: 0,
    following: 0,
    avatarUrl: 'https://avatars.githubusercontent.com/u/291470734?v=4',
  };
  let githubStatsCache: {
    data: typeof GITHUB_FALLBACK;
    fetchedAt: number;
  } | null = null;

  app.get('/api/social-stats', async (_req, res) => {
    const now = Date.now();
    if (githubStatsCache && now - githubStatsCache.fetchedAt < 15 * 60 * 1000) {
      res.json({ github: githubStatsCache.data, source: 'cache' });
      return;
    }

    try {
      const userRes = await fetch(`https://api.github.com/users/${GITHUB_USERNAME}`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'abhinav-portfolio-app',
        },
        signal: AbortSignal.timeout(4500),
      });
      if (!userRes.ok) {
        throw new Error(`GitHub API HTTP ${userRes.status}`);
      }
      const raw = (await userRes.json()) as {
        public_repos?: number;
        followers?: number;
        following?: number;
        avatar_url?: string;
      };
      const liveData = {
        username: GITHUB_USERNAME,
        publicRepos:
          typeof raw.public_repos === 'number' ? raw.public_repos : GITHUB_FALLBACK.publicRepos,
        followers:
          typeof raw.followers === 'number' ? raw.followers : GITHUB_FALLBACK.followers,
        following:
          typeof raw.following === 'number' ? raw.following : GITHUB_FALLBACK.following,
        avatarUrl:
          typeof raw.avatar_url === 'string' && raw.avatar_url.startsWith('https://')
            ? raw.avatar_url
            : GITHUB_FALLBACK.avatarUrl,
      };
      githubStatsCache = { data: liveData, fetchedAt: now };
      res.json({ github: liveData, source: 'live' });
    } catch {
      res.json({
        github: githubStatsCache?.data ?? GITHUB_FALLBACK,
        source: 'fallback',
      });
    }
  });

  app.post('/api/evaluate-inquiry', async (req, res) => {
    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const rawTopic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';

    if (!rawMessage || rawMessage.length < 8) {
      res.status(400).json({
        error: 'Please enter a short description of your workflow or project (at least 8 characters).',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const decisionsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    try {
      const payload = JSON.stringify({
        selected_topic: rawTopic || 'unspecified',
        project_brief: rawMessage.slice(0, 1500),
      });

      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-1',
        input: [{ type: 'text', text: payload }],
        questions: {
          ready_for_automation: {
            type: 'noul',
            instructions:
              'Does `project_brief` describe a clear, actionable AI, automation, or software build request?',
            criteria: {
              true_description:
                'Mentions a concrete manual workflow, AI agent, software product, or integration need.',
              false_description:
                'Spam, gibberish, greeting only, or completely unrelated to building software or automation.',
            },
          },
          recommended_track: {
            type: 'choice',
            instructions:
              'Which build track best matches `project_brief` and `selected_topic`?',
            criteria: SOLUTION_CRITERIA,
          },
          impact_score: {
            type: 'score',
            instructions:
              'Rate the operational leverage and clarity of the requested AI/automation build.',
            criteria: IMPACT_RUBRIC,
          },
        },
      });

      if (!result.answers) {
        res.status(400).json({
          error: 'The input could not be evaluated by Gemini Decision 1.',
        });
        return;
      }

      const readyAnswer = result.answers.ready_for_automation;
      const trackAnswer = result.answers.recommended_track;
      const impactAnswer = result.answers.impact_score;

      const readyProbability = readyAnswer?.type === 'noul' ? readyAnswer.noul : null;
      const readyConfidence = readyAnswer?.type === 'noul' ? readyAnswer.confidence : null;

      const recommendedTrack =
        trackAnswer?.type === 'choice' ? trackAnswer.choice : 'other';
      const trackConfidence =
        trackAnswer?.type === 'choice' ? trackAnswer.confidence : null;

      let impactScoreNormalized: number | null = null;
      let impactLabel: string | null = null;
      let impactConfidence: number | null = null;
      if (impactAnswer?.type === 'score') {
        impactScoreNormalized = Math.round(
          (impactAnswer.score / (IMPACT_RUBRIC.length - 1)) * 100
        );
        const topKey = Object.entries(impactAnswer.probabilities).sort(
          ([, a], [, b]) => b - a
        )[0]?.[0];
        impactLabel = topKey ? impactAnswer.legend[topKey] : null;
        impactConfidence = impactAnswer.confidence;
      }

      res.json({
        readyForBuild: readyProbability !== null ? readyProbability >= 0.55 : false,
        readyProbability,
        readyConfidence,
        recommendedTrack,
        trackConfidence,
        impactScorePercent: impactScoreNormalized,
        impactLabel,
        impactConfidence,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to evaluate inquiry with Gemini Decision 1.';
      res.status(502).json({ error: message });
    }
  });

  // Serve the completely separate admin-app/dist build at /admin-console/ for previewing
  // in single-port environments (such as AI Studio). Zero admin code is bundled into the
  // public portfolio app. Set DISABLE_ADMIN_PREVIEW=true when hosting admin-app on its own domain.
  if (process.env.DISABLE_ADMIN_PREVIEW !== 'true') {
    const adminAppDir = path.resolve(__dirname, 'admin-app');
    const adminDistDir = path.resolve(adminAppDir, 'dist');
    const adminIndexHtml = path.join(adminDistDir, 'index.html');

    if (!fs.existsSync(adminIndexHtml) && fs.existsSync(path.join(adminAppDir, 'index.html'))) {
      try {
        const [{ build: viteBuild }, { default: reactPlugin }, { default: tailwindcssPlugin }] =
          await Promise.all([
            import('vite'),
            import('@vitejs/plugin-react'),
            import('@tailwindcss/vite'),
          ]);
        await viteBuild({
          root: adminAppDir,
          base: './',
          configFile: false,
          plugins: [reactPlugin(), tailwindcssPlugin()],
          resolve: {
            alias: {
              '@': path.resolve(adminAppDir, 'src'),
            },
          },
          build: {
            outDir: adminDistDir,
            emptyOutDir: true,
          },
          logLevel: 'warn',
        });
      } catch (err) {
        console.error('Failed to auto-build standalone admin-app preview:', err);
      }
    }

    app.use('/admin-console', (req, res, next) => {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      if (req.originalUrl === '/admin-console') {
        res.redirect(302, '/admin-console/');
        return;
      }
      next();
    });
    app.use('/admin-console', express.static(adminDistDir));
    app.get('/admin-console/*', (_req, res) => {
      if (fs.existsSync(adminIndexHtml)) {
        res.sendFile(adminIndexHtml);
      } else {
        res.status(503).send('Admin app build unavailable.');
      }
    });
  }

  // Global error handler for API routes (redacts secrets and stack traces in production)
  app.use('/api', globalErrorMiddleware);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  startAutomationWorker(2000);
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Titan OS server listening on http://0.0.0.0:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Server] Received ${signal}, shutting down gracefully...`);
    stopAutomationWorker();
    server.close(async () => {
      await closeDbPool().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
}

createServer();
