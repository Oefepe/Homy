import { initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

/** Web config from apps/web/.env.local. These values are public; firestore.rules protects the data. */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

/** False when .env.local is missing; the app then only offers the demo. */
export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

/** `pnpm dev:emulators` sets this so local testing never touches the real database. */
export const usingEmulators = import.meta.env.VITE_USE_EMULATORS === 'true';

interface FirebaseHandles {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let handles: FirebaseHandles | null = null;

/** Created on first use, so demo mode works without any Firebase config. */
export function firebase(): FirebaseHandles {
  if (handles) return handles;
  if (!firebaseConfigured) throw new Error('Firebase is not configured. See docs/FIREBASE_SETUP.md.');
  const app = initializeApp(config);
  const auth = getAuth(app);
  // The local cache keeps the app usable offline and means reopening it only downloads what changed.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (usingEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  handles = { app, auth, db };
  return handles;
}
