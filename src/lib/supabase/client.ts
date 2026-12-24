import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../types/database.types';
import { getFirebaseAuth } from '../firebase/client';

export interface SupabaseEnvironment {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

export interface SupabaseConfig {
  url: string;
  publishableKey: string;
}

function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;

  const payload = key.split('.')[1];
  if (!payload) return false;

  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
    return claims.role === 'service_role';
  } catch {
    return false;
  }
}

export function readSupabaseConfig(env: SupabaseEnvironment): SupabaseConfig {
  const urlValue = env.VITE_SUPABASE_URL?.trim();
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!urlValue || !publishableKey) {
    const missing = [
      !urlValue && 'VITE_SUPABASE_URL',
      !publishableKey && 'VITE_SUPABASE_PUBLISHABLE_KEY',
    ].filter(Boolean);
    throw new Error(
      `Supabase is not configured. Set ${missing.join(' and ')} in your local environment file.`
    );
  }

  let url: URL;
  try {
    url = new URL(urlValue);
  } catch {
    throw new Error('VITE_SUPABASE_URL must be a valid HTTPS URL or local Supabase URL.');
  }

  const isLocalHttp =
    url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('VITE_SUPABASE_URL must use HTTPS except for localhost development.');
  }

  if (isSecretKey(publishableKey)) {
    throw new Error(
      'VITE_SUPABASE_PUBLISHABLE_KEY must not contain a Supabase secret or service-role key.'
    );
  }

  return { url: url.toString().replace(/\/+$/, ''), publishableKey };
}

export function isSupabaseConfigured(
  env: SupabaseEnvironment = import.meta.env as unknown as SupabaseEnvironment
): boolean {
  try {
    readSupabaseConfig(env);
    return true;
  } catch {
    return false;
  }
}

let client: SupabaseClient<Database> | undefined;

export function getSupabaseClient(): SupabaseClient<Database> {
  if (client) return client;

  const config = readSupabaseConfig(import.meta.env as unknown as SupabaseEnvironment);
  client = createClient<Database>(config.url, config.publishableKey, {
    accessToken: async () => {
      const user = getFirebaseAuth().currentUser;
      if (!user) return null;
      return user.getIdToken(false);
    },
  });
  return client;
}
