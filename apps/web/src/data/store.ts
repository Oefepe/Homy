import {
  COLLECTION_DEFAULTS,
  type CollectionName,
  type CollectionTypes,
  type NewOf,
  type PatchOf,
} from '@homy/core';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';

export interface Snapshot<T> {
  rows: T[];
  /** True while some local writes haven't reached the server yet. */
  pending: boolean;
}

/**
 * Everything a home's screens need from the database. Implemented by Firestore for real homes and
 * by an in-memory version for the demo, so the UI doesn't care which one it's talking to.
 *
 * Writes update the local copy immediately (listeners fire straight away). If the server later
 * rejects one, the change is undone in the local copy and the returned promise rejects.
 */
export interface HomeStore {
  subscribe<K extends CollectionName>(
    name: K,
    onData: (snapshot: Snapshot<CollectionTypes[K]>) => void,
    onError: (error: unknown) => void,
  ): () => void;
  create<K extends CollectionName>(name: K, id: string, values: NewOf<CollectionTypes[K]>): Promise<void>;
  update<K extends CollectionName>(name: K, id: string, patch: PatchOf<CollectionTypes[K]>): Promise<void>;
  remove(name: CollectionName, id: string): Promise<void>;
}

/** Firestore rejects `undefined` fields. */
function clean<T extends object>(values: T): T {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)) as T;
}

function newDocument<K extends CollectionName>(name: K, id: string, values: NewOf<CollectionTypes[K]>, actor: string) {
  const now = new Date().toISOString();
  return { ...COLLECTION_DEFAULTS[name], ...clean(values), id, createdAt: now, updatedAt: now, updatedBy: actor };
}

export function firestoreStore(db: Firestore, homeId: string, actor: string): HomeStore {
  const col = (name: CollectionName) => collection(db, 'homes', homeId, name);
  return {
    subscribe(name, onData, onError) {
      return onSnapshot(
        col(name),
        { includeMetadataChanges: true },
        (snap) =>
          onData({
            rows: snap.docs.map((d) => ({ ...COLLECTION_DEFAULTS[name], ...d.data(), id: d.id }) as never),
            pending: snap.metadata.hasPendingWrites,
          }),
        onError,
      );
    },
    async create(name, id, values) {
      await setDoc(doc(col(name), id), newDocument(name, id, values, actor));
    },
    async update(name, id, patch) {
      await updateDoc(doc(col(name), id), { ...clean(patch), updatedAt: new Date().toISOString(), updatedBy: actor });
    },
    async remove(name, id) {
      await deleteDoc(doc(col(name), id));
    },
  };
}

/** In-memory home for demo mode. Resets when the page reloads. */
export function memoryStore(actor: string, seed: Partial<{ [K in CollectionName]: CollectionTypes[K][] }> = {}): HomeStore {
  const data = new Map<CollectionName, Map<string, Record<string, unknown>>>();
  const listeners = new Map<CollectionName, Set<(s: Snapshot<never>) => void>>();
  const table = (name: CollectionName) => {
    let t = data.get(name);
    if (!t) {
      t = new Map((seed[name] ?? []).map((row) => [row.id, { ...row }]));
      data.set(name, t);
    }
    return t;
  };
  const emit = (name: CollectionName) => {
    const rows = [...table(name).values()].map((r) => ({ ...r })) as never[];
    for (const fn of listeners.get(name) ?? []) fn({ rows, pending: false });
  };
  return {
    subscribe(name, onData) {
      const set = listeners.get(name) ?? new Set();
      listeners.set(name, set);
      // Deliver the current rows asynchronously (like Firestore), unless a change already did.
      let delivered = false;
      const fn = (s: Snapshot<never>) => {
        delivered = true;
        (onData as (s: Snapshot<never>) => void)(s);
      };
      set.add(fn);
      queueMicrotask(() => {
        if (set.has(fn) && !delivered) fn({ rows: [...table(name).values()].map((r) => ({ ...r })) as never[], pending: false });
      });
      return () => set.delete(fn);
    },
    async create(name, id, values) {
      table(name).set(id, newDocument(name, id, values, actor));
      emit(name);
    },
    async update(name, id, patch) {
      const row = table(name).get(id);
      if (!row) throw new Error('That item was already deleted.');
      table(name).set(id, { ...row, ...clean(patch), updatedAt: new Date().toISOString(), updatedBy: actor });
      emit(name);
    },
    async remove(name, id) {
      table(name).delete(id);
      emit(name);
    },
  };
}
