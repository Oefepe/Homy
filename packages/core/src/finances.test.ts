import { describe, expect, it } from 'vitest';
import {
  addMonths,
  BILL_DEFAULTS,
  billDueDate,
  billState,
  budgetProgress,
  computeBalances,
  formatBRL,
  monthlyTotals,
  parseAmount,
  payBill,
  settleUp,
  shareFractions,
  spendingByCategory,
  splitCents,
  TRANSACTION_DEFAULTS,
  upcomingBills,
  type Bill,
  type Transaction,
} from './index';

const A = 'ana@x.com';
const B = 'ben@x.com';
const sys = { createdAt: '', updatedAt: '', updatedBy: '' };
let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({ ...TRANSACTION_DEFAULTS, ...sys, id: `t${++n}`, date: '2026-10-10', ...over });
const bill = (over: Partial<Bill>): Bill => ({ ...BILL_DEFAULTS, ...sys, id: `b${++n}`, name: 'Internet', amountCents: 10000, ...over });

describe('money', () => {
  it('formats BRL', () => {
    expect(formatBRL(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56');
  });

  it('parses the ways people type amounts', () => {
    const cases: [string, number | null][] = [
      ['12', 1200],
      ['12,5', 1250],
      ['12.5', 1250],
      ['1.234,56', 123456],
      ['1,234.56', 123456],
      ['1.234', 123400],
      ['R$ 10,00', 1000],
      ['0', null],
      ['-5', null],
      ['abc', null],
      ['1,2,3', null],
      ['', null],
    ];
    for (const [text, cents] of cases) expect(parseAmount(text), text).toBe(cents);
  });
});

describe('splitting', () => {
  it('uses the home percentages, or splits evenly when none are set', () => {
    expect(shareFractions([A, B], { [A]: 60, [B]: 40 })).toEqual(new Map([[A, 0.6], [B, 0.4]]));
    expect(shareFractions([A, B], {})).toEqual(new Map([[A, 0.5], [B, 0.5]]));
    // Someone who left the home no longer counts.
    expect(shareFractions([A], { [A]: 60, [B]: 40 })).toEqual(new Map([[A, 1]]));
  });

  it('splits into whole centavos that add up exactly', () => {
    const parts = splitCents(1001, new Map([[A, 0.5], [B, 0.5]]));
    expect(parts.get(A)! + parts.get(B)!).toBe(1001);
    expect(splitCents(100, new Map([[A, 1 / 3], ['c', 1 / 3], [B, 1 / 3]])).get(A)).toBe(34);
  });

  it('works out who owes whom with a 60/40 split', () => {
    const shares = { [A]: 60, [B]: 40 };
    const balances = computeBalances([tx({ amountCents: 10000, paidBy: A })], [A, B], shares);
    // Ana paid 100, her share is 60, so Ben owes her 40.
    expect(balances).toEqual(new Map([[A, 4000], [B, -4000]]));
    expect(settleUp(balances)).toEqual([{ from: B, to: A, amountCents: 4000 }]);
  });

  it('counts settlements and cancels out', () => {
    const balances = computeBalances(
      [tx({ amountCents: 10000, paidBy: A }), tx({ kind: 'settlement', amountCents: 5000, paidBy: B, paidTo: A })],
      [A, B],
      {},
    );
    expect(balances).toEqual(new Map([[A, 0], [B, 0]]));
    expect(settleUp(balances)).toEqual([]);
  });
});

describe('spending and budgets', () => {
  const txs = [
    tx({ amountCents: 30000, category: 'groceries', date: '2026-10-02' }),
    tx({ amountCents: 5000, category: 'groceries', date: '2026-10-20' }),
    tx({ amountCents: 9000, category: 'dining', date: '2026-09-15' }),
    tx({ kind: 'settlement', amountCents: 99999, date: '2026-10-05', paidBy: A, paidTo: B }),
  ];

  it('totals by category for a month, ignoring settlements', () => {
    expect(spendingByCategory(txs, '2026-10')).toEqual(new Map([['groceries', 35000]]));
  });

  it('totals the last months, oldest first', () => {
    expect(monthlyTotals(txs, '2026-10', 3)).toEqual([
      { month: '2026-08', totalCents: 0 },
      { month: '2026-09', totalCents: 9000 },
      { month: '2026-10', totalCents: 35000 },
    ]);
  });

  it('flags budgets near or over the limit', () => {
    const progress = budgetProgress(
      [
        { ...sys, id: 'groceries', category: 'groceries', limitCents: 40000 },
        { ...sys, id: 'dining', category: 'dining', limitCents: 10000 },
      ],
      spendingByCategory(txs, '2026-10'),
    );
    expect(progress.map((p) => [p.budget.category, p.state])).toEqual([
      ['groceries', 'near'],
      ['dining', 'ok'],
    ]);
  });
});

describe('recurring bills', () => {
  it('handles months', () => {
    expect(addMonths('2026-11', 2)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(billDueDate({ dueDay: 31 }, '2026-02')).toBe('2026-02-28');
  });

  it('knows what needs paying', () => {
    expect(billState(bill({ dueDay: 5 }), '2026-10-10')).toBe('overdue');
    expect(billState(bill({ dueDay: 12 }), '2026-10-10')).toBe('due-soon');
    expect(billState(bill({ dueDay: 25 }), '2026-10-10')).toBe('upcoming');
    expect(billState(bill({ dueDay: 5, paidMonths: ['2026-10'] }), '2026-10-10')).toBe('paid');
    expect(billState(bill({ active: false }), '2026-10-10')).toBe('inactive');
    expect(upcomingBills([bill({ dueDay: 5 }), bill({ dueDay: 25 })], '2026-10-10', 7)).toHaveLength(1);
  });

  it('turns paying a bill into an expense', () => {
    const b = bill({ dueDay: 5, category: 'utilities', paidMonths: ['2026-09'] });
    const { expense, paidMonths } = payBill(b, '2026-10', A, '2026-10-06');
    expect(expense).toMatchObject({ amountCents: 10000, category: 'utilities', paidBy: A, date: '2026-10-06', billId: b.id });
    expect(paidMonths).toEqual(['2026-09', '2026-10']);
  });
});
