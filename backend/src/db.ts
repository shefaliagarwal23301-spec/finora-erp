import pg from 'pg';
import { config } from './config.js';

// numeric(18,2) comes back as a string from pg. Convert money columns to number
// only at the API edge. Business logic keeps exact values in the DB.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (value) => value);

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10,
  // Supabase requires TLS in production (covers both db.*.supabase.co and *.pooler.supabase.com).
  ssl:
    config.databaseUrl.includes('supabase.') || config.databaseUrl.includes('sslmode=require')
      ? { rejectUnauthorized: false }
      : undefined,
});

export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
