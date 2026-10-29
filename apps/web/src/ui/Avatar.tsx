import { displayName, initials, type Member } from '@homy/core';

export function Avatar({ member, size = 22 }: { member?: Pick<Member, 'name' | 'email' | 'color'>; size?: number }) {
  if (!member) {
    return (
      <span className="avatar avatar-empty" style={{ width: size, height: size }} title="Anyone">
        ?
      </span>
    );
  }
  const name = displayName(member);
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, background: member.color, fontSize: size * 0.42 }}
      title={name}
      aria-label={name}
    >
      {initials(member.name || member.email)}
    </span>
  );
}
