import {
  displayName,
  findMember,
  PRIORITY_LABELS,
  STATUS_LABELS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type Member,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '@homy/core';
import { useEffect, useState, type FormEvent } from 'react';

export type TaskDraft = Pick<Task, 'title' | 'status' | 'priority' | 'assignee' | 'dueDate' | 'tags' | 'notes'>;

const parseTags = (text: string) =>
  text
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

interface Props {
  /** Existing task to edit, or undefined to create a new one. */
  task?: Task;
  initial: TaskDraft;
  members: Member[];
  onClose(): void;
  onCreate(draft: TaskDraft): void;
  onUpdate(patch: Partial<TaskDraft>): void;
  onDelete(): void;
}

/**
 * Side panel for one task. Editing an existing task saves each field as you go
 * (like Notion); a new task is saved with the Create button.
 */
export function TaskDrawer({ task, initial, members, onClose, onCreate, onUpdate, onDelete }: Props) {
  const isNew = !task;
  const [draft, setDraft] = useState<TaskDraft>(initial);
  const [tagText, setTagText] = useState(initial.tags.join(', '));
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  /** Updates the draft, and saves right away for existing tasks. */
  const set = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K], save = true) => {
    setDraft((d) => ({ ...d, [key]: value }));
    if (!isNew && save) onUpdate({ [key]: value });
  };
  /** Saves a text field on blur, only if it changed. */
  const commit = <K extends 'title' | 'notes'>(key: K) => {
    if (!isNew && task && draft[key] !== task[key]) onUpdate({ [key]: draft[key] });
  };
  const commitTags = () => {
    const tags = parseTags(tagText);
    setDraft((d) => ({ ...d, tags }));
    if (!isNew && task && tags.join(',') !== task.tags.join(',')) onUpdate({ tags });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (isNew) {
      if (!draft.title.trim()) return;
      onCreate({ ...draft, title: draft.title.trim(), tags: parseTags(tagText) });
    }
  };

  const editor = task?.updatedBy ? findMember(members, task.updatedBy) : undefined;

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={isNew ? 'New task' : 'Edit task'}>
        <form onSubmit={submit} className="drawer-form">
          <div className="drawer-top">
            <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
              ✕
            </button>
          </div>

          <input
            className="title-input"
            placeholder="Untitled"
            autoFocus={isNew}
            value={draft.title}
            onChange={(e) => set('title', e.target.value, false)}
            onBlur={() => commit('title')}
            aria-label="Task name"
          />

          <dl className="props">
            <dt>Status</dt>
            <dd>
              <select className="select" value={draft.status} onChange={(e) => set('status', e.target.value as TaskStatus)}>
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </dd>

            <dt>Assignee</dt>
            <dd>
              <select className="select" value={draft.assignee} onChange={(e) => set('assignee', e.target.value)}>
                <option value="">Anyone</option>
                {members.map((m) => (
                  <option key={m.id} value={m.email}>
                    {displayName(m)}
                  </option>
                ))}
                {draft.assignee && !findMember(members, draft.assignee) && (
                  <option value={draft.assignee}>{draft.assignee}</option>
                )}
              </select>
            </dd>

            <dt>Due</dt>
            <dd className="due-field">
              <input
                type="date"
                className="input"
                value={draft.dueDate ?? ''}
                onChange={(e) => set('dueDate', e.target.value || null)}
              />
              {draft.dueDate && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('dueDate', null)}>
                  Clear
                </button>
              )}
            </dd>

            <dt>Priority</dt>
            <dd>
              <select className="select" value={draft.priority} onChange={(e) => set('priority', e.target.value as TaskPriority)}>
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </dd>

            <dt>Tags</dt>
            <dd>
              <input
                className="input"
                placeholder="groceries, weekly"
                value={tagText}
                onChange={(e) => setTagText(e.target.value)}
                onBlur={commitTags}
              />
            </dd>
          </dl>

          <textarea
            className="notes"
            placeholder="Add notes…"
            value={draft.notes}
            onChange={(e) => set('notes', e.target.value, false)}
            onBlur={() => commit('notes')}
            rows={8}
            aria-label="Notes"
          />

          <footer className="drawer-foot">
            {isNew ? (
              <>
                <button type="submit" className="btn btn-primary" disabled={!draft.title.trim()}>
                  Create task
                </button>
                <button type="button" className="btn btn-ghost" onClick={onClose}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                <span className="muted small">
                  Edited {new Date(task.updatedAt).toLocaleString()}
                  {task.updatedBy && ` by ${editor ? displayName(editor) : task.updatedBy}`}
                </span>
                <button
                  type="button"
                  className={`btn btn-sm ${confirmDelete ? 'btn-danger' : 'btn-ghost'}`}
                  onClick={() => (confirmDelete ? onDelete() : setConfirmDelete(true))}
                  onBlur={() => setConfirmDelete(false)}
                >
                  {confirmDelete ? 'Click again to delete' : 'Delete'}
                </button>
              </>
            )}
          </footer>
        </form>
      </aside>
    </div>
  );
}
