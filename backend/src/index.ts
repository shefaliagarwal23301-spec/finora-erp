import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pino from 'pino';
import { pinoHttp } from 'pino-http';
import { ZodError } from 'zod';
import { config } from './config.js';
import { pool } from './db.js';
import { HttpError } from './lib/errors.js';
import { authRouter } from './routes/auth.js';
import { dashboardRouter } from './routes/dashboard.js';
import { accountsRouter } from './routes/accounts.js';
import { journalRouter } from './routes/journal.js';
import { ledgerRouter } from './routes/ledger.js';
import { auditRouter } from './routes/audit.js';
import { usersRouter } from './routes/users.js';
import { companyRouter } from './routes/company.js';
import { onboardingRouter } from './routes/onboarding.js';
import { profileRouter } from './routes/profile.js';
import { partiesRouter } from './routes/parties.js';
import { invoicesRouter } from './routes/invoices.js';
import { transactionsRouter } from './routes/transactions.js';
import { budgetsRouter } from './routes/budgets.js';
import { expensesRouter, claimsRouter } from './routes/expenses.js';
import { bankingRouter } from './routes/banking.js';
import { reportsRouter } from './routes/reports.js';

export const logger = pino({ level: config.logLevel });

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security headers. This is a JSON API, so no page-level CSP is needed.
const helmetFactory =
  (helmet as unknown as { default?: (options?: Record<string, unknown>) => express.RequestHandler }).default ??
  (helmet as unknown as (options?: Record<string, unknown>) => express.RequestHandler);
app.use(helmetFactory({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
// 6 MB covers a 5 MB receipt as base64. Every other route sends small JSON bodies.
app.use(express.json({ limit: '6mb' }));

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser clients (no Origin), configured origins, and Vercel's own deployment origins.
      const vercelOrigins = [
        process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
        process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '',
      ].filter(Boolean);
      if (!origin || config.corsOrigins.includes(origin) || vercelOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(new Error('Origin not allowed'));
    },
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 600,
  }),
);
app.use(pinoHttp({ logger, autoLogging: config.nodeEnv !== 'test' }));

app.get(['/health', '/api/health'], async (_req, res) => {
  try {
    await pool.query('select 1');
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'db_unavailable' });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/accounts', accountsRouter);
app.use('/api/journal-entries', journalRouter);
app.use('/api/ledger', ledgerRouter);
app.use('/api/audit-logs', auditRouter);
app.use('/api/users', usersRouter);
app.use('/api/company', companyRouter);
app.use('/api/onboarding', onboardingRouter);
app.use('/api/profile', profileRouter);
app.use('/api/parties', partiesRouter);
app.use('/api/invoices', invoicesRouter);
app.use('/api/transactions', transactionsRouter);
app.use('/api', budgetsRouter);
app.use('/api/expenses', expensesRouter);
app.use('/api/claims', claimsRouter);
app.use('/api/banking', bankingRouter);
app.use('/api/reports', reportsRouter);

app.use((_req, res) => {
  res.status(404).json({ error: { code: 'not_found', message: 'Route not found' } });
});

// Consistent JSON error shape: { error: { code, message, details? } }
app.use((error: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'validation_error',
        message: 'Some fields are not valid',
        details: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message, details: error.details } });
    return;
  }
  const pgError = error as { code?: string; detail?: string };
  if (pgError?.code === 'ECONNREFUSED' || pgError?.code === 'ENOTFOUND' || pgError?.code === '57P01') {
    res.status(503).json({
      error: {
        code: 'db_unavailable',
        message: 'Database is not running. Start Docker Desktop and run npm run db:up.',
      },
    });
    return;
  }
  if (pgError?.code === '23505' || pgError?.code === '23503') {
    res.status(409).json({ error: { code: 'conflict', message: 'This record already exists or is still in use' } });
    return;
  }
  if (pgError?.code === '23514' || pgError?.code === '22P02') {
    res.status(400).json({ error: { code: 'bad_request', message: 'The data sent is not valid' } });
    return;
  }
  const corsError = error as { message?: string };
  if (corsError?.message === 'Origin not allowed') {
    res.status(403).json({ error: { code: 'forbidden', message: 'Origin not allowed' } });
    return;
  }
  req.log?.error({ err: error }, 'Unhandled error');
  // Never leak stack traces or internal details in production.
  res.status(500).json({ error: { code: 'internal_error', message: 'Something went wrong on our side' } });
});

if (!process.env.VERCEL && !process.env.NEXT_RUNTIME) {
  app.listen(config.port, () => {
    logger.info({ port: config.port, devAuth: config.devAuth }, 'FINORA API listening');
  });
}

export default app;
