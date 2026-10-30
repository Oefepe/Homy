import { describe, expect, it } from 'vitest';
import {
  BILL_DEFAULTS,
  calendarItems,
  EVENT_DEFAULTS,
  MEAL_DEFAULTS,
  filterItems,
  itemsOnDay,
  monthGrid,
  occurrenceStarts,
  TASK_DEFAULTS,
  timeLabel,
  type Bill,
  type CalendarEvent,
  type Task,
} from './index';

const A = 'ana@x.com';
const B = 'ben@x.com';
const sys = { createdAt: '', updatedAt: '', updatedBy: '' };
let n = 0;
const ev = (over: Partial<CalendarEvent>): CalendarEvent => ({ ...EVENT_DEFAULTS, ...sys, id: `e${++n}`, title: 'Dinner', date: '2026-10-10', ...over });

describe('monthGrid', () => {
  it('covers whole weeks starting on Sunday', () => {
    const days = monthGrid('2026-10');
    // 1 Oct 2026 is a Thursday; 31 Oct is a Saturday.
    expect(days[0]).toBe('2026-09-27');
    expect(days.at(-1)).toBe('2026-10-31');
    expect(days.length % 7).toBe(0);
  });

  it('can start on Monday', () => {
    const days = monthGrid('2026-10', 1);
    expect(days[0]).toBe('2026-09-28');
    expect(days.at(-1)).toBe('2026-11-01');
  });
});

describe('occurrenceStarts', () => {
  it('one-off events show once, including multi-day ones that started earlier', () => {
    expect(occurrenceStarts(ev({}), '2026-10-01', '2026-10-31')).toEqual(['2026-10-10']);
    expect(occurrenceStarts(ev({}), '2026-11-01', '2026-11-30')).toEqual([]);
    const trip = ev({ date: '2026-10-29', endDate: '2026-11-03' });
    expect(occurrenceStarts(trip, '2026-11-01', '2026-11-30')).toEqual(['2026-10-29']);
  });

  it('weekly', () => {
    const e = ev({ date: '2026-10-05', repeat: 'weekly' });
    expect(occurrenceStarts(e, '2026-10-01', '2026-10-31')).toEqual(['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26']);
    expect(occurrenceStarts(e, '2026-09-01', '2026-09-30')).toEqual([]);
  });

  it('monthly on the 31st uses the last day of short months', () => {
    const e = ev({ date: '2026-01-31', repeat: 'monthly' });
    expect(occurrenceStarts(e, '2026-02-01', '2026-04-30')).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);
  });

  it('yearly, including 29 February', () => {
    const bday = ev({ date: '1990-03-15', repeat: 'yearly', kind: 'birthday' });
    expect(occurrenceStarts(bday, '2026-01-01', '2026-12-31')).toEqual(['2026-03-15']);
    const leap = ev({ date: '2024-02-29', repeat: 'yearly' });
    expect(occurrenceStarts(leap, '2026-02-01', '2026-02-28')).toEqual(['2026-02-28']);
  });
});

describe('calendarItems', () => {
  const task = (over: Partial<Task>): Task => ({ ...TASK_DEFAULTS, ...sys, id: `t${++n}`, title: 'Bins', ...over });
  const bill: Bill = { ...BILL_DEFAULTS, ...sys, id: 'b1', name: 'Rent', amountCents: 250000, dueDay: 5, payer: A, paidMonths: ['2026-10'] };

  it('combines events, task due dates and bills, sorted by day then time', () => {
    const items = calendarItems(
      {
        events: [ev({ title: 'Dentist', date: '2026-10-05', startTime: '09:00', endTime: '10:00', people: [B] }), ev({ title: 'Mum', date: '1960-10-05', repeat: 'yearly', kind: 'birthday' })],
        tasks: [task({ dueDate: '2026-10-05', assignee: A }), task({ dueDate: null })],
        bills: [bill],
      },
      '2026-10-01',
      '2026-11-30',
    );
    expect(items.map((i) => `${i.date} ${i.source} ${i.title}`)).toEqual([
      '2026-10-05 event Mum',
      '2026-10-05 task Bins',
      '2026-10-05 bill Rent',
      '2026-10-05 event Dentist',
      '2026-11-05 bill Rent',
    ]);
    expect(items[0]!.detail).toBe('66 years');
    expect(items[2]!.done).toBe(true);
    expect(items[4]!.done).toBe(false);
    expect(timeLabel(items[3]!)).toBe('09:00–10:00');
  });

  it('filters by person (keeping shared items) and by source', () => {
    const items = calendarItems({ events: [ev({ people: [A] }), ev({ people: [B] }), ev({ people: [] })], bills: [bill] }, '2026-10-01', '2026-10-31');
    expect(filterItems(items, { person: B, sources: ['event', 'task', 'bill'] })).toHaveLength(2);
    expect(filterItems(items, { person: 'all', sources: ['bill'] })).toHaveLength(1);
  });

  it('multi-day events show on each day', () => {
    const items = calendarItems({ events: [ev({ date: '2026-10-10', endDate: '2026-10-12' })] }, '2026-10-01', '2026-10-31');
    expect(itemsOnDay(items, '2026-10-11')).toHaveLength(1);
    expect(itemsOnDay(items, '2026-10-13')).toHaveLength(0);
  });
});

describe('meals on the calendar', () => {
  it('shows planned meals in slot order, after other things that day', () => {
    const meal = (id: string, slot: 'breakfast' | 'dinner') => ({ ...MEAL_DEFAULTS, ...sys, id, slot, title: id, date: '2026-10-10' });
    const items = calendarItems({ meals: [meal('Pizza', 'dinner'), meal('Oats', 'breakfast')], events: [ev({})] }, '2026-10-01', '2026-10-31');
    expect(items.map((i) => i.title)).toEqual(['Dinner', 'Oats', 'Pizza']);
  });
});
