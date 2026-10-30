import {
  addDays,
  addMonths,
  calendarItems,
  CALENDAR_SOURCES,
  DEFAULT_CALENDAR_FILTER,
  displayName,
  EVENT_DEFAULTS,
  filterItems,
  findMember,
  itemsOnDay,
  monthGrid,
  monthLabel,
  monthOf,
  timeLabel,
  toISODate,
  type CalendarFilter,
  type CalendarItem,
  type CalendarSource,
  type Member,
} from '@homy/core';
import { useCallback, useMemo, useState, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { describeError } from '../../lib/errors';
import { useStoredState } from '../../lib/storage';
import { Avatar } from '../../ui/Avatar';
import { Spinner } from '../../ui/Screen';
import { useMembers } from '../../workspace/collections';
import { useWorkspace } from '../../workspace/WorkspaceContext';
import { useMeals } from '../diet/api';
import { useBills } from '../finances/api';
import { useTasks } from '../tasks/api';
import { useEventMutations, useEvents } from './api';
import { EventDrawer, type EventDraft } from './EventDrawer';

type View = 'month' | 'agenda';

const SOURCE_LABELS: Record<CalendarSource, string> = { event: 'Events', task: 'Tasks', bill: 'Bills', meal: 'Meals' };
/** Weeks start on Sunday, as on Brazilian calendars. */
const WEEK_START = 0;
const MAX_IN_CELL = 3;
const AGENDA_DAYS = 60;

const longDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const weekdayNames = monthGrid('2026-11', WEEK_START)
  .slice(0, 7)
  .map((d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' }));

/** One person's colour, or none (drawn neutral) for things shared by everyone. */
function itemColor(item: CalendarItem, members: Member[]): string | undefined {
  return item.people.length === 1 ? findMember(members, item.people[0]!)?.color : undefined;
}

export function CalendarPage() {
  const ws = useWorkspace();
  const members = useMembers();
  const navigate = useNavigate();
  const eventsQuery = useEvents();
  const tasks = useTasks().data;
  const bills = useBills().data;
  const meals = useMeals().data;
  const mut = useEventMutations();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useStoredState<View>('homy.calendar.view', 'month');
  const [filter, setFilter] = useStoredState<CalendarFilter>('homy.calendar.filter', DEFAULT_CALENDAR_FILTER);
  const today = toISODate(new Date());
  const [month, setMonth] = useState(monthOf(today));
  const [selected, setSelected] = useState(today);
  const [agendaDays, setAgendaDays] = useState(AGENDA_DAYS);

  const events = useMemo(() => eventsQuery.data ?? [], [eventsQuery.data]);
  const grid = useMemo(() => monthGrid(month, WEEK_START), [month]);
  // One range covering the visible month, the selected day and the agenda.
  const from = [grid[0]!, selected, today].sort()[0]!;
  const agendaEnd = addDays(today, agendaDays - 1);
  const to = [grid.at(-1)!, selected, agendaEnd].sort().at(-1)!;
  const items = useMemo(
    () => filterItems(calendarItems({ events, tasks, bills, meals }, from, to), filter),
    [events, tasks, bills, meals, from, to, filter],
  );

  // Drawer state lives in the URL so the back button closes it.
  const editing = params.get('event');
  const openEvent = events.find((e) => e.id === editing);
  const close = useCallback(() => setParams({}, { replace: true }), [setParams]);
  const newEvent = (date: string) => setParams({ event: 'new', date });
  const newDraft = (): EventDraft => ({ ...EVENT_DEFAULTS, date: params.get('date') || selected });

  const openItem = (item: CalendarItem) => {
    if (item.source === 'event') setParams({ event: item.id });
    else if (item.source === 'task') navigate(`/tasks?task=${item.id}`);
    else if (item.source === 'bill') navigate(`/finances?bill=${item.id}`);
    else navigate(`/diet?meal=${item.id}`);
  };

  const goToday = () => {
    setMonth(monthOf(today));
    setSelected(today);
  };
  const toggleSource = (s: CalendarSource) =>
    setFilter({
      ...filter,
      sources: filter.sources.includes(s) ? filter.sources.filter((x) => x !== s) : CALENDAR_SOURCES.filter((x) => x === s || filter.sources.includes(x)),
    });

  return (
    <div className="page page-wide">
      <header className="page-head">
        <div className="page-title-row">
          <h1>
            <span aria-hidden>📅</span> Calendar
          </h1>
          {eventsQuery.isFetching && <span className="sync-dot" title="Saving…" />}
        </div>
        <div className="toolbar">
          <div className="tabs" role="tablist" aria-label="View">
            {(['month', 'agenda'] as View[]).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} className={`tab${view === v ? ' active' : ''}`} onClick={() => setView(v)}>
                {v === 'month' ? 'Month' : 'Agenda'}
              </button>
            ))}
          </div>
          {view === 'month' && (
            <div className="month-switch" aria-label="Month">
              <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
                ‹
              </button>
              <span className="month-name">{monthLabel(month, 'long')}</span>
              <button className="icon-btn" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
                ›
              </button>
              <button className="btn btn-ghost btn-sm" onClick={goToday} disabled={month === monthOf(today) && selected === today}>
                Today
              </button>
            </div>
          )}
          <span className="spacer" />
          <select
            className="select"
            value={filter.person}
            onChange={(e) => setFilter({ ...filter, person: e.target.value })}
            aria-label="Show things for"
          >
            <option value="all">Everyone</option>
            {members.map((m) => (
              <option key={m.id} value={m.email}>
                {m.id === ws.me.id ? 'Me' : displayName(m)}
              </option>
            ))}
          </select>
          <div className="source-toggles" role="group" aria-label="Show">
            {CALENDAR_SOURCES.map((s) => (
              <button key={s} className={`chip-toggle${filter.sources.includes(s) ? ' on' : ''}`} aria-pressed={filter.sources.includes(s)} onClick={() => toggleSource(s)}>
                {SOURCE_LABELS[s]}
              </button>
            ))}
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => newEvent(view === 'agenda' ? today : selected)}>
            + Event
          </button>
        </div>
      </header>

      {eventsQuery.isPending ? (
        <Spinner label="Loading calendar…" />
      ) : eventsQuery.isError ? (
        <p className="error-text">{describeError(eventsQuery.error, ws.me.email, 'module')}</p>
      ) : view === 'month' ? (
        <div className="cal-layout">
          <div>
            <div className="cal-grid" role="grid" aria-label={monthLabel(month, 'long')}>
              {weekdayNames.map((d) => (
                <div key={d} className="cal-weekday" role="columnheader">
                  {d}
                </div>
              ))}
              {grid.map((day) => {
                const dayItems = itemsOnDay(items, day);
                const outside = monthOf(day) !== month;
                const classes = ['cal-cell', outside && 'outside', day === today && 'today', day === selected && 'selected', day < today && 'past']
                  .filter(Boolean)
                  .join(' ');
                return (
                  <div key={day} className={classes} role="gridcell" onClick={() => setSelected(day)} onDoubleClick={() => newEvent(day)}>
                    <button
                      className="cal-daynum"
                      aria-label={`${longDay(day)}, ${dayItems.length} ${dayItems.length === 1 ? 'item' : 'items'}`}
                      aria-pressed={day === selected}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(day);
                      }}
                    >
                      {Number(day.slice(8))}
                    </button>
                    <div className="cal-items">
                      {dayItems.slice(0, MAX_IN_CELL).map((item) => (
                        <button
                          key={item.key}
                          className={`cal-item${item.done ? ' done' : ''}${item.date !== item.end ? ' multi' : ''}`}
                          style={{ '--item-color': itemColor(item, members) } as CSSProperties}
                          title={`${item.title} · ${timeLabel(item)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openItem(item);
                          }}
                        >
                          <span className="cal-item-text">
                            {item.startTime && <span className="cal-item-time">{item.startTime}</span>}
                            {item.icon} {item.title}
                          </span>
                        </button>
                      ))}
                      {dayItems.length > MAX_IN_CELL && <span className="cal-more">+{dayItems.length - MAX_IN_CELL} more</span>}
                    </div>
                  </div>
                );
              })}
            </div>
            <Legend members={members} />
          </div>

          <section className="panel day-panel" aria-label={longDay(selected)}>
            <div className="day-panel-head">
              <h2>{selected === today ? `Today · ${longDay(selected)}` : longDay(selected)}</h2>
              <button className="btn btn-sm" onClick={() => newEvent(selected)}>
                + Add
              </button>
            </div>
            <ItemList items={itemsOnDay(items, selected)} members={members} onOpen={openItem} empty="Nothing planned." />
          </section>
        </div>
      ) : (
        <Agenda
          items={items.filter((i) => i.end >= today && i.date <= agendaEnd)}
          today={today}
          members={members}
          onOpen={openItem}
          onMore={() => setAgendaDays((d) => d + AGENDA_DAYS)}
          endLabel={longDay(agendaEnd)}
        />
      )}

      {(editing === 'new' || openEvent) && (
        <EventDrawer
          key={openEvent?.id ?? 'new'}
          event={openEvent}
          initial={openEvent ?? newDraft()}
          members={members}
          onClose={close}
          onCreate={(draft) => {
            mut.create(draft);
            setSelected(draft.date);
            setMonth(monthOf(draft.date));
            close();
          }}
          onUpdate={(patch) => openEvent && mut.update(openEvent.id, patch)}
          onDelete={() => {
            if (openEvent) mut.remove(openEvent.id);
            close();
          }}
        />
      )}
    </div>
  );
}

function ItemList({
  items,
  members,
  onOpen,
  empty,
}: {
  items: CalendarItem[];
  members: Member[];
  onOpen: (item: CalendarItem) => void;
  empty: string;
}) {
  if (items.length === 0) return <p className="muted small">{empty}</p>;
  return (
    <ul className="agenda-items">
      {items.map((item) => (
        <li key={item.key}>
          <button
            className={`agenda-item${item.done ? ' done' : ''}`}
            style={{ '--item-color': itemColor(item, members) } as CSSProperties}
            onClick={() => onOpen(item)}
          >
            <span className="agenda-time muted small">{item.source === 'meal' ? item.detail : item.date !== item.end ? 'Multi-day' : timeLabel(item)}</span>
            <span className="agenda-title">
              <span aria-hidden>{item.icon}</span> {item.title}
              {item.detail && item.source !== 'meal' && <span className="muted small"> · {item.detail}</span>}
              {item.done && <span className="muted small"> · {item.source === 'bill' ? 'paid' : 'done'}</span>}
            </span>
            <span className="agenda-people">
              {item.people.length === 0 ? (
                <span className="muted small">Everyone</span>
              ) : (
                item.people.map((email) => <Avatar key={email} member={findMember(members, email)} size={20} />)
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Agenda({
  items,
  today,
  members,
  onOpen,
  onMore,
  endLabel,
}: {
  items: CalendarItem[];
  today: string;
  members: Member[];
  onOpen: (item: CalendarItem) => void;
  onMore: () => void;
  endLabel: string;
}) {
  // Group by day; multi-day items that started earlier show under today.
  const days = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const day = item.date < today ? today : item.date;
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  const sorted = [...days.entries()].sort(([a], [b]) => a.localeCompare(b));
  const tomorrow = addDays(today, 1);

  return (
    <section className="panel">
      {sorted.length === 0 ? (
        <p className="empty">Nothing coming up until {endLabel}.</p>
      ) : (
        sorted.map(([day, list]) => (
          <div key={day} className="agenda-day">
            <h3>{day === today ? `Today · ${longDay(day)}` : day === tomorrow ? `Tomorrow · ${longDay(day)}` : longDay(day)}</h3>
            <ItemList items={list} members={members} onOpen={onOpen} empty="" />
          </div>
        ))
      )}
      <div className="row-actions">
        <button className="btn btn-ghost btn-sm" onClick={onMore}>
          Show further ahead
        </button>
      </div>
    </section>
  );
}

function Legend({ members }: { members: Member[] }) {
  return (
    <p className="cal-legend muted small">
      {members.map((m) => (
        <span key={m.id}>
          <span className="legend-swatch" style={{ background: m.color }} aria-hidden /> {displayName(m)}
        </span>
      ))}
      <span>
        <span className="legend-swatch legend-shared" aria-hidden /> Everyone
      </span>
      <span>Double-click a day to add an event.</span>
    </p>
  );
}
