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
  connectionUrl = DEFAULT_LOCAL_DATABASE_URL,
  options: { allowAlternateLocalPort?: boolean } = {}
): LocalSupabaseDatabaseConnection {
  let parsed: URL;
  try {
    parsed = new URL(connectionUrl);
  } catch {
    throw new Error('The checkout concurrency test requires a valid local Supabase database URL.');
  }

  const portAllowed =
    parsed.port === '54322' ||
    (options.allowAlternateLocalPort === true &&
      /^\d{1,5}$/.test(parsed.port) &&
      Number(parsed.port) >= 1 &&
      Number(parsed.port) <= 65535);

  if (
    !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
    !LOCAL_DATABASE_HOSTS.has(parsed.hostname.toLowerCase()) ||
    !portAllowed ||
    parsed.pathname !== '/postgres'
  ) {
    throw new Error(
      'Refusing database writes: checkout concurrency tests may only use a local Supabase database at localhost:54322/postgres (or an explicitly approved alternate localhost port).'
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
