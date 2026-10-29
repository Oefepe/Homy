import {
  compareTasks,
  DEFAULT_TASK_FILTER,
  displayName,
  dueState,
  filterTasks,
  statusPatch,
  toISODate,
  type Task,
  type TaskFilter,
  type TaskStatus,
} from '@homy/core';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { describeError } from '../../lib/errors';
import { useStoredState } from '../../lib/storage';
import { Spinner } from '../../ui/Screen';
import { useMembers } from '../../workspace/collections';
import { useWorkspace } from '../../workspace/WorkspaceContext';
import { useTaskMutations, useTasks } from './api';
import { TaskBoard } from './TaskBoard';
import { TaskDrawer, type TaskDraft } from './TaskDrawer';
import { TaskTable } from './TaskTable';

type View = 'board' | 'table';

const EMPTY_DRAFT: TaskDraft = {
  title: '',
  status: 'todo',
  priority: 'medium',
  assignee: '',
  dueDate: null,
  tags: [],
  notes: '',
};

export function TasksPage() {
  const ws = useWorkspace();
  const tasksQuery = useTasks();
  const members = useMembers();
  const mutate = useTaskMutations();
  const [view, setView] = useStoredState<View>('homy.tasks.view', 'board');
  const [filter, setFilter] = useStoredState<TaskFilter>('homy.tasks.filter', DEFAULT_TASK_FILTER);
  const [params, setParams] = useSearchParams();
  const today = toISODate(new Date());

  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const visible = useMemo(() => filterTasks(tasks, filter).sort(compareTasks), [tasks, filter]);
  const overdue = tasks.filter((t) => dueState(t, today) === 'overdue').length;

  const openId = params.get('task');
  const creating = params.get('new') === '1';
  const openTask = openId ? tasks.find((t) => t.id === openId) : undefined;

  const closeDrawer = useCallback(() => setParams({}, { replace: true }), [setParams]);
  const open = (id: string) => setParams({ task: id });

  const changeStatus = (id: string, status: TaskStatus) => mutate.update(id, statusPatch(status, new Date().toISOString()));
  const toggleDone = (task: Task) => changeStatus(task.id, task.status === 'done' ? 'todo' : 'done');
  const quickAdd = (title: string, status: TaskStatus) =>
    mutate.create({
      title,
      ...statusPatch(status, new Date().toISOString()),
      assignee: filter.assignee.includes('@') ? filter.assignee : '',
    });

  const setF = (patch: Partial<TaskFilter>) => setFilter({ ...filter, ...patch });

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-title-row">
          <h1>
            <span aria-hidden>✅</span> Tasks
          </h1>
          {tasksQuery.isFetching && !tasksQuery.isPending && <span className="sync-dot" title="Syncing…" />}
        </div>
        <p className="muted">
          {tasks.filter((t) => t.status !== 'done').length} open
          {overdue > 0 && <span className="overdue-count"> · {overdue} overdue</span>}
        </p>
      </header>

      <div className="toolbar">
        <div className="tabs" role="tablist">
          {(['board', 'table'] as const).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className={`tab${view === v ? ' active' : ''}`} onClick={() => setView(v)}>
              {v === 'board' ? '▦ Board' : '☰ Table'}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <input
          className="input input-search"
          type="search"
          placeholder="Search"
          value={filter.search}
          onChange={(e) => setF({ search: e.target.value })}
          aria-label="Search tasks"
        />
        <select className="select" value={filter.assignee} onChange={(e) => setF({ assignee: e.target.value })} aria-label="Assignee filter">
          <option value="all">Everyone</option>
          {members.map((m) => (
            <option key={m.id} value={m.email}>
              {m.id === ws.me.id ? 'Mine' : displayName(m)}
            </option>
          ))}
          <option value="unassigned">Unassigned</option>
        </select>
        <label className="toggle">
          <input type="checkbox" checked={!filter.showDone} onChange={(e) => setF({ showDone: !e.target.checked })} />
          Hide done
        </label>
        <button className="btn btn-primary" onClick={() => setParams({ new: '1' })}>
          New task
        </button>
      </div>

      {tasksQuery.isPending ? (
        <Spinner label="Loading tasks…" />
      ) : tasksQuery.isError && tasks.length === 0 ? (
        <p className="error-text">{describeError(tasksQuery.error, ws.me.email, 'module')}</p>
      ) : view === 'board' ? (
        <TaskBoard tasks={visible} members={members} today={today} onOpen={open} onMove={changeStatus} onQuickAdd={quickAdd} />
      ) : (
        <TaskTable tasks={visible} members={members} today={today} onOpen={open} onToggleDone={toggleDone} />
      )}

      {(creating || openTask) && (
        <TaskDrawer
          key={openTask?.id ?? 'new'}
          task={openTask}
          initial={openTask ?? { ...EMPTY_DRAFT, assignee: filter.assignee.includes('@') ? filter.assignee : '' }}
          members={members}
          onClose={closeDrawer}
          onCreate={(draft) => {
            mutate.create({ ...draft, ...statusPatch(draft.status, new Date().toISOString()) });
            closeDrawer();
          }}
          onUpdate={(patch) => {
            if (!openTask) return;
            mutate.update(openTask.id, patch.status ? { ...patch, ...statusPatch(patch.status, new Date().toISOString()) } : patch);
          }}
          onDelete={() => {
            if (openTask) mutate.remove(openTask.id);
            closeDrawer();
          }}
        />
      )}
    </div>
  );
}
