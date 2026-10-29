import { FirebaseError } from 'firebase/app';

/**
 * A sentence a non-technical person can act on.
 * `where` changes the advice for "permission denied": on the setup screen (listing or creating homes)
 * it can't be about membership, so the likely cause is that the security rules aren't deployed.
 */
export function describeError(error: unknown, email?: string, where: 'home' | 'setup' = 'home'): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'permission-denied':
        return where === 'setup'
          ? "Homy's database refused the request. If Homy was just set up, its security rules aren't deployed yet: run `pnpm release:rules` (see docs/FIREBASE_SETUP.md)."
          : `${email ?? 'This account'} isn't a member of this home, or that change isn't allowed. Ask a member to add your email in Settings.`;
      case 'not-found':
        return 'That item was already deleted, maybe by someone else.';
      case 'unavailable':
        return 'You seem to be offline. Changes are saved on this device and sync when you reconnect.';
      case 'resource-exhausted':
        return 'Homy hit its free daily limit on Firebase. It resets at midnight Pacific time.';
      case 'unauthenticated':
        return 'You were signed out. Sign in again to keep syncing.';
      default:
        return error.message;
    }
  }
  return error instanceof Error ? error.message : String(error);
}
