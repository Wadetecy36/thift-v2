import { Account, Client, Functions, Realtime, TablesDB } from 'appwrite';

export interface AppwriteEnvironment {
  VITE_APPWRITE_ENDPOINT?: string;
  VITE_APPWRITE_PROJECT_ID?: string;
  VITE_APPWRITE_AUTH_BRIDGE_URL?: string;
  VITE_APPWRITE_DATABASE_ID?: string;
  VITE_APPWRITE_CONVERSATIONS_TABLE_ID?: string;
  VITE_APPWRITE_MESSAGES_TABLE_ID?: string;
  VITE_APPWRITE_MESSAGING_FUNCTION_ID?: string;
  VITE_APPWRITE_API_KEY?: string;
}

export interface AppwriteConfig {
  endpoint: string;
  projectId: string;
  authBridgeUrl: string;
  databaseId: string;
  conversationsTableId: string;
  messagesTableId: string;
  messagingFunctionId: string;
}

export interface AppwriteServices {
  config: AppwriteConfig;
  client: Client;
  account: Account;
  functions: Functions;
  tablesDB: TablesDB;
  realtime: Realtime;
}

const DEFAULT_DATABASE_ID = 'thrifted_messaging';
const DEFAULT_CONVERSATIONS_TABLE_ID = 'conversations';
const DEFAULT_MESSAGES_TABLE_ID = 'messages';
const DEFAULT_MESSAGING_FUNCTION_ID = 'messaging-api';

function looksLikeSecretKey(value: string): boolean {
  const trimmed = value.trim();
  return /^standard_[A-Za-z0-9_-]{8,}$/i.test(trimmed) || trimmed.startsWith('sb_secret_');
}

function validateUrl(raw: string, varName: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${varName} must be a valid HTTPS URL or localhost development URL.`);
  }

  const isLocalHttp =
    parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new Error(`${varName} must use HTTPS except for localhost development.`);
  }

  return parsed.toString().replace(/\/+$/, '');
}

export function readAppwriteConfig(env: AppwriteEnvironment): AppwriteConfig {
  if (env.VITE_APPWRITE_API_KEY?.trim()) {
    throw new Error(
      'VITE_APPWRITE_API_KEY must never be defined in browser environment variables.'
    );
  }

  const endpointValue = env.VITE_APPWRITE_ENDPOINT?.trim();
  const projectId = env.VITE_APPWRITE_PROJECT_ID?.trim();
  const authBridgeValue = env.VITE_APPWRITE_AUTH_BRIDGE_URL?.trim();

  if (!endpointValue || !projectId || !authBridgeValue) {
    const missing = [
      !endpointValue && 'VITE_APPWRITE_ENDPOINT',
      !projectId && 'VITE_APPWRITE_PROJECT_ID',
      !authBridgeValue && 'VITE_APPWRITE_AUTH_BRIDGE_URL',
    ].filter(Boolean);
    throw new Error(
      `Appwrite messaging is not configured. Set ${missing.join(', ')} in your local environment file.`
    );
  }

  for (const candidate of [endpointValue, projectId, authBridgeValue]) {
    if (looksLikeSecretKey(candidate)) {
      throw new Error('Appwrite browser configuration must never contain API secret keys.');
    }
  }

  const endpoint = validateUrl(endpointValue, 'VITE_APPWRITE_ENDPOINT');
  const authBridgeUrl = validateUrl(authBridgeValue, 'VITE_APPWRITE_AUTH_BRIDGE_URL');

  const databaseId = env.VITE_APPWRITE_DATABASE_ID?.trim() || DEFAULT_DATABASE_ID;
  const conversationsTableId =
    env.VITE_APPWRITE_CONVERSATIONS_TABLE_ID?.trim() || DEFAULT_CONVERSATIONS_TABLE_ID;
  const messagesTableId = env.VITE_APPWRITE_MESSAGES_TABLE_ID?.trim() || DEFAULT_MESSAGES_TABLE_ID;
  const messagingFunctionId =
    env.VITE_APPWRITE_MESSAGING_FUNCTION_ID?.trim() || DEFAULT_MESSAGING_FUNCTION_ID;

  return {
    endpoint,
    projectId,
    authBridgeUrl,
    databaseId,
    conversationsTableId,
    messagesTableId,
    messagingFunctionId,
  };
}

export function isAppwriteConfigured(
  env: AppwriteEnvironment = import.meta.env as unknown as AppwriteEnvironment
): boolean {
  try {
    readAppwriteConfig(env);
    return true;
  } catch {
    return false;
  }
}

/**
 * Matches appwrite/functions/auth-bridge and messaging-api deterministic ID mapping:
 * `u_${sha256Hex('thrifted-fb-uid-v1:' + uid).slice(0, 32)}`
 */
export async function deriveAppwriteUserId(firebaseUid: string): Promise<string> {
  const clean = firebaseUid.trim();
  if (!clean) {
    throw new Error('Firebase UID is required to derive Appwrite identity.');
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  const encoded = new TextEncoder().encode(`thrifted-fb-uid-v1:${clean}`);
  const digest = await subtle.digest('SHA-256', encoded);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return `u_${hex.slice(0, 32)}`;
}

let cachedServices: AppwriteServices | undefined;

export function getAppwriteServices(): AppwriteServices {
  if (cachedServices) return cachedServices;

  const config = readAppwriteConfig(import.meta.env as unknown as AppwriteEnvironment);
  const client = new Client().setEndpoint(config.endpoint).setProject(config.projectId);

  cachedServices = {
    config,
    client,
    account: new Account(client),
    functions: new Functions(client),
    tablesDB: new TablesDB(client),
    realtime: new Realtime(client),
  };

  return cachedServices;
}

export async function resetAppwriteRealtimeConnection(): Promise<void> {
  if (!cachedServices) return;
  try {
    await cachedServices.realtime.disconnect();
  } catch {
    // Ignore WebSocket teardown errors during logout or account switches
  }
}

