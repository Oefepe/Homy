import { DEMO_USER } from '@homy/core';
import { FirebaseError } from 'firebase/app';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut as fbSignOut } from 'firebase/auth';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { firebase, firebaseConfigured } from '../firebase';
import { readJson, writeJson } from '../lib/storage';

export type AuthMode = 'google' | 'demo';

export interface Profile {
  /** Firebase user id ("demo" in demo mode). */
  uid: string;
  /** Always lower-case, so it matches the home's memberEmails. */
  email: string;
  name: string;
  picture?: string;
}

interface AuthValue {
  /** False until Firebase has said whether someone is signed in (avoids flashing the welcome page). */
  ready: boolean;
  mode: AuthMode | null;
  user: Profile | null;
  busy: boolean;
  error: string | null;
  signIn(): Promise<void>;
  startDemo(): void;
  signOut(): void;
}

const DEMO_KEY = 'homy.demo';
const DEMO_PROFILE: Profile = { uid: 'demo', ...DEMO_USER };

const AuthContext = createContext<AuthValue | null>(null);

function signInMessage(e: unknown): string | null {
  if (e instanceof FirebaseError) {
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return null;
    if (e.code === 'auth/popup-blocked') return 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.';
    if (e.code === 'auth/unauthorized-domain') return 'This address isn’t allowed to sign in. Add it under Firebase → Authentication → Settings → Authorized domains.';
    if (e.code === 'auth/network-request-failed') return 'Couldn’t reach Google. Check your internet connection.';
  }
  return e instanceof Error ? e.message : String(e);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [demo, setDemo] = useState(() => readJson<boolean>(DEMO_KEY, false));
  const [googleUser, setGoogleUser] = useState<Profile | null>(null);
  const [ready, setReady] = useState(!firebaseConfigured);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseConfigured) return;
    return onAuthStateChanged(firebase().auth, (u) => {
      setGoogleUser(
        u?.email
          ? {
              uid: u.uid,
              email: u.email.toLowerCase(),
              name: u.displayName ?? u.email.split('@')[0] ?? u.email,
              picture: u.photoURL ?? undefined,
            }
          : null,
      );
      setReady(true);
    });
  }, []);

  const signIn = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(firebase().auth, provider);
    } catch (e) {
      setError(signInMessage(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      ready,
      mode: googleUser ? 'google' : demo ? 'demo' : null,
      user: googleUser ?? (demo ? DEMO_PROFILE : null),
      busy,
      error,
      signIn,
      startDemo: () => {
        setError(null);
        writeJson(DEMO_KEY, true);
        setDemo(true);
      },
      signOut: () => {
        writeJson(DEMO_KEY, null);
        setDemo(false);
        if (googleUser) void fbSignOut(firebase().auth);
      },
    }),
    [ready, googleUser, demo, busy, error, signIn],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
