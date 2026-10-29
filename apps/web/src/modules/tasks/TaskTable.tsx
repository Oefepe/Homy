import { displayName, findMember, STATUS_LABELS, type Member, type Task } from '@homy/core';
import { Avatar } from '../../ui/Avatar';
import { DueChip, PriorityChip, Tags } from './TaskBits';

interface Props {
  tasks: Task[];
  members: Member[];
  today: string;
  onOpen(id: string): void;
  onToggleDone(task: Task): void;
}

export function TaskTable({ tasks, members, today, onOpen, onToggleDone }: Props) {
  if (tasks.length === 0) return <p className="empty">Nothing here. Add a task with “New task”.</p>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th aria-label="Done" />
            <th>Name</th>
            <th>Status</th>
            <th>Assignee</th>
            <th>Due</th>
            <th>Priority</th>
            <th>Tags</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const member = task.assignee ? findMember(members, task.assignee) : undefined;
            return (
              <tr key={task.id} onClick={() => onOpen(task.id)} className={task.status === 'done' ? 'row-done' : ''}>
                <td onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={task.status === 'done'}
                    onChange={() => onToggleDone(task)}
                    aria-label={`Mark "${task.title}" done`}
                  />
                </td>
                <td className="cell-title">{task.title || <span className="muted">Untitled</span>}</td>
                <td>
                  <span className={`status-pill status-${task.status}`}>{STATUS_LABELS[task.status]}</span>
                </td>
                <td>
                  {member ? (
                    <span className="with-avatar">
                      <Avatar member={member} size={20} /> {displayName(member)}
                    </span>
                  ) : (
                    <span className="muted">{task.assignee || '—'}</span>
                  )}
                </td>
                <td>
                  <DueChip task={task} today={today} />
                </td>
                <td>
                  <PriorityChip task={task} />
                </td>
                <td>
                  <Tags tags={task.tags} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
