import type { Task } from '@homy/core';
import { describe, expect, it } from 'vitest';
import { memoryStore, type Snapshot } from './store';

const nextSnapshot = (store: ReturnType<typeof memoryStore>) =>
  new Promise<Snapshot<Task>>((resolve) => {
    const stop = store.subscribe('tasks', (s) => (stop(), resolve(s)), () => {});
  });

describe('memoryStore (demo mode)', () => {
  it('fills defaults and system fields on create', async () => {
    const store = memoryStore('you@demo.local');
    await store.create('tasks', 't1', { title: 'Dishes', assignee: undefined });
    const { rows } = await nextSnapshot(store);
    expect(rows).toEqual([
      expect.objectContaining({ id: 't1', title: 'Dishes', status: 'todo', priority: 'medium', tags: [], updatedBy: 'you@demo.local' }),
    ]);
    expect(rows[0]).not.toHaveProperty('assignee', undefined);
  });

  it('notifies listeners on update and delete', async () => {
    const store = memoryStore('you@demo.local');
    const seen: string[][] = [];
    store.subscribe('tasks', (s) => seen.push(s.rows.map((r) => `${r.id}:${r.status}`)), () => {});
    await store.create('tasks', 't1', { title: 'A' });
    await store.update('tasks', 't1', { status: 'done' });
    await store.remove('tasks', 't1');
    expect(seen).toEqual([['t1:todo'], ['t1:done'], []]);
  });

  it('rejects updates to deleted items', async () => {
    const store = memoryStore('you@demo.local');
    await expect(store.update('tasks', 'missing', { title: 'x' })).rejects.toThrow('already deleted');
  });
});
