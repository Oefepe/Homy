import { LIMITS, type Home } from '@homy/core';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { createHome, watchMyHomes } from '../data/homes';
import { firebase } from '../firebase';
import { describeError } from '../lib/errors';
import { Screen, Spinner } from '../ui/Screen';

/**
 * Shown after sign-in until a home is chosen. Lists homes this email was added to (live, so a
 * partner's invite appears on its own) and lets you create a new one.
 */
export function HomeSetupPage({ onChoose }: { onChoose: (homeId: string) => void }) {
  const auth = useAuth();
  const user = auth.user!;
  const [homes, setHomes] = useState<Home[] | null>(null);
  const [name, setName] = useState('Our home');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      watchMyHomes(firebase().db, user.email, setHomes, (e) => {
        setHomes([]);
        setError(describeError(e, user.email, 'setup'));
      }),
    [user.email],
  );

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      onChoose(await createHome(firebase().db, user, name));
    } catch (err) {
      setError(describeError(err, user.email, 'setup'));
      setCreating(false);
    }
  };

  return (
    <Screen title="Set up your home" wide>
      <p className="muted">
        Signed in as <strong>{user.email}</strong>.
      </p>

      {homes === null ? (
        <Spinner label="Looking for your homes…" />
      ) : (
        homes.length > 0 && (
          <section className="choice">
            <h2>{homes.length === 1 ? 'You were added to a home' : 'Your homes'}</h2>
            <ul className="home-list">
              {homes.map((h) => (
                <li key={h.id}>
                  <span>
                    <strong>{h.name}</strong>
                    <span className="muted small"> · {h.memberEmails.length} {h.memberEmails.length === 1 ? 'person' : 'people'}</span>
                  </span>
                  <button className="btn btn-primary btn-sm" onClick={() => onChoose(h.id)}>
                    Open
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      )}

      <section className="choice">
        <h2>Starting fresh?</h2>
        <p className="muted">Create your home, then invite your partner by email from Settings.</p>
        <form className="inline-form" onSubmit={(e) => void create(e)}>
          <input
            className="input"
            value={name}
            maxLength={LIMITS.homeName}
            onChange={(e) => setName(e.target.value)}
            aria-label="Home name"
          />
          <button className="btn btn-primary" type="submit" disabled={creating || !name.trim()}>
            {creating ? 'Creating…' : 'Create home'}
          </button>
        </form>
      </section>

      <section className="choice">
        <h2>Your partner already made one?</h2>
        <p className="muted">
          Ask them to add <strong>{user.email}</strong> under Settings → People. It shows up here by itself.
        </p>
      </section>

      {error && <p className="error-text">{error}</p>}
      <button className="btn btn-ghost" onClick={auth.signOut}>
        Sign out
      </button>
    </Screen>
  );
}
