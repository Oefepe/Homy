import { daysBetween } from './dates';
import type { Task, TaskPriority, TaskStatus } from './tables';

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To do',
  doing: 'In progress',
  done: 'Done',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export type DueState = 'overdue' | 'today' | 'soon' | 'later' | 'none';

/** How urgent a task's due date is relative to `today` (YYYY-MM-DD). Done tasks are never overdue. */
export function dueState(task: Pick<Task, 'dueDate' | 'status'>, today: string): DueState {
  if (!task.dueDate) return 'none';
  const days = daysBetween(today, task.dueDate);
  if (days < 0) return task.status === 'done' ? 'later' : 'overdue';
  if (days === 0) return 'today';
  if (days <= 2) return 'soon';
  return 'later';
}

/** Due date first (no date last), then priority, then oldest first. */
export function compareTasks(a: Task, b: Task): number {
  if (a.dueDate !== b.dueDate) {
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (byPriority !== 0) return byPriority;
  return a.createdAt.localeCompare(b.createdAt);
}

export interface TaskFilter {
  /** Member email, 'all', or 'unassigned'. */
  assignee: string;
  showDone: boolean;
  search: string;
}

export const DEFAULT_TASK_FILTER: TaskFilter = { assignee: 'all', showDone: true, search: '' };

export function filterTasks(tasks: readonly Task[], filter: TaskFilter): Task[] {
  const q = filter.search.trim().toLowerCase();
  return tasks.filter((t) => {
    if (!filter.showDone && t.status === 'done') return false;
    if (filter.assignee === 'unassigned' && t.assignee) return false;
    if (filter.assignee !== 'all' && filter.assignee !== 'unassigned' && t.assignee !== filter.assignee) {
      return false;
    }
    if (q) {
      const haystack = [t.title, t.notes, ...t.tags].join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/** The fields to write when a task moves to `status` (keeps `completedAt` in sync). */
export function statusPatch(status: TaskStatus, nowIso: string): Pick<Task, 'status' | 'completedAt'> {
  return { status, completedAt: status === 'done' ? nowIso : null };
}

/** Distinct tags across tasks, most used first. */
export function collectTags(tasks: readonly Task[]): string[] {
  const counts = new Map<string, number>();
  for (const t of tasks) for (const tag of t.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}
