import { addDays, daysBetween } from './dates';
import {
  CATEGORIES,
  FINANCE_LIMITS,
  type Bill,
  type Budget,
  type CategoryId,
  type Transaction,
} from './tables';

// ── Money ───────────────────────────────────────────────────────────────────

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 123456 -> "R$ 1.234,56" */
export function formatBRL(cents: number): string {
  return brl.format(cents / 100);
}

/**
 * Parses what someone types into an amount field, in centavos.
 * Accepts "12", "12,5", "1.234,56", "1234.56" and "R$ 10". Returns null if it isn't a positive amount.
 */
export function parseAmount(text: string): number | null {
  let s = text.replace(/R\$|\s/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) {
    // "1.234,56": dots group thousands, the comma is the decimal separator.
    s = s.replace(/\./g, '');
    if (s.split(',').length > 2) return null;
    s = s.replace(',', '.');
  } else if (lastDot > lastComma) {
    if (lastComma !== -1) {
      // "1,234.56": English style.
      s = s.replace(/,/g, '');
    } else {
      // "1.234" or "1.234.567" are thousands in pt-BR; "12.5" is a decimal.
      const parts = s.split('.');
      if (parts.length > 2 || parts[1]!.length === 3) s = parts.join('');
    }
  }
  const value = Number(s);
  if (!Number.isFinite(value) || value <= 0) return null;
  const cents = Math.round(value * 100);
  return cents > 0 && cents <= FINANCE_LIMITS.maxAmountCents ? cents : null;
}

/** "R$" input text for an amount, e.g. 1250 -> "12,50". */
export function amountInputText(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

export const categoryInfo = (id: string) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1]!;

// ── Months ──────────────────────────────────────────────────────────────────

/** "2026-10-29" -> "2026-10" */
export const monthOf = (isoDate: string) => isoDate.slice(0, 7);

/** Adds whole months to a YYYY-MM month. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const total = y! * 12 + (m! - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
}

/** "2026-10" -> "Oct 2026" (or "October 2026" with long). */
export function monthLabel(month: string, style: 'short' | 'long' = 'short'): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString('en-GB', { month: style, year: 'numeric', timeZone: 'UTC' });
}

// ── Splitting ───────────────────────────────────────────────────────────────

/**
 * Each member's fraction of a shared expense (they sum to 1).
 * Uses the home's percentages for current members; if none are set, splits evenly.
 */
export function shareFractions(memberEmails: readonly string[], shares: Record<string, number>): Map<string, number> {
  const weights = memberEmails.map((e) => Math.max(0, Number(shares[e]) || 0));
  const total = weights.reduce((a, b) => a + b, 0);
  return new Map(memberEmails.map((e, i) => [e, total > 0 ? weights[i]! / total : 1 / memberEmails.length]));
}

/**
 * Splits `cents` by `fractions` into whole centavos that add up exactly to `cents`
 * (leftover centavos go to the largest remainders).
 */
export function splitCents(cents: number, fractions: Map<string, number>): Map<string, number> {
  const entries = [...fractions.entries()].map(([email, f]) => {
    const exact = cents * f;
    return { email, floor: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = cents - entries.reduce((a, e) => a + e.floor, 0);
  for (const e of [...entries].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break;
    e.floor++;
    left--;
  }
  return new Map(entries.map((e) => [e.email, e.floor]));
}

/**
 * Net position per person, in centavos: positive means they're owed money, negative means they owe.
 * Always sums to zero.
 */
export function computeBalances(
  transactions: readonly Transaction[],
  memberEmails: readonly string[],
  shares: Record<string, number>,
): Map<string, number> {
  const net = new Map<string, number>(memberEmails.map((e) => [e, 0]));
  const add = (email: string, cents: number) => net.set(email, (net.get(email) ?? 0) + cents);
  if (memberEmails.length === 0) return net;
  const fractions = shareFractions(memberEmails, shares);
  for (const t of transactions) {
    if (t.amountCents <= 0 || !t.paidBy) continue;
    if (t.kind === 'settlement') {
      if (!t.paidTo || t.paidTo === t.paidBy) continue;
      add(t.paidBy, t.amountCents);
      add(t.paidTo, -t.amountCents);
    } else {
      add(t.paidBy, t.amountCents);
      for (const [email, owed] of splitCents(t.amountCents, fractions)) add(email, -owed);
    }
  }
  return net;
}

export interface Payment {
  from: string;
  to: string;
  amountCents: number;
}

/** The fewest simple payments that bring everyone back to zero. */
export function settleUp(balances: Map<string, number>): Payment[] {
  const debtors = [...balances].filter(([, v]) => v < 0).map(([e, v]) => ({ e, v: -v })).sort((a, b) => b.v - a.v);
  const creditors = [...balances].filter(([, v]) => v > 0).map(([e, v]) => ({ e, v })).sort((a, b) => b.v - a.v);
  const payments: Payment[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i]!.v, creditors[j]!.v);
    if (amount > 0) payments.push({ from: debtors[i]!.e, to: creditors[j]!.e, amountCents: amount });
    debtors[i]!.v -= amount;
    creditors[j]!.v -= amount;
    if (debtors[i]!.v === 0) i++;
    if (creditors[j]!.v === 0) j++;
  }
  return payments;
}

// ── Spending and budgets ────────────────────────────────────────────────────

const isExpense = (t: Transaction) => t.kind === 'expense';

/** Total spent per category in one month (settlements don't count as spending). */
export function spendingByCategory(transactions: readonly Transaction[], month: string): Map<CategoryId, number> {
  const totals = new Map<CategoryId, number>();
  for (const t of transactions) {
    if (isExpense(t) && monthOf(t.date) === month) totals.set(t.category, (totals.get(t.category) ?? 0) + t.amountCents);
  }
  return totals;
}

/** Total spending for each of the `count` months ending with `lastMonth`, oldest first. */
export function monthlyTotals(transactions: readonly Transaction[], lastMonth: string, count: number) {
  const months = Array.from({ length: count }, (_, i) => addMonths(lastMonth, i - count + 1));
  const totals = new Map(months.map((m) => [m, 0]));
  for (const t of transactions) {
    const m = monthOf(t.date);
    if (isExpense(t) && totals.has(m)) totals.set(m, totals.get(m)! + t.amountCents);
  }
  return months.map((month) => ({ month, totalCents: totals.get(month)! }));
}

export type BudgetState = 'ok' | 'near' | 'over';

export interface BudgetProgress {
  budget: Budget;
  spentCents: number;
  /** Spent / limit (can be above 1). */
  ratio: number;
  state: BudgetState;
}

/** How each budget is doing this month. "near" from 80% of the limit. */
export function budgetProgress(budgets: readonly Budget[], spending: Map<CategoryId, number>): BudgetProgress[] {
  return budgets
    .filter((b) => b.limitCents > 0)
    .map((budget) => {
      const spentCents = spending.get(budget.category) ?? 0;
      const ratio = spentCents / budget.limitCents;
      return { budget, spentCents, ratio, state: ratio > 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok' } as BudgetProgress;
    })
    .sort((a, b) => b.ratio - a.ratio);
}

// ── Recurring bills ─────────────────────────────────────────────────────────

/** The date a bill is due in `month` (short months use their last day). */
export function billDueDate(bill: Pick<Bill, 'dueDay'>, month: string): string {
  const day = Math.min(Math.max(1, Math.round(bill.dueDay)), daysInMonth(month));
  return `${month}-${String(day).padStart(2, '0')}`;
}

export type BillState = 'paid' | 'overdue' | 'due-soon' | 'upcoming' | 'inactive';

/** This month's state of a bill, relative to `today` (YYYY-MM-DD). "due-soon" is within 3 days. */
export function billState(bill: Bill, today: string): BillState {
  if (!bill.active) return 'inactive';
  const month = monthOf(today);
  if (bill.paidMonths.includes(month)) return 'paid';
  const days = daysBetween(today, billDueDate(bill, month));
  if (days < 0) return 'overdue';
  return days <= 3 ? 'due-soon' : 'upcoming';
}

const STATE_ORDER: Record<BillState, number> = { overdue: 0, 'due-soon': 1, upcoming: 2, paid: 3, inactive: 4 };

/** Bills ordered by what needs attention first, then by due day. */
export function sortBills(bills: readonly Bill[], today: string): Bill[] {
  return [...bills].sort(
    (a, b) => STATE_ORDER[billState(a, today)] - STATE_ORDER[billState(b, today)] || a.dueDay - b.dueDay || a.name.localeCompare(b.name),
  );
}

/**
 * What to write when someone marks a bill paid for `month`: the expense to add and the bill's new
 * `paidMonths` (deduplicated, newest kept).
 */
export function payBill(bill: Bill, month: string, paidBy: string, today: string) {
  const paidMonths = [...new Set([...bill.paidMonths, month])].sort().slice(-FINANCE_LIMITS.paidMonthsKept);
  const date = monthOf(today) === month ? today : billDueDate(bill, month);
  const expense: Partial<Transaction> = {
    kind: 'expense',
    description: `${bill.name} (${monthLabel(month)})`.slice(0, FINANCE_LIMITS.description),
    amountCents: bill.amountCents,
    category: bill.category,
    paidBy,
    date,
    billId: bill.id,
  };
  return { expense, paidMonths };
}

/** Undo "paid" for a month (the expense itself is deleted separately). */
export const unpayBill = (bill: Bill, month: string) => bill.paidMonths.filter((m) => m !== month);

/** Bills due in the next `days` days that aren't paid yet, with their due dates. */
export function upcomingBills(bills: readonly Bill[], today: string, days = 7) {
  const end = addDays(today, days);
  return sortBills(bills, today)
    .filter((b) => ['overdue', 'due-soon', 'upcoming'].includes(billState(b, today)))
    .map((bill) => ({ bill, dueDate: billDueDate(bill, monthOf(today)), state: billState(bill, today) }))
    .filter((x) => x.state === 'overdue' || x.dueDate <= end);
}
