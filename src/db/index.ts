import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function buildPoolConfig(): PoolConfig {
  let host = process.env.SQL_HOST || process.env.POSTGRES_HOST || process.env.PGHOST;
  let port = Number(
    process.env.SQL_PORT || process.env.POSTGRES_PORT || process.env.PGPORT || 5432
  );
  let user = process.env.SQL_USER || process.env.POSTGRES_USER || process.env.PGUSER;
  let password =
    process.env.SQL_PASSWORD || process.env.POSTGRES_PASSWORD || process.env.PGPASSWORD;
  let database =
    process.env.SQL_DB_NAME || process.env.POSTGRES_DATABASE || process.env.PGDATABASE;

  // Fallback for Vercel Postgres / Neon discrete URL env var parsed into Object Method fields
  const rawUrl = process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
  if ((!host || !user || !database) && rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      host = host || parsed.hostname;
      if (parsed.port) port = Number(parsed.port);
      user = user || decodeURIComponent(parsed.username);
      password = password || decodeURIComponent(parsed.password);
      database = database || parsed.pathname.replace(/^\//, '');
    } catch {
      // Ignore malformed URL; missing fields will surface on query execution
    }
  }

  const isUnixSocket = Boolean(host && host.startsWith('/'));
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  const useSsl =
    process.env.SQL_SSL === 'true' ||
    (!isUnixSocket && !isLocalHost && Boolean(host) && process.env.SQL_SSL !== 'false');

  return {
    host,
    ...(isUnixSocket ? {} : { port: Number.isNaN(port) ? 5432 : port }),
    user,
    password,
    database,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    max: process.env.VERCEL ? 5 : 10,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
