import { LIMITS, nextMemberColor, type Home, type Member } from '@homy/core';
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import type { Profile } from '../auth/AuthContext';

const homes = (db: Firestore) => collection(db, 'homes');

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());

/** Homes this email has been added to. Updates live, so an invite shows up without reloading. */
export function watchMyHomes(
  db: Firestore,
  email: string,
  onData: (homes: Home[]) => void,
  onError: (e: unknown) => void,
): () => void {
  return onSnapshot(
    query(homes(db), where('memberEmails', 'array-contains', normalizeEmail(email))),
    (snap) => onData(snap.docs.map((d) => ({ ...(d.data() as Omit<Home, 'id'>), id: d.id }))),
    onError,
  );
}

export function watchHome(db: Firestore, homeId: string, onData: (home: Home | null) => void, onError: (e: unknown) => void) {
  return onSnapshot(
    doc(homes(db), homeId),
    (d) => onData(d.exists() ? { ...(d.data() as Omit<Home, 'id'>), id: d.id } : null),
    onError,
  );
}

export async function createHome(db: Firestore, user: Profile, name: string): Promise<string> {
  const ref = doc(homes(db));
  const home: Omit<Home, 'id'> = {
    name: name.trim().slice(0, LIMITS.homeName) || 'Our home',
    memberEmails: [user.email],
    ownerUid: user.uid,
    createdAt: new Date().toISOString(),
  };
  await setDoc(ref, home);
  return ref.id;
}

export const renameHome = (db: Firestore, homeId: string, name: string) =>
  updateDoc(doc(homes(db), homeId), { name: name.trim().slice(0, LIMITS.homeName) });

export const inviteEmail = (db: Firestore, homeId: string, email: string) =>
  updateDoc(doc(homes(db), homeId), { memberEmails: arrayUnion(normalizeEmail(email)) });

export const uninviteEmail = (db: Firestore, homeId: string, email: string) =>
  updateDoc(doc(homes(db), homeId), { memberEmails: arrayRemove(normalizeEmail(email)) });

/**
 * Makes sure the signed-in person has a profile in this home (name, colour shown on tasks).
 * Runs every time a home opens. The first time is what "joining" a home means.
 */
export async function ensureMember(db: Firestore, homeId: string, user: Profile): Promise<Member[]> {
  const members = collection(db, 'homes', homeId, 'members');
  const all = (await getDocs(members)).docs.map((d) => ({ ...(d.data() as Member), id: d.id }));
  if (all.some((m) => m.id === user.uid)) return all;

  const now = new Date().toISOString();
  const me: Member = {
    id: user.uid,
    name: user.name.slice(0, LIMITS.memberName),
    email: user.email,
    color: nextMemberColor(all),
    createdAt: now,
    updatedAt: now,
    updatedBy: user.email,
  };
  await setDoc(doc(members, user.uid), me);
  return [...all, me];
}

export async function homeExists(db: Firestore, homeId: string): Promise<boolean> {
  try {
    return (await getDoc(doc(homes(db), homeId))).exists();
  } catch {
    return false;
  }
}
