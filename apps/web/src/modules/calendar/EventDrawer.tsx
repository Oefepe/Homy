import {
  checklistProgress,
  displayName,
  EVENT_KINDS,
  EVENT_LIMITS,
  type CalendarEvent,
  type ChecklistItem,
  type EventKind,
  type EventRepeat,
  type Member,
  type SystemField,
} from '@homy/core';
import { useState, type FormEvent } from 'react';
import { Avatar } from '../../ui/Avatar';
import { DeleteButton, Drawer } from '../../ui/Drawer';

export type EventDraft = Omit<CalendarEvent, SystemField>;

const REPEAT_LABELS: Record<EventRepeat, string> = {
  none: 'Doesn’t repeat',
  weekly: 'Every week',
  monthly: 'Every month',
  yearly: 'Every year',
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidEvent(d: EventDraft): boolean {
  return d.title.trim() !== '' && ISO_DATE.test(d.date) && (d.endDate === null || d.endDate > d.date) && (d.endTime === null || d.startTime !== null);
}

/** Keeps related fields consistent: no end date before the start, no end time without a start time. */
function normalize(d: EventDraft): EventDraft {
  return {
    ...d,
    endDate: d.endDate && ISO_DATE.test(d.endDate) && d.endDate > d.date ? d.endDate : null,
    endTime: d.startTime ? d.endTime || null : null,
    startTime: d.startTime || null,
  };
}

const newItemId = () => crypto.randomUUID().slice(0, 8);

interface Props {
  /** Existing event, or undefined for a new one. */
  event?: CalendarEvent;
  initial: EventDraft;
  members: Member[];
  onClose(): void;
  onCreate(draft: EventDraft): void;
  onUpdate(patch: Partial<EventDraft>): void;
  onDelete(): void;
}

/**
 * Side panel for one event. Like tasks, an existing event saves each change as you make it;
 * a new one is saved with the Add button.
 */
export function EventDrawer({ event, initial, members, onClose, onCreate, onUpdate, onDelete }: Props) {
  const isNew = !event;
  const [draft, setDraft] = useState<EventDraft>(initial);
  const [newItem, setNewItem] = useState('');
  const [showEnd, setShowEnd] = useState(initial.endDate !== null);

  /** Applies a change; existing events save the fields that changed (when the result is valid). */
  const change = (patch: Partial<EventDraft>, save = true) => {
    const next = normalize({ ...draft, ...patch });
    setDraft(next);
    if (isNew || !save || !isValidEvent(next)) return;
    const diff = Object.fromEntries(
      (Object.keys(next) as (keyof EventDraft)[])
        .filter((k) => JSON.stringify(next[k]) !== JSON.stringify(event[k]))
        .map((k) => [k, k === 'title' ? next.title.trim() : next[k]]),
    );
    if (Object.keys(diff).length > 0) onUpdate(diff);
  };
  /** Text fields save on blur. */
  const commitText = () => change({}, true);

  const setKind = (kind: EventKind) => {
    // Birthdays and anniversaries come back every year.
    const yearly = (kind === 'birthday' || kind === 'anniversary') && draft.repeat === 'none';
    change(yearly ? { kind, repeat: 'yearly', startTime: null } : { kind });
  };

  const togglePerson = (email: string) =>
    change({ people: draft.people.includes(email) ? draft.people.filter((p) => p !== email) : [...draft.people, email] });

  const setChecklist = (checklist: ChecklistItem[], save = true) => change({ checklist }, save);
  const addItem = () => {
    const text = newItem.trim().slice(0, EVENT_LIMITS.checklistText);
    if (!text || draft.checklist.length >= EVENT_LIMITS.checklistItems) return;
    setChecklist([...draft.checklist, { id: newItemId(), text, done: false }]);
    setNewItem('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (isNew && isValidEvent(draft)) onCreate({ ...draft, title: draft.title.trim() });
  };

  const allDay = draft.startTime === null;
  const progress = checklistProgress(draft);

  return (
    <Drawer label={isNew ? 'New event' : 'Edit event'} onClose={onClose}>
      <form onSubmit={submit} className="drawer-form">
        <div className="drawer-top">
          <span className="muted small">{isNew ? 'New event' : 'Changes save automatically'}</span>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>

        <input
          className="title-input"
          placeholder="What’s happening?"
          autoFocus={isNew}
          value={draft.title}
          maxLength={EVENT_LIMITS.title}
          onChange={(e) => change({ title: e.target.value }, false)}
          onBlur={commitText}
          aria-label="Title"
        />

        <dl className="props">
          <dt>Type</dt>
          <dd>
            <select className="select" value={draft.kind} onChange={(e) => setKind(e.target.value as EventKind)} aria-label="Type">
              {EVENT_KINDS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.icon} {k.label}
                </option>
              ))}
            </select>
          </dd>

          <dt>{showEnd ? 'From' : 'Date'}</dt>
          <dd className="date-field">
            <input
              type="date"
              className="input"
              value={draft.date}
              required
              onChange={(e) => e.target.value && change({ date: e.target.value })}
              aria-label="Date"
            />
            {!showEnd && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowEnd(true)}>
                + End date
              </button>
            )}
          </dd>

          {showEnd && (
            <>
              <dt>Until</dt>
              <dd className="date-field">
                <input
                  type="date"
                  className="input"
                  min={draft.date}
                  value={draft.endDate ?? ''}
                  onChange={(e) => change({ endDate: e.target.value || null })}
                  aria-label="End date"
                />
                <button type="button" className="icon-btn" aria-label="Remove end date" onClick={() => (setShowEnd(false), change({ endDate: null }))}>
                  ✕
                </button>
              </dd>
            </>
          )}

          <dt>Time</dt>
          <dd className="time-field">
            <label className="toggle">
              <input type="checkbox" checked={allDay} onChange={(e) => change({ startTime: e.target.checked ? null : '19:00', endTime: null })} />{' '}
              All day
            </label>
            {!allDay && (
              <>
                <input
                  type="time"
                  className="input input-time"
                  value={draft.startTime ?? ''}
                  onChange={(e) => e.target.value && change({ startTime: e.target.value })}
                  aria-label="Start time"
                />
                <span className="muted">to</span>
                <input
                  type="time"
                  className="input input-time"
                  value={draft.endTime ?? ''}
                  onChange={(e) => change({ endTime: e.target.value || null })}
                  aria-label="End time (optional)"
                />
              </>
            )}
          </dd>

          <dt>Repeats</dt>
          <dd>
            <select className="select" value={draft.repeat} onChange={(e) => change({ repeat: e.target.value as EventRepeat })} aria-label="Repeats">
              {(Object.keys(REPEAT_LABELS) as EventRepeat[]).map((r) => (
                <option key={r} value={r}>
                  {REPEAT_LABELS[r]}
                </option>
              ))}
            </select>
          </dd>

          <dt>Where</dt>
          <dd>
            <input
              className="input"
              placeholder="Add a place"
              value={draft.location}
              maxLength={EVENT_LIMITS.location}
              onChange={(e) => change({ location: e.target.value }, false)}
              onBlur={commitText}
              aria-label="Where"
            />
          </dd>

          <dt>Who</dt>
          <dd>
            <div className="people-picker" role="group" aria-label="Who">
              {members.map((m) => {
                const on = draft.people.includes(m.email);
                return (
                  <button key={m.id} type="button" className={`person-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => togglePerson(m.email)}>
                    <Avatar member={m} size={18} /> {displayName(m)}
                  </button>
                );
              })}
            </div>
            <span className="muted small">{draft.people.length === 0 ? 'Everyone' : 'Only the people selected'}</span>
          </dd>
        </dl>

        <section className="checklist">
          <h3>
            Checklist {progress.total > 0 && <span className="muted small">{progress.done} of {progress.total} done</span>}
          </h3>
          {draft.checklist.length > 0 && (
            <ul className="checklist-items">
              {draft.checklist.map((item) => (
                <li key={item.id} className={item.done ? 'done' : ''}>
                  <input
                    type="checkbox"
                    checked={item.done}
                    aria-label={`Done: ${item.text}`}
                    onChange={(e) => setChecklist(draft.checklist.map((i) => (i.id === item.id ? { ...i, done: e.target.checked } : i)))}
                  />
                  <input
                    className="input input-plain"
                    value={item.text}
                    maxLength={EVENT_LIMITS.checklistText}
                    aria-label="Checklist item"
                    onChange={(e) => setChecklist(draft.checklist.map((i) => (i.id === item.id ? { ...i, text: e.target.value } : i)), false)}
                    onBlur={() => setChecklist(draft.checklist.filter((i) => i.text.trim() !== ''))}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Remove ${item.text}`}
                    onClick={() => setChecklist(draft.checklist.filter((i) => i.id !== item.id))}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          {draft.checklist.length < EVENT_LIMITS.checklistItems && (
            <input
              className="input"
              placeholder="+ Add an item (what to bring, book, buy…)"
              value={newItem}
              maxLength={EVENT_LIMITS.checklistText}
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addItem();
                }
              }}
              onBlur={addItem}
              aria-label="New checklist item"
            />
          )}
        </section>

        <textarea
          className="notes"
          placeholder="Notes…"
          rows={4}
          value={draft.notes}
          maxLength={EVENT_LIMITS.notes}
          onChange={(e) => change({ notes: e.target.value }, false)}
          onBlur={commitText}
          aria-label="Notes"
        />

        <footer className="drawer-foot">
          {isNew ? (
            <button type="submit" className="btn btn-primary" disabled={!isValidEvent(draft)}>
              Add event
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {isNew ? 'Cancel' : 'Close'}
          </button>
          <span className="spacer" />
          {!isNew && <DeleteButton onDelete={onDelete} />}
        </footer>
      </form>
    </Drawer>
  );
}
