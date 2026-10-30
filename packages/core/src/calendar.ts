import { addDays, daysBetween } from './dates';
import { addMonths, billDueDate, daysInMonth, formatBRL, monthOf } from './finances';
import { EVENT_KINDS, MEAL_SLOTS, MEAL_SLOT_IDS, type Bill, type CalendarEvent, type Meal, type Task } from './tables';

export const eventKindInfo = (id: string) => EVENT_KINDS.find((k) => k.id === id) ?? EVENT_KINDS[0];

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
}

/** Whole months from one YYYY-MM to another. */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return (ty! - fy!) * 12 + (tm! - fm!);
}

/** The day `day` of `month`, moved to the last day for short months (31 -> 30 Nov, 29 Feb -> 28 Feb). */
function dayInMonth(month: string, day: number): string {
  return `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`;
}

/**
 * The days shown for a month: whole weeks, from the week containing the 1st to the week containing
 * the last day. `weekStart` 0 starts weeks on Sunday, 1 on Monday.
 */
export function monthGrid(month: string, weekStart: 0 | 1 = 0): string[] {
  const first = `${month}-01`;
  const last = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const start = addDays(first, -((weekdayOf(first) - weekStart + 7) % 7));
  const end = addDays(last, (weekStart + 6 - weekdayOf(last) + 7) % 7);
  return Array.from({ length: daysBetween(start, end) + 1 }, (_, i) => addDays(start, i));
}

/** Extra days a multi-day event lasts (0 for a one-day event). */
export function eventSpan(event: Pick<CalendarEvent, 'date' | 'endDate'>): number {
  return event.endDate ? Math.max(0, daysBetween(event.date, event.endDate)) : 0;
}

/**
 * Start dates of the occurrences of an event that touch [from, to] (inclusive, YYYY-MM-DD).
 * Monthly and yearly repeats on a day a month doesn't have use that month's last day.
 */
export function occurrenceStarts(event: Pick<CalendarEvent, 'date' | 'endDate' | 'repeat'>, from: string, to: string): string[] {
  const span = eventSpan(event);
  const out: string[] = [];
  const keep = (start: string) => start >= event.date && start <= to && addDays(start, span) >= from;

  if (event.repeat === 'none') {
    if (keep(event.date)) out.push(event.date);
    return out;
  }
  if (event.repeat === 'weekly') {
    const k0 = Math.max(0, Math.ceil((daysBetween(event.date, from) - span) / 7));
    for (let s = addDays(event.date, k0 * 7); s <= to; s = addDays(s, 7)) if (keep(s)) out.push(s);
    return out;
  }
  const step = event.repeat === 'monthly' ? 1 : 12;
  const firstMonth = monthOf(event.date);
  const day = Number(event.date.slice(8, 10));
  // Start from the step just before `from` minus the span, so long events that began earlier still show.
  const k0 = Math.max(0, Math.floor(monthsBetween(firstMonth, monthOf(addDays(from, -span))) / step) - 1);
  for (let k = k0; ; k++) {
    const s = dayInMonth(addMonths(firstMonth, k * step), day);
    if (s > to) break;
    if (keep(s)) out.push(s);
  }
  return out;
}

/** For yearly birthdays and anniversaries: how many years at this occurrence (0 the first time). */
export function yearsAt(event: Pick<CalendarEvent, 'date'>, occurrence: string): number {
  return Number(occurrence.slice(0, 4)) - Number(event.date.slice(0, 4));
}

export function checklistProgress(event: Pick<CalendarEvent, 'checklist'>) {
  return { done: event.checklist.filter((i) => i.done).length, total: event.checklist.length };
}

// ── Combined calendar ───────────────────────────────────────────────────────

export type CalendarSource = 'event' | 'task' | 'bill' | 'meal';
export const CALENDAR_SOURCES: CalendarSource[] = ['event', 'task', 'bill', 'meal'];

/** One thing on one day range of the calendar: an event occurrence, a task due date or a bill due date. */
export interface CalendarItem {
  /** Unique per occurrence. */
  key: string;
  source: CalendarSource;
  /** Id of the event, task or bill. */
  id: string;
  title: string;
  icon: string;
  /** First and last day (the same for one-day items). */
  date: string;
  end: string;
  startTime: string | null;
  endTime: string | null;
  /** Emails it belongs to. Empty means everyone. */
  people: string[];
  /** Task done, bill paid. */
  done: boolean;
  /** Short extra text: "3 years", "R$ 119,90", "2/5 packed"… */
  detail: string;
}

function eventItems(event: CalendarEvent, from: string, to: string): CalendarItem[] {
  const span = eventSpan(event);
  const kind = eventKindInfo(event.kind);
  return occurrenceStarts(event, from, to).map((start) => {
    const years = event.repeat === 'yearly' ? yearsAt(event, start) : 0;
    const { done, total } = checklistProgress(event);
    const detail = [
      years > 0 && (event.kind === 'birthday' || event.kind === 'anniversary') ? `${years} ${years === 1 ? 'year' : 'years'}` : '',
      total > 0 ? `${done}/${total} ✓` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      key: `event:${event.id}:${start}`,
      source: 'event' as const,
      id: event.id,
      title: event.title,
      icon: kind.icon,
      date: start,
      end: addDays(start, span),
      startTime: event.startTime,
      endTime: event.startTime ? event.endTime : null,
      people: event.people,
      done: false,
      detail,
    };
  });
}

function taskItem(task: Task): CalendarItem {
  return {
    key: `task:${task.id}`,
    source: 'task',
    id: task.id,
    title: task.title,
    icon: '✅',
    date: task.dueDate!,
    end: task.dueDate!,
    startTime: null,
    endTime: null,
    people: task.assignee ? [task.assignee] : [],
    done: task.status === 'done',
    detail: task.priority === 'high' ? 'High priority' : '',
  };
}

function billItems(bill: Bill, from: string, to: string): CalendarItem[] {
  const out: CalendarItem[] = [];
  for (let month = monthOf(from); month <= monthOf(to); month = addMonths(month, 1)) {
    const due = billDueDate(bill, month);
    if (due < from || due > to) continue;
    out.push({
      key: `bill:${bill.id}:${month}`,
      source: 'bill',
      id: bill.id,
      title: bill.name,
      icon: '💰',
      date: due,
      end: due,
      startTime: null,
      endTime: null,
      people: bill.payer ? [bill.payer] : [],
      done: bill.paidMonths.includes(month),
      detail: formatBRL(bill.amountCents),
    });
  }
  return out;
}

function mealItem(meal: Meal): CalendarItem {
  const slot = MEAL_SLOTS.find((s) => s.id === meal.slot) ?? MEAL_SLOTS[2];
  return {
    key: `meal:${meal.id}`,
    source: 'meal',
    id: meal.id,
    title: meal.title,
    icon: slot.icon,
    date: meal.date,
    end: meal.date,
    startTime: null,
    endTime: null,
    people: meal.people,
    done: false,
    detail: slot.label,
  };
}

/** All-day items first, then by start time, then events before tasks before bills. */
export function compareItems(a: CalendarItem, b: CalendarItem): number {
  return (
    a.date.localeCompare(b.date) ||
    (a.startTime ?? '').localeCompare(b.startTime ?? '') ||
    CALENDAR_SOURCES.indexOf(a.source) - CALENDAR_SOURCES.indexOf(b.source) ||
    (a.source === 'meal' ? MEAL_SLOT_IDS.indexOf(a.detail.toLowerCase() as never) - MEAL_SLOT_IDS.indexOf(b.detail.toLowerCase() as never) : 0) ||
    a.title.localeCompare(b.title)
  );
}

/** Everything with a date in [from, to]: events (with repeats), open and done tasks, active bills, planned meals. */
export function calendarItems(
  data: { events?: readonly CalendarEvent[]; tasks?: readonly Task[]; bills?: readonly Bill[]; meals?: readonly Meal[] },
  from: string,
  to: string,
): CalendarItem[] {
  const items: CalendarItem[] = [];
  for (const e of data.events ?? []) items.push(...eventItems(e, from, to));
  for (const t of data.tasks ?? []) if (t.dueDate && t.dueDate >= from && t.dueDate <= to) items.push(taskItem(t));
  for (const b of data.bills ?? []) if (b.active) items.push(...billItems(b, from, to));
  for (const m of data.meals ?? []) if (m.date >= from && m.date <= to) items.push(mealItem(m));
  return items.sort(compareItems);
}

/** Items that cover `day` (multi-day events show on each of their days). */
export const itemsOnDay = (items: readonly CalendarItem[], day: string) => items.filter((i) => i.date <= day && day <= i.end);

export interface CalendarFilter {
  /** An email, or 'all'. */
  person: string;
  sources: CalendarSource[];
}

/** Meals are off by default: a full week plan would crowd the month view. */
export const DEFAULT_CALENDAR_FILTER: CalendarFilter = { person: 'all', sources: ['event', 'task', 'bill'] };

/** Items for one person include the ones for everyone. */
export function filterItems(items: readonly CalendarItem[], filter: CalendarFilter): CalendarItem[] {
  return items.filter(
    (i) => filter.sources.includes(i.source) && (filter.person === 'all' || i.people.length === 0 || i.people.includes(filter.person)),
  );
}

/** "All day", "19:30" or "19:30–21:00". */
export function timeLabel(item: Pick<CalendarItem, 'startTime' | 'endTime'>): string {
  if (!item.startTime) return 'All day';
  return item.endTime ? `${item.startTime}–${item.endTime}` : item.startTime;
}
