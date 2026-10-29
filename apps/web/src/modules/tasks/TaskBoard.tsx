import { STATUS_LABELS, TASK_STATUSES, type Member, type Task, type TaskStatus } from '@homy/core';
import { useState, type DragEvent, type FormEvent } from 'react';
import { Assignee, DueChip, PriorityChip, Tags } from './TaskBits';

interface Props {
  tasks: Task[];
  members: Member[];
  today: string;
  onOpen(id: string): void;
  onMove(id: string, status: TaskStatus): void;
  onQuickAdd(title: string, status: TaskStatus): void;
}

function QuickAdd({ status, onAdd }: { status: TaskStatus; onAdd: Props['onQuickAdd'] }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim()) onAdd(title.trim(), status);
    setTitle('');
  };

  if (!open) {
    return (
      <button className="add-row" onClick={() => setOpen(true)}>
        + New
      </button>
    );
  }
  return (
    <form onSubmit={submit}>
      <input
        autoFocus
        className="input card-input"
        placeholder="Type a name, press Enter"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => {
          if (title.trim()) onAdd(title.trim(), status);
          setTitle('');
          setOpen(false);
        }}
        onKeyDown={(e) => e.key === 'Escape' && (setTitle(''), setOpen(false))}
      />
    </form>
  );
}

export function TaskBoard({ tasks, members, today, onOpen, onMove, onQuickAdd }: Props) {
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null);

  const drop = (status: TaskStatus) => (e: DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData('text/homy-task');
    const task = tasks.find((t) => t.id === id);
    if (task && task.status !== status) onMove(id, status);
  };

  return (
    <div className="board">
      {TASK_STATUSES.map((status) => {
        const column = tasks.filter((t) => t.status === status);
        return (
          <section
            key={status}
            className={`board-col${dragOver === status ? ' drag-over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(status);
            }}
            onDragLeave={() => setDragOver((s) => (s === status ? null : s))}
            onDrop={drop(status)}
            aria-label={STATUS_LABELS[status]}
          >
            <header className="board-col-head">
              <span className={`status-pill status-${status}`}>{STATUS_LABELS[status]}</span>
              <span className="muted small">{column.length}</span>
            </header>
            {column.map((task) => (
              <article
                key={task.id}
                className={`card${task.status === 'done' ? ' card-done' : ''}`}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/homy-task', task.id)}
                onClick={() => onOpen(task.id)}
                onKeyDown={(e) => e.key === 'Enter' && onOpen(task.id)}
                tabIndex={0}
              >
                <div className="card-title">{task.title || <span className="muted">Untitled</span>}</div>
                <div className="card-meta">
                  <PriorityChip task={task} />
                  <DueChip task={task} today={today} />
                  <Tags tags={task.tags} />
                  <span className="spacer" />
                  <Assignee task={task} members={members} />
                </div>
              </article>
            ))}
            <QuickAdd status={status} onAdd={onQuickAdd} />
          </section>
        );
      })}
    </div>
  );
}
