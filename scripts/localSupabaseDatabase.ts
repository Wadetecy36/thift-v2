export interface LocalSupabaseDatabaseConnection {
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
}

const DEFAULT_LOCAL_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const LOCAL_DATABASE_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

export function getLocalSupabaseDatabaseConnection(
  connectionUrl = DEFAULT_LOCAL_DATABASE_URL
): LocalSupabaseDatabaseConnection {
  let parsed: URL;
  try {
    parsed = new URL(connectionUrl);
  } catch {
    throw new Error('The checkout concurrency test requires a valid local Supabase database URL.');
  }

  if (
    !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
    !LOCAL_DATABASE_HOSTS.has(parsed.hostname.toLowerCase()) ||
    parsed.port !== '54322' ||
    parsed.pathname !== '/postgres'
  ) {
    throw new Error(
      'Refusing database writes: checkout concurrency tests may only use the local Supabase database at localhost:54322/postgres.'
    );
  }

  return {
    host: parsed.hostname,
    port: parsed.port,
    database: 'postgres',
    username: decodeURIComponent(parsed.username || 'postgres'),
    password: decodeURIComponent(parsed.password),
  };
}
