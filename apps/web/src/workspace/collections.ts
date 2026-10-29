import type { CollectionName, CollectionTypes, Member, NewOf, PatchOf } from '@homy/core';
import { useEffect, useMemo, useState } from 'react';
import { describeError } from '../lib/errors';
import { useToast } from '../ui/Toast';
import { useWorkspace } from './WorkspaceContext';

interface CollectionState<T> {
  data: T[] | undefined;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  /** Local changes are still being saved. */
  isFetching: boolean;
}

/** Live list of one collection in the current home. Updates as soon as anyone changes it. */
export function useCollection<K extends CollectionName>(name: K): CollectionState<CollectionTypes[K]> {
  const { store } = useWorkspace();
  const [state, setState] = useState<CollectionState<CollectionTypes[K]>>({
    data: undefined,
    isPending: true,
    isError: false,
    error: null,
    isFetching: false,
  });

  useEffect(
    () =>
      store.subscribe(
        name,
        ({ rows, pending }) => setState({ data: rows, isPending: false, isError: false, error: null, isFetching: pending }),
        (error) => setState((s) => ({ ...s, isPending: false, isError: true, error })),
      ),
    [store, name],
  );
  return state;
}

/** Create/update/delete. The screen updates immediately; a rejected write is undone with a message. */
export function useCollectionMutations<K extends CollectionName>(name: K) {
  type Row = CollectionTypes[K];
  const { store, me } = useWorkspace();
  const toast = useToast();

  return useMemo(() => {
    const report = (err: unknown) => toast.error(describeError(err, me.email));
    return {
      /** Returns the new document's id right away (generated here, not by the server). */
      create(values: NewOf<Row>): string {
        const id = crypto.randomUUID();
        store.create(name, id, values).catch(report);
        return id;
      },
      update(id: string, patch: PatchOf<Row>): void {
        store.update(name, id, patch).catch(report);
      },
      remove(id: string): void {
        store.remove(name, id).catch(report);
      },
    };
  }, [store, name, me.email, toast]);
}

export function useMembers(): Member[] {
  const { initialMembers } = useWorkspace();
  return useCollection('members').data ?? initialMembers;
}

export const useMemberMutations = () => useCollectionMutations('members');
