import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';

export interface FirebaseEnvironment {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
}

let firebaseApp: FirebaseApp | undefined;
let firebaseAuth: Auth | undefined;

export function readFirebaseConfig(env: FirebaseEnvironment) {
  const required = {
    apiKey: env.VITE_FIREBASE_API_KEY?.trim(),
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
    projectId: env.VITE_FIREBASE_PROJECT_ID?.trim(),
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim(),
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim(),
    appId: env.VITE_FIREBASE_APP_ID?.trim(),
  };
  const envNames: Record<keyof typeof required, string> = {
    apiKey: 'VITE_FIREBASE_API_KEY',
    authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
    projectId: 'VITE_FIREBASE_PROJECT_ID',
    storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET',
    messagingSenderId: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
    appId: 'VITE_FIREBASE_APP_ID',
  };
  const missing = (Object.entries(required) as [keyof typeof required, string | undefined][])
    .filter(([, value]) => !value)
    .map(([key]) => envNames[key]);

  if (missing.length > 0) {
    throw new Error(
      `Firebase is not configured. Set ${missing.join(', ')} in your local environment file.`
    );
  }

  return required as Required<typeof required>;
}

export function getFirebaseApp(): FirebaseApp {
  if (firebaseApp) return firebaseApp;
  const config = readFirebaseConfig(import.meta.env as unknown as FirebaseEnvironment);
  firebaseApp = getApps().length > 0 ? getApp() : initializeApp(config);
  return firebaseApp;
}

export function readFirebaseAuthEmulatorUrl(env: { VITE_FIREBASE_AUTH_EMULATOR_URL?: string }): string | null {
  const raw = env.VITE_FIREBASE_AUTH_EMULATOR_URL?.trim();
  if (!raw) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('VITE_FIREBASE_AUTH_EMULATOR_URL must be a valid local emulator URL.');
  }
  if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(parsed.hostname)) {
    throw new Error('VITE_FIREBASE_AUTH_EMULATOR_URL must point to localhost or 127.0.0.1 over HTTP.');
  }
  return parsed.origin;
}

export function getFirebaseAuth(): Auth {
  if (firebaseAuth) return firebaseAuth;
  firebaseAuth = getAuth(getFirebaseApp());
  // Local development/E2E only: never connect a production build to an emulator.
  if (import.meta.env.DEV) {
    const emulatorUrl = readFirebaseAuthEmulatorUrl(
      import.meta.env as unknown as { VITE_FIREBASE_AUTH_EMULATOR_URL?: string }
    );
    if (emulatorUrl) {
      connectAuthEmulator(firebaseAuth, emulatorUrl, { disableWarnings: true });
    }
  }
  return firebaseAuth;
}
