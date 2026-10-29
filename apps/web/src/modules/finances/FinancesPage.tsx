import {
  addMonths,
  BILL_DEFAULTS,

  billState,
  budgetProgress,
  categoryInfo,
  CATEGORIES,
  computeBalances,
  formatBRL,
  monthLabel,
  monthOf,
  monthlyTotals,
  payBill,
  settleUp,
  shareFractions,
  sortBills,
  spendingByCategory,
  toISODate,
  unpayBill,
  upcomingBills,
  type Bill,
  type BillState,
  type Transaction,
} from '@homy/core';
import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { describeError } from '../../lib/errors';
import { useStoredState } from '../../lib/storage';
import { Avatar } from '../../ui/Avatar';
import { Spinner } from '../../ui/Screen';
import { useToast } from '../../ui/Toast';
import { useMembers } from '../../workspace/collections';
import { useWorkspace } from '../../workspace/WorkspaceContext';
import {
  useBillMutations,
  useBills,
  useBudgets,
  useFinanceWrites,
  useShares,
  useTransactionMutations,
  useTransactions,
} from './api';
import { BudgetBar, CategoryBars, MonthBars } from './charts';
import { BillDrawer, ExpenseDrawer, type BillDraft, type ExpenseDraft } from './drawers';
import { AmountInput, nameOf } from './fields';

type Tab = 'overview' | 'expenses' | 'bills' | 'budgets';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'bills', label: 'Bills' },
  { id: 'budgets', label: 'Budgets' },
];

const BILL_STATE_TEXT: Record<BillState, string> = {
  overdue: 'Overdue',
  'due-soon': 'Due soon',
  upcoming: 'Upcoming',
  paid: 'Paid',
  inactive: 'Paused',
};

const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export function FinancesPage() {
  const ws = useWorkspace();
  const members = useMembers();
  const toast = useToast();
  const txQuery = useTransactions();
  const bills = useBills().data ?? [];
  const budgets = useBudgets().data ?? [];
  const shares = useShares();
  const txMut = useTransactionMutations();
  const billMut = useBillMutations();
  const writes = useFinanceWrites();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useStoredState<Tab>('homy.finances.tab', 'overview');
  const today = toISODate(new Date());
  const thisMonth = monthOf(today);
  const [month, setMonth] = useState(thisMonth);

  const transactions = useMemo(() => txQuery.data ?? [], [txQuery.data]);
  const emails = useMemo(() => members.map((m) => m.email), [members]);
  const balances = useMemo(() => computeBalances(transactions, emails, shares), [transactions, emails, shares]);
  const payments = useMemo(() => settleUp(balances), [balances]);
  const spending = useMemo(() => spendingByCategory(transactions, month), [transactions, month]);
  const monthTotal = [...spending.values()].reduce((a, b) => a + b, 0);
  const trend = useMemo(() => monthlyTotals(transactions, month, 6), [transactions, month]);
  const progress = useMemo(() => budgetProgress(budgets, spending), [budgets, spending]);
  const report = (e: unknown) => toast.error(describeError(e, ws.me.email));

  // Drawer state lives in the URL so the back button closes it.
  const editingTx = params.get('tx');
  const editingBill = params.get('bill');
  const close = useCallback(() => setParams({}, { replace: true }), [setParams]);
  const openTx = transactions.find((t) => t.id === editingTx);
  const openBill = bills.find((b) => b.id === editingBill);

  const newExpense = (over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
    kind: 'expense',
    description: '',
    amountCents: 0,
    category: 'groceries',
    paidBy: ws.me.email,
    paidTo: '',
    date: month === thisMonth ? today : `${month}-01`,
    notes: '',
    ...over,
  });

  const markPaid = (bill: Bill) => {
    const { expense, paidMonths } = payBill(bill, thisMonth, bill.payer || ws.me.email, today);
    txMut.create(expense);
    billMut.update(bill.id, { paidMonths });
    toast.info(`${bill.name} marked paid and added to expenses.`);
  };
  const undoPaid = (bill: Bill) => {
    billMut.update(bill.id, { paidMonths: unpayBill(bill, thisMonth) });
    const tx = transactions.find((t) => t.billId === bill.id && monthOf(t.date) === thisMonth);
    if (tx) txMut.remove(tx.id);
  };

  const fractions = shareFractions(emails, shares);
  const splitText = members.map((m) => `${Math.round((fractions.get(m.email) ?? 0) * 100)}%`).join(' / ');

  const monthTxs = transactions
    .filter((t) => monthOf(t.date) === month)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-title-row">
          <h1>
            <span aria-hidden>💰</span> Finances
          </h1>
          {txQuery.isFetching && <span className="sync-dot" title="Saving…" />}
        </div>
        <div className="toolbar">
          <div className="tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <span className="spacer" />
          {tab !== 'bills' && (
            <div className="month-switch" aria-label="Month">
              <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
                ‹
              </button>
              <span className="month-name">{monthLabel(month, 'long')}</span>
              <button className="icon-btn" aria-label="Next month" disabled={month >= thisMonth} onClick={() => setMonth(addMonths(month, 1))}>
                ›
              </button>
            </div>
          )}
          {tab === 'bills' ? (
            <button className="btn btn-primary btn-sm" onClick={() => setParams({ bill: 'new' })}>
              + New bill
            </button>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={() => setParams({ tx: 'new' })}>
              + Expense
            </button>
          )}
        </div>
      </header>

      {txQuery.isPending ? (
        <Spinner label="Loading finances…" />
      ) : txQuery.isError ? (
        <p className="error-text">{describeError(txQuery.error, ws.me.email, 'module')}</p>
      ) : tab === 'overview' ? (
        <div className="fin-grid">
          <section className="panel">
            <h2>Balance</h2>
            {payments.length === 0 ? (
              <p className="all-square">
                <span aria-hidden>✓</span> You're all square.
              </p>
            ) : (
              <ul className="payments">
                {payments.map((p) => (
                  <li key={`${p.from}-${p.to}`}>
                    <span>{owesSentence(p.from, p.to, ws.me.email, members)}</span>
                    <span className="payment-amount">{formatBRL(p.amountCents)}</span>
                    <button
                      className="btn btn-sm"
                      onClick={() =>
                        txMut.create({ kind: 'settlement', description: 'Settle up', amountCents: p.amountCents, category: 'other', paidBy: p.from, paidTo: p.to, date: today })
                      }
                    >
                      Mark as paid
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="muted small">
              Shared expenses split {splitText}. <Link to="/settings">Change split</Link>
            </p>
          </section>

          <section className="panel">
            <h2>Spent in {monthLabel(month, 'long')}</h2>
            <p className="hero-number">{formatBRL(monthTotal)}</p>
            <CategoryBars spending={spending} />
          </section>

          <section className="panel">
            <h2>Last 6 months</h2>
            <MonthBars data={trend} selected={month} onSelect={setMonth} />
          </section>

          <section className="panel">
            <h2>Budgets</h2>
            {progress.length === 0 ? (
              <p className="muted small">
                No budgets yet. <button className="link-btn" onClick={() => setTab('budgets')}>Set a monthly limit</button> for a category.
              </p>
            ) : (
              <div className="budget-list">
                {progress.slice(0, 4).map((p) => (
                  <BudgetBar key={p.budget.id} progress={p} />
                ))}
                {progress.length > 4 && (
                  <button className="link-btn small" onClick={() => setTab('budgets')}>
                    See all {progress.length} budgets
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="panel">
            <h2>Bills this week</h2>
            <UpcomingBills bills={bills} today={today} onPay={markPaid} onShowAll={() => setTab('bills')} />
          </section>
        </div>
      ) : tab === 'expenses' ? (
        <section className="panel">
          {monthTxs.length === 0 ? (
            <p className="empty">
              No expenses in {monthLabel(month, 'long')}.{' '}
              <button className="link-btn" onClick={() => setParams({ tx: 'new' })}>
                Add one
              </button>
            </p>
          ) : (
            <ul className="tx-list">
              {monthTxs.map((t) => (
                <TxRow key={t.id} t={t} members={members} onOpen={() => setParams({ tx: t.id })} />
              ))}
            </ul>
          )}
          <p className="muted small tx-total">
            {monthTxs.filter((t) => t.kind === 'expense').length} expenses · {formatBRL(monthTotal)}
          </p>
        </section>
      ) : tab === 'bills' ? (
        <section className="panel">
          {bills.length === 0 ? (
            <p className="empty">
              No recurring bills yet.{' '}
              <button className="link-btn" onClick={() => setParams({ bill: 'new' })}>
                Add rent, internet, electricity…
              </button>
            </p>
          ) : (
            <ul className="bill-list">
              {sortBills(bills, today).map((b) => {
                const state = billState(b, today);
                return (
                  <li key={b.id} className={`bill-row bill-${state}`}>
                    <button className="bill-main" onClick={() => setParams({ bill: b.id })}>
                      <span className="bill-name">
                        <span aria-hidden>{categoryInfo(b.category).icon}</span> {b.name}
                      </span>
                      <span className="muted small">
                        Day {b.dueDay}
                        {b.payer && ` · ${nameOf(members, b.payer)}`}
                      </span>
                    </button>
                    <span className="bill-amount">{formatBRL(b.amountCents)}</span>
                    <span className={`state-pill state-${state}`}>{BILL_STATE_TEXT[state]}</span>
                    {state === 'paid' ? (
                      <button className="btn btn-ghost btn-sm" onClick={() => undoPaid(b)}>
                        Undo
                      </button>
                    ) : state === 'inactive' ? (
                      <span className="bill-action-spacer" />
                    ) : (
                      <button className="btn btn-sm" onClick={() => markPaid(b)}>
                        Mark paid
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="muted small">"Paid" is for {monthLabel(thisMonth, 'long')}. Each bill resets at the start of the month.</p>
        </section>
      ) : (
        <section className="panel">
          <p className="muted small">Set a monthly limit for the categories you want to keep an eye on. Leave the rest empty.</p>
          <ul className="budget-edit-list">
            {CATEGORIES.map((c) => {
              const budget = budgets.find((b) => b.category === c.id);
              const p = progress.find((x) => x.budget.category === c.id);
              return (
                <li key={`${c.id}-${budget?.updatedAt ?? ''}`} className="budget-edit">
                  <span className="budget-edit-name">
                    <span aria-hidden>{c.icon}</span> {c.label}
                  </span>
                  <AmountInput
                    value={budget?.limitCents ?? null}
                    label={`Monthly limit for ${c.label}`}
                    onCommit={(cents) => writes.setBudget(c.id, cents, Boolean(budget)).catch(report)}
                  />
                  {budget && (
                    <button className="btn btn-ghost btn-sm" onClick={() => writes.setBudget(c.id, null, true).catch(report)}>
                      Remove
                    </button>
                  )}
                  {p && (
                    <div className="budget-edit-progress">
                      <BudgetBar progress={p} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {(editingTx === 'new' || openTx) && (
        <ExpenseDrawer
          key={openTx?.id ?? 'new'}
          transaction={openTx}
          initial={openTx ?? newExpense()}
          members={members}
          onClose={close}
          onSave={(draft) => {
            if (openTx) txMut.update(openTx.id, draft);
            else txMut.create(draft);
            close();
          }}
          onDelete={
            openTx
              ? () => {
                  txMut.remove(openTx.id);
                  close();
                }
              : undefined
          }
        />
      )}

      {(editingBill === 'new' || openBill) && (
        <BillDrawer
          key={openBill?.id ?? 'new'}
          bill={openBill}
          initial={openBill ?? (BILL_DEFAULTS as BillDraft)}
          members={members}
          onClose={close}
          onSave={(draft) => {
            if (openBill) billMut.update(openBill.id, draft);
            else billMut.create(draft);
            close();
          }}
          onDelete={
            openBill
              ? () => {
                  billMut.remove(openBill.id);
                  close();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

type Members = ReturnType<typeof useMembers>;

/** "You owe Ana", "Ana owes you" or "Ana owes Ben". */
function owesSentence(from: string, to: string, me: string, members: Members) {
  if (from === me) return <>You owe <strong>{nameOf(members, to)}</strong></>;
  if (to === me) return <><strong>{nameOf(members, from)}</strong> owes you</>;
  return <><strong>{nameOf(members, from)}</strong> owes <strong>{nameOf(members, to)}</strong></>;
}

/** "You paid Ana", "Ana paid you" or "Ana paid Ben". */
function paidSentence(from: string, to: string, me: string, members: Members) {
  if (from === me) return `You paid ${nameOf(members, to)}`;
  if (to === me) return `${nameOf(members, from)} paid you`;
  return `${nameOf(members, from)} paid ${nameOf(members, to)}`;
}

function TxRow({ t, members, onOpen }: { t: Transaction; members: Members; onOpen: () => void }) {
  const { me } = useWorkspace();
  const payer = members.find((m) => m.email === t.paidBy);
  const c = categoryInfo(t.category);
  return (
    <li>
      <button className={`tx-row${t.kind === 'settlement' ? ' tx-settlement' : ''}`} onClick={onOpen}>
        <span className="tx-date muted small">{shortDate(t.date)}</span>
        <span className="tx-icon" aria-hidden>
          {t.kind === 'settlement' ? '↔' : c.icon}
        </span>
        <span className="tx-desc">
          {t.kind === 'settlement' ? (
            <>
              {paidSentence(t.paidBy, t.paidTo, me.email, members)}
              {t.description && t.description !== 'Settle up' && <span className="muted"> · {t.description}</span>}
            </>
          ) : (
            <>
              {t.description}
              <span className="muted small"> · {c.label}</span>
            </>
          )}
        </span>
        <span className="tx-payer">
          <Avatar member={payer} size={20} />
        </span>
        <span className="tx-amount">{formatBRL(t.amountCents)}</span>
      </button>
    </li>
  );
}

function UpcomingBills({
  bills,
  today,
  onPay,
  onShowAll,
}: {
  bills: Bill[];
  today: string;
  onPay: (b: Bill) => void;
  onShowAll: () => void;
}) {
  const list = upcomingBills(bills, today, 7);
  if (bills.length === 0) {
    return (
      <p className="muted small">
        No recurring bills. <button className="link-btn" onClick={onShowAll}>Add one</button>
      </p>
    );
  }
  if (list.length === 0) return <p className="all-square"><span aria-hidden>✓</span> Nothing due in the next 7 days.</p>;
  return (
    <ul className="payments">
      {list.map(({ bill, dueDate, state }) => (
        <li key={bill.id}>
          <span>
            <strong>{bill.name}</strong>{' '}
            <span className={`state-pill state-${state}`}>{state === 'overdue' ? 'Overdue' : shortDate(dueDate)}</span>
          </span>
          <span className="payment-amount">{formatBRL(bill.amountCents)}</span>
          <button className="btn btn-sm" onClick={() => onPay(bill)}>
            Mark paid
          </button>
        </li>
      ))}
    </ul>
  );
}

