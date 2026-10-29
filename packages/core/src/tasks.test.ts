import { describe, expect, it } from 'vitest';
import {
  addDays,
  collectTags,
  compareTasks,
  DEFAULT_TASK_FILTER,
  dueState,
  filterTasks,
  initials,
  statusPatch,
  type Task,
} from './index';

let seq = 0;
function task(over: Partial<Task> = {}): Task {
  seq++;
  return {
    id: `t${seq}`,
    title: `Task ${seq}`,
    status: 'todo',
    priority: 'medium',
    assignee: '',
    dueDate: null,
    tags: [],
    notes: '',
    completedAt: null,
    createdAt: `2026-10-0${seq % 9}T00:00:00Z`,
    updatedAt: '',
    updatedBy: '',
    ...over,
  };
}

const today = '2026-10-19';

describe('dueState', () => {
  it('classifies due dates', () => {
    expect(dueState(task(), today)).toBe('none');
    expect(dueState(task({ dueDate: '2026-10-18' }), today)).toBe('overdue');
    expect(dueState(task({ dueDate: '2026-10-18', status: 'done' }), today)).toBe('later');
    expect(dueState(task({ dueDate: today }), today)).toBe('today');
    expect(dueState(task({ dueDate: addDays(today, 2) }), today)).toBe('soon');
    expect(dueState(task({ dueDate: addDays(today, 3) }), today)).toBe('later');
  });

  it('handles month boundaries', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
  });
});

describe('compareTasks', () => {
  it('sorts by due date, then priority, with undated last', () => {
    const a = task({ title: 'undated high', priority: 'high' });
    const b = task({ title: 'tomorrow low', dueDate: '2026-10-20', priority: 'low' });
    const c = task({ title: 'tomorrow high', dueDate: '2026-10-20', priority: 'high' });
    const d = task({ title: 'today', dueDate: today });
    expect([a, b, c, d].sort(compareTasks).map((t) => t.title)).toEqual([
      'today',
      'tomorrow high',
      'tomorrow low',
      'undated high',
    ]);
  });
});

describe('filterTasks', () => {
  const tasks = [
    task({ title: 'Buy milk', assignee: 'a@x.com', tags: ['groceries'] }),
    task({ title: 'Fix sink', assignee: 'b@x.com', status: 'done' }),
    task({ title: 'Call mom', notes: 'about Sunday lunch' }),
  ];

  it('filters by assignee, done, and search text', () => {
    const titles = (f: Partial<typeof DEFAULT_TASK_FILTER>) =>
      filterTasks(tasks, { ...DEFAULT_TASK_FILTER, ...f }).map((t) => t.title);
    expect(titles({})).toHaveLength(3);
    expect(titles({ assignee: 'a@x.com' })).toEqual(['Buy milk']);
    expect(titles({ assignee: 'unassigned' })).toEqual(['Call mom']);
    expect(titles({ showDone: false })).toEqual(['Buy milk', 'Call mom']);
    expect(titles({ search: 'GROCER' })).toEqual(['Buy milk']);
    expect(titles({ search: 'sunday' })).toEqual(['Call mom']);
  });
});

describe('helpers', () => {
  it('sets and clears completedAt with status', () => {
    expect(statusPatch('done', 'now')).toEqual({ status: 'done', completedAt: 'now' });
    expect(statusPatch('todo', 'now')).toEqual({ status: 'todo', completedAt: null });
  });

  it('collects tags by frequency', () => {
    expect(collectTags([task({ tags: ['b', 'a'] }), task({ tags: ['a'] })])).toEqual(['a', 'b']);
  });

  it('makes initials', () => {
    expect(initials('Ana Souza')).toBe('AS');
    expect(initials('felipe.petersen@gmail.com')).toBe('FP');
    expect(initials('bob')).toBe('B');
    expect(initials('')).toBe('?');
  });
});
