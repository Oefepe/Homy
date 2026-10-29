import { useAuth } from '../auth/AuthContext';
import { firebaseConfigured } from '../firebase';
import { Screen } from '../ui/Screen';

export function WelcomePage() {
  const auth = useAuth();
  return (
    <Screen title="Welcome to Homy">
      <p className="muted">Tasks, money, plans and meals for your home, shared between the two of you and synced live.</p>

      {firebaseConfigured ? (
        <button className="btn btn-primary btn-block" disabled={auth.busy} onClick={() => void auth.signIn()}>
          {auth.busy ? 'Waiting for Google…' : 'Continue with Google'}
        </button>
      ) : (
        <div className="callout">
          <strong>Firebase isn't set up in this build.</strong>
          <p className="muted small">
            Add the web app config to <code>apps/web/.env.local</code> (see <code>docs/FIREBASE_SETUP.md</code>) and
            restart.
          </p>
        </div>
      )}

      <button className="btn btn-block" onClick={auth.startDemo}>
        Try the demo (sample data, nothing is saved)
      </button>

      {auth.error && <p className="error-text">{auth.error}</p>}
    </Screen>
  );
}
