import { addDays, dueState, findMember, PRIORITY_LABELS, type Member, type Task } from '@homy/core';
import { Avatar } from '../../ui/Avatar';

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

export function formatDue(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  if (date === addDays(today, -1)) return 'Yesterday';
  const [y, m, d] = date.split('-').map(Number);
  return weekday.format(new Date(y!, m! - 1, d!));
}

export function DueChip({ task, today }: { task: Task; today: string }) {
  if (!task.dueDate) return null;
  return <span className={`chip due-${dueState(task, today)}`}>📅 {formatDue(task.dueDate, today)}</span>;
}

export function PriorityChip({ task }: { task: Task }) {
  if (task.priority === 'medium') return null;
  return <span className={`chip prio-${task.priority}`}>{PRIORITY_LABELS[task.priority]}</span>;
}

export function Tags({ tags }: { tags: string[] }) {
  return (
    <>
      {tags.map((t) => (
        <span key={t} className="chip tag">
          {t}
        </span>
      ))}
    </>
  );
}

export function Assignee({ task, members, size }: { task: Task; members: Member[]; size?: number }) {
  if (!task.assignee) return null;
  const member = findMember(members, task.assignee);
  return <Avatar member={member ?? { name: task.assignee, email: task.assignee, color: '#9b9a97' }} size={size} />;
}
