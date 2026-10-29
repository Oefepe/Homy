import { displayName, FINANCE_SETTINGS_ID, findMember, LIMITS, MEMBER_COLORS, type FinanceSettings, type Member } from '@homy/core';
import { useFinanceWrites } from '../modules/finances/api';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { inviteEmail, isEmail, normalizeEmail, renameHome, uninviteEmail } from '../data/homes';
import { firebase } from '../firebase';
import { describeError } from '../lib/errors';
import { Avatar } from '../ui/Avatar';
import { useToast } from '../ui/Toast';
import { useCollection, useMemberMutations, useMembers } from '../workspace/collections';
import { useWorkspace } from '../workspace/WorkspaceContext';

function MemberRow({ member, isMe }: { member: Member; isMe: boolean }) {
  const { update } = useMemberMutations();
  const [name, setName] = useState(member.name);

  return (
    <li className="member-row">
      <Avatar member={member} size={28} />
      <input
        className="input input-plain"
        value={name}
        maxLength={LIMITS.memberName}
        placeholder={displayName(member)}
        aria-label={`Name for ${member.email}`}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() !== member.name && update(member.id, { name: name.trim() })}
      />
      <span className="muted small">
        {member.email}
        {isMe && ' (you)'}
      </span>
      <div className="swatches" role="radiogroup" aria-label={`Colour for ${displayName(member)}`}>
        {MEMBER_COLORS.map((c) => (
          <button
            key={c}
            role="radio"
            aria-checked={member.color === c}
            aria-label={c}
            className={`swatch${member.color === c ? ' selected' : ''}`}
            style={{ background: c }}
            onClick={() => update(member.id, { color: c })}
          />
        ))}
      </div>
    </li>
  );
}

/** Home name and who's allowed in. Only for real homes (not the demo). */
function HomePanel() {
  const ws = useWorkspace();
  const toast = useToast();
  const members = useMembers();
  const home = ws.home!;
  const [name, setName] = useState(home.name);
  const [email, setEmail] = useState('');
  const db = firebase().db;
  const report = (e: unknown) => toast.error(describeError(e, ws.me.email));

  const invite = (e: FormEvent) => {
    e.preventDefault();
    const target = normalizeEmail(email);
    if (!isEmail(target)) return toast.error('That doesn’t look like an email address.');
    if (home.memberEmails.includes(target)) return toast.info(`${target} is already invited.`);
    if (home.memberEmails.length >= LIMITS.maxMembers) return toast.error(`A home can have up to ${LIMITS.maxMembers} people.`);
    inviteEmail(db, home.id, target)
      .then(() => toast.info(`Invited ${target}. They’ll see this home after signing in.`))
      .catch(report);
    setEmail('');
  };

  // Invited emails that haven't opened the home yet.
  const pending = home.memberEmails.filter((e) => !findMember(members, e));

  return (
    <>
      <section className="panel">
        <h2>Home</h2>
        <input
          className="input"
          value={name}
          maxLength={LIMITS.homeName}
          aria-label="Home name"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name.trim() !== home.name && renameHome(db, home.id, name).catch(report)}
        />
      </section>

      <section className="panel">
        <h2>Invite someone</h2>
        <p className="muted small">
          Add your partner's Google email. When they sign in to Homy, this home appears for them.
        </p>
        <form className="inline-form" onSubmit={invite}>
          <input
            className="input"
            type="email"
            placeholder="partner@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="Email to invite"
          />
          <button className="btn btn-primary" type="submit" disabled={!email.trim()}>
            Invite
          </button>
        </form>
        {pending.length > 0 && (
          <ul className="invite-list">
            {pending.map((e) => (
              <li key={e}>
                <span>
                  {e} <span className="muted small">· hasn't joined yet</span>
                </span>
                <button className="btn btn-ghost btn-sm" onClick={() => uninviteEmail(db, home.id, e).catch(report)}>
                  Cancel invite
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** How shared expenses are split. One percentage per member; they must add up to 100. */
function SplitPanel() {
  const members = useMembers();
  const query = useCollection('settings');
  if (query.isPending) return null;
  const settings = query.data?.find((s) => s.id === FINANCE_SETTINGS_ID);
  // Re-created when the saved split or the people change, so it never edits stale numbers.
  const key = `${members.map((m) => m.email).join(',')}|${settings?.updatedAt ?? ''}`;
  return <SplitEditor key={key} members={members} settings={settings} />;
}

function SplitEditor({ members, settings }: { members: Member[]; settings: FinanceSettings | undefined }) {
  const ws = useWorkspace();
  const toast = useToast();
  const saved = settings?.shares ?? {};
  const even = Math.floor(100 / Math.max(1, members.length));
  const initial = Object.fromEntries(
    members.map((m, i) => [m.email, saved[m.email] ?? (i === 0 ? 100 - even * (members.length - 1) : even)]),
  );
  const [shares, setShares] = useState<Record<string, number>>(initial);
  const total = members.reduce((a, m) => a + (shares[m.email] ?? 0), 0);
  const changed = members.some((m) => (shares[m.email] ?? 0) !== (saved[m.email] ?? -1));
  const { setShares: save } = useFinanceWrites();

  return (
    <section className="panel">
      <h2>Expense split</h2>
      <p className="muted small">What share of each shared expense each person pays. Used for “who owes whom” in Finances.</p>
      <ul className="split-list">
        {members.map((m) => (
          <li key={m.id}>
            <Avatar member={m} size={22} />
            <span className="split-name">{displayName(m)}</span>
            <input
              className="input split-input"
              type="number"
              min={0}
              max={100}
              value={shares[m.email] ?? 0}
              aria-label={`Share for ${displayName(m)} (%)`}
              onChange={(e) => {
                const value = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
                // With two people, keep the other one in sync so it always adds up to 100.
                const next = { ...shares, [m.email]: value };
                if (members.length === 2) {
                  const other = members.find((x) => x.email !== m.email)!;
                  next[other.email] = 100 - value;
                }
                setShares(next);
              }}
            />
            <span className="muted">%</span>
          </li>
        ))}
      </ul>
      <div className="row-actions">
        <button
          className="btn btn-primary btn-sm"
          disabled={total !== 100 || !changed}
          onClick={() =>
            save(shares, Boolean(settings))
              .then(() => toast.info('Split saved.'))
              .catch((e) => toast.error(describeError(e, ws.me.email)))
          }
        >
          Save split
        </button>
        {total !== 100 && <span className="error-text small">Adds up to {total}%, needs to be 100%.</span>}
      </div>
    </section>
  );
}

export function SettingsPage({ onLeaveHome }: { onLeaveHome: () => void }) {
  const auth = useAuth();
  const ws = useWorkspace();
  const members = useMembers();

  return (
    <div className="page page-narrow">
      <header className="page-head">
        <h1>
          <span aria-hidden>⚙️</span> Settings
        </h1>
      </header>

      {ws.demo ? (
        <section className="panel">
          <h2>Demo</h2>
          <p className="muted">You're in demo mode. Changes stay in this tab and reset when you reload.</p>
        </section>
      ) : (
        <HomePanel />
      )}

      <section className="panel">
        <h2>People</h2>
        <p className="muted small">Everyone who has opened this home. Names and colours show up on tasks.</p>
        <ul className="member-list">
          {members.map((m) => (
            <MemberRow key={`${m.id}-${m.updatedAt}`} member={m} isMe={m.id === ws.me.id} />
          ))}
        </ul>
      </section>

      <SplitPanel />

      <section className="panel">
        <h2>Account</h2>
        <p className="muted small">Signed in as {auth.user?.email}.</p>
        <div className="row-actions">
          {!ws.demo && (
            <button className="btn" onClick={onLeaveHome}>
              Switch home
            </button>
          )}
          <button className="btn" onClick={auth.signOut}>
            {ws.demo ? 'Leave demo' : 'Sign out'}
          </button>
        </div>
      </section>
    </div>
  );
}
