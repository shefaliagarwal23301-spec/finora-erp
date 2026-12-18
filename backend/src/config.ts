import 'dotenv/config';

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Missing required env var ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  logLevel: process.env.LOG_LEVEL ?? 'info',
  databaseUrl: required('DATABASE_URL', 'postgresql://finora:finora@localhost:5432/finora'),
  // Secret used to verify Supabase access tokens (HS256).
  jwtSecret: process.env.SUPABASE_JWT_SECRET ?? 'dev-only-finora-secret-change-me',
  devAuth: (process.env.DEV_AUTH ?? 'false') === 'true',
  corsOrigins: (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),

  // Supabase Auth. When these are set the backend creates and invites real users.
  // Turned off, DEV_AUTH issues local tokens instead and no password is stored.
  supabaseUrl: process.env.SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  // Where Supabase sends users after clicking an email link.
  authRedirectUrl: process.env.AUTH_REDIRECT_URL ?? 'http://localhost:3000/reset-password',
};

export const supabaseConfigured = Boolean(config.supabaseUrl && config.supabaseServiceRoleKey);
