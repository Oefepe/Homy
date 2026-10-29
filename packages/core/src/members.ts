import type { Member } from './tables';

/** Colors handed out to members in join order. */
export const MEMBER_COLORS = ['#2f80ed', '#eb5757', '#27ae60', '#f2994a', '#9b51e0', '#56ccf2'] as const;

export function nextMemberColor(members: readonly Member[]): string {
  return MEMBER_COLORS[members.length % MEMBER_COLORS.length]!;
}

export function findMember(members: readonly Member[], email: string): Member | undefined {
  const target = email.trim().toLowerCase();
  return members.find((m) => m.email.trim().toLowerCase() === target);
}

/** "Ana Souza" -> "AS", "ana@x.com" -> "A". */
export function initials(nameOrEmail: string): string {
  const base = nameOrEmail.split('@')[0] ?? '';
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]![0], parts[parts.length - 1]![0]] : [parts[0]?.[0]];
  return letters.join('').toUpperCase() || '?';
}

export function displayName(member: Pick<Member, 'name' | 'email'>): string {
  return member.name.trim() || member.email.split('@')[0] || member.email;
}

/** Identity used by demo mode (no Google account; data lives in the browser tab and resets on reload). */
export const DEMO_USER = { email: 'you@demo.local', name: 'You' } as const;
export const DEMO_PARTNER = { email: 'partner@demo.local', name: 'Partner' } as const;
