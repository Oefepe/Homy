import { displayName, type Member } from '@homy/core';
import { Avatar } from './Avatar';

/** Toggle chips for choosing people. An empty selection means everyone. */
export function PeoplePicker({ members, value, onChange, label = 'Who' }: { members: Member[]; value: string[]; onChange: (emails: string[]) => void; label?: string }) {
  return (
    <>
      <div className="people-picker" role="group" aria-label={label}>
        {members.map((m) => {
          const on = value.includes(m.email);
          return (
            <button
              key={m.id}
              type="button"
              className={`person-chip${on ? ' on' : ''}`}
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((p) => p !== m.email) : [...value, m.email])}
            >
              <Avatar member={m} size={18} /> {displayName(m)}
            </button>
          );
        })}
      </div>
      <span className="muted small">{value.length === 0 ? 'Everyone' : 'Only the people selected'}</span>
    </>
  );
}
