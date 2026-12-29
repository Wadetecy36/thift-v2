import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { getFirebaseAuth } from '../lib/firebase/client';
import { logMessagingDiagnostic } from '../lib/diagnostics/messaging';
import {
  synchronizeCurrentProfile,
  updateCurrentProfile,
  type EditableUserProfile,
  type UserProfile,
} from '../lib/supabase/profile';

interface FirebaseAuthContextValue {
  user: User | null;
  loading: boolean;
  profile: UserProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  retryProfileSync: () => void;
  saveProfile: (updates: EditableUserProfile) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  refreshIdToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

export function FirebaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSyncAttempt, setProfileSyncAttempt] = useState(0);

  useEffect(() => {
    logMessagingDiagnostic('firebase.auth.listener_attach');
    let previousHasUser: boolean | null = null;
    try {
      const unsubscribe = onAuthStateChanged(getFirebaseAuth(), (nextUser) => {
        const hasUser = Boolean(nextUser);
        logMessagingDiagnostic('firebase.auth.state_changed', {
          hasUser,
          emailVerified: nextUser ? nextUser.emailVerified : null,
          userPresenceChanged: previousHasUser !== null && previousHasUser !== hasUser,
        });
        previousHasUser = hasUser;
        setUser(nextUser);
        setLoading(false);
      });
      return unsubscribe;
    } catch (error) {
      logMessagingDiagnostic('firebase.auth.unavailable', {
        errorName: error instanceof Error ? error.name : 'unknown',
      });
      console.warn('[THRIFTED] Firebase Auth unavailable — continuing without sign-in.', error);
      setUser(null);
      setLoading(false);
      return undefined;
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) {
      setProfile(null);
      setProfileError(null);
      setProfileLoading(false);
      return () => {
        active = false;
      };
    }

    setProfile(null);
    setProfileError(null);
    setProfileLoading(true);
    void synchronizeCurrentProfile()
      .then((nextProfile) => {
        if (active) setProfile(nextProfile);
      })
      .catch(() => {
        if (active) setProfileError('We could not load your account profile. Please try again.');
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, profileSyncAttempt]);

  const retryProfileSync = useCallback(() => {
    setProfileSyncAttempt((attempt) => attempt + 1);
  }, []);

  const saveProfile = useCallback(async (updates: EditableUserProfile) => {
    const updatedProfile = await updateCurrentProfile(updates);
    setProfile(updatedProfile);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const credential = await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
    await credential.user.getIdToken(true);
  }, []);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    const credential = await createUserWithEmailAndPassword(getFirebaseAuth(), email, password);
    await updateProfile(credential.user, { displayName: name.trim() });
    try {
      await sendEmailVerification(credential.user);
    } catch {
      // Verification email can be re-sent later; do not fail account creation.
    }
    await credential.user.getIdToken(true);
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const credential = await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
    await credential.user.getIdToken(true);
  }, []);

  const refreshIdToken = useCallback(async () => {
    const currentUser = getFirebaseAuth().currentUser;
    return currentUser ? currentUser.getIdToken(true) : null;
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(getFirebaseAuth());
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      profile,
      profileLoading,
      profileError,
      retryProfileSync,
      saveProfile,
      signInWithEmail,
      registerWithEmail,
      requestPasswordReset,
      signInWithGoogle,
      refreshIdToken,
      signOut: signOutUser,
    }),
    [
      user,
      loading,
      profile,
      profileLoading,
      profileError,
      retryProfileSync,
      saveProfile,
      signInWithEmail,
      registerWithEmail,
      requestPasswordReset,
      signInWithGoogle,
      refreshIdToken,
      signOutUser,
    ]
  );

  return <FirebaseAuthContext.Provider value={value}>{children}</FirebaseAuthContext.Provider>;
}

export function useFirebaseAuth() {
  const context = useContext(FirebaseAuthContext);
  if (!context) throw new Error('useFirebaseAuth must be used inside FirebaseAuthProvider');
  return context;
}
