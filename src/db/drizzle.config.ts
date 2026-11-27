import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

let sqlHost = process.env.SQL_HOST || process.env.POSTGRES_HOST || process.env.PGHOST;
let sqlDbName =
  process.env.SQL_DB_NAME || process.env.POSTGRES_DATABASE || process.env.PGDATABASE;
let user =
  process.env.SQL_ADMIN_USER ||
  process.env.SQL_USER ||
  process.env.POSTGRES_USER ||
  process.env.PGUSER;
let password =
  process.env.SQL_ADMIN_PASSWORD ||
  process.env.SQL_PASSWORD ||
  process.env.POSTGRES_PASSWORD ||
  process.env.PGPASSWORD;
let port = Number(
  process.env.SQL_PORT || process.env.POSTGRES_PORT || process.env.PGPORT || 5432
);

const rawUrl = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;
if ((!sqlHost || !user || !sqlDbName) && rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    sqlHost = sqlHost || parsed.hostname;
    if (parsed.port) port = Number(parsed.port);
    user = user || decodeURIComponent(parsed.username);
    password = password || decodeURIComponent(parsed.password);
    sqlDbName = sqlDbName || parsed.pathname.replace(/^\//, '');
  } catch {
    // Ignore malformed URL
  }
}

if (!sqlHost) {
  throw new Error('SQL_HOST or POSTGRES_HOST must be set in environment variables.');
}
if (!sqlDbName) {
  throw new Error('SQL_DB_NAME or POSTGRES_DATABASE must be set in environment variables.');
}
if (!user) {
  throw new Error('SQL_ADMIN_USER or POSTGRES_USER must be set in environment variables.');
}
if (!password) {
  throw new Error('SQL_ADMIN_PASSWORD or POSTGRES_PASSWORD must be set in environment variables.');
}

const isUnixSocket = sqlHost.startsWith('/');
const isLocalHost = sqlHost === 'localhost' || sqlHost === '127.0.0.1';
const useSsl = !isUnixSocket && !isLocalHost && process.env.SQL_SSL !== 'false';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    ...(isUnixSocket ? {} : { port: Number.isNaN(port) ? 5432 : port }),
    user,
    password,
    database: sqlDbName,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  },
  verbose: true,
});
