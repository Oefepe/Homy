import { FINANCE_LIMITS, type Bill, type CategoryId, type Member, type Transaction } from '@homy/core';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AmountInput, CategorySelect, MemberSelect } from './fields';

function Drawer({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </aside>
    </div>
  );
}

function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <button
      type="button"
      className={`btn btn-sm ${confirm ? 'btn-danger' : 'btn-ghost'}`}
      onClick={() => (confirm ? onDelete() : setConfirm(true))}
      onBlur={() => setConfirm(false)}
    >
      {confirm ? 'Click again to delete' : 'Delete'}
    </button>
  );
}

export type ExpenseDraft = Pick<Transaction, 'kind' | 'description' | 'amountCents' | 'category' | 'paidBy' | 'paidTo' | 'date' | 'notes'>;

/** Add or edit an expense or a settle-up payment. */
export function ExpenseDrawer({
  transaction,
  initial,
  members,
  onClose,
  onSave,
  onDelete,
}: {
  transaction?: Transaction;
  initial: ExpenseDraft;
  members: Member[];
  onClose: () => void;
  onSave: (draft: ExpenseDraft) => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState<ExpenseDraft>(initial);
  const [amount, setAmount] = useState<number | null>(initial.amountCents || null);
  const set = <K extends keyof ExpenseDraft>(key: K, value: ExpenseDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const settlement = draft.kind === 'settlement';
  const valid =
    amount !== null &&
    draft.paidBy !== '' &&
    /^\d{4}-\d{2}-\d{2}$/.test(draft.date) &&
    (settlement ? draft.paidTo !== '' && draft.paidTo !== draft.paidBy : draft.description.trim() !== '');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    onSave({
      ...draft,
      amountCents: amount!,
      description: (draft.description.trim() || (settlement ? 'Settle up' : '')).slice(0, FINANCE_LIMITS.description),
      paidTo: settlement ? draft.paidTo : '',
      category: settlement ? 'other' : draft.category,
    });
  };

  return (
    <Drawer label={transaction ? 'Edit expense' : 'New expense'} onClose={onClose}>
      <form onSubmit={submit} className="drawer-form">
        <div className="drawer-top">
          <div className="tabs" role="tablist" aria-label="Type">
            <button type="button" role="tab" aria-selected={!settlement} className={`tab${!settlement ? ' active' : ''}`} onClick={() => set('kind', 'expense')}>
              Expense
            </button>
            <button type="button" role="tab" aria-selected={settlement} className={`tab${settlement ? ' active' : ''}`} onClick={() => set('kind', 'settlement')}>
              Settle up
            </button>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>

        <input
          className="title-input"
          placeholder={settlement ? 'Settle up' : 'What was it?'}
          autoFocus={!transaction}
          value={draft.description}
          maxLength={FINANCE_LIMITS.description}
          onChange={(e) => set('description', e.target.value)}
          aria-label="Description"
        />

        <dl className="props">
          <dt>Amount</dt>
          <dd>
            <AmountInput value={amount} onChange={setAmount} />
          </dd>
          <dt>{settlement ? 'From' : 'Paid by'}</dt>
          <dd>
            <MemberSelect value={draft.paidBy} members={members} onChange={(v) => set('paidBy', v)} label="Paid by" />
          </dd>
          {settlement ? (
            <>
              <dt>To</dt>
              <dd>
                <MemberSelect value={draft.paidTo} members={members} onChange={(v) => set('paidTo', v)} label="Paid to" allowNone="Choose…" />
              </dd>
            </>
          ) : (
            <>
              <dt>Category</dt>
              <dd>
                <CategorySelect value={draft.category} onChange={(v) => set('category', v as CategoryId)} />
              </dd>
            </>
          )}
          <dt>Date</dt>
          <dd>
            <input type="date" className="input" value={draft.date} onChange={(e) => set('date', e.target.value)} />
          </dd>
        </dl>

        {settlement && <p className="muted small">Records money one person paid the other back. It isn't counted as spending.</p>}

        <textarea
          className="notes"
          placeholder="Notes…"
          rows={4}
          value={draft.notes}
          maxLength={FINANCE_LIMITS.notes}
          onChange={(e) => set('notes', e.target.value)}
          aria-label="Notes"
        />

        <footer className="drawer-foot">
          <button type="submit" className="btn btn-primary" disabled={!valid}>
            {transaction ? 'Save' : settlement ? 'Record payment' : 'Add expense'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <span className="spacer" />
          {onDelete && <DeleteButton onDelete={onDelete} />}
        </footer>
      </form>
    </Drawer>
  );
}

export type BillDraft = Pick<Bill, 'name' | 'amountCents' | 'category' | 'dueDay' | 'payer' | 'active'>;

/** Add or edit a recurring bill. */
export function BillDrawer({
  bill,
  initial,
  members,
  onClose,
  onSave,
  onDelete,
}: {
  bill?: Bill;
  initial: BillDraft;
  members: Member[];
  onClose: () => void;
  onSave: (draft: BillDraft) => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState<BillDraft>(initial);
  const [amount, setAmount] = useState<number | null>(initial.amountCents || null);
  const set = <K extends keyof BillDraft>(key: K, value: BillDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const valid = draft.name.trim() !== '' && amount !== null && draft.dueDay >= 1 && draft.dueDay <= 31;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onSave({ ...draft, name: draft.name.trim().slice(0, FINANCE_LIMITS.billName), amountCents: amount! });
  };

  return (
    <Drawer label={bill ? 'Edit bill' : 'New bill'} onClose={onClose}>
      <form onSubmit={submit} className="drawer-form">
        <div className="drawer-top">
          <span className="muted small">Recurring bill</span>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        <input
          className="title-input"
          placeholder="Rent, internet…"
          autoFocus={!bill}
          value={draft.name}
          maxLength={FINANCE_LIMITS.billName}
          onChange={(e) => set('name', e.target.value)}
          aria-label="Bill name"
        />
        <dl className="props">
          <dt>Amount</dt>
          <dd>
            <AmountInput value={amount} onChange={setAmount} label="Usual amount" />
          </dd>
          <dt>Due day</dt>
          <dd>
            <select className="select" value={draft.dueDay} onChange={(e) => set('dueDay', Number(e.target.value))} aria-label="Due day">
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  Day {d}
                </option>
              ))}
            </select>
          </dd>
          <dt>Category</dt>
          <dd>
            <CategorySelect value={draft.category} onChange={(v) => set('category', v as CategoryId)} />
          </dd>
          <dt>Usually paid by</dt>
          <dd>
            <MemberSelect value={draft.payer} members={members} onChange={(v) => set('payer', v)} label="Usually paid by" allowNone="Whoever marks it paid" />
          </dd>
          <dt>Active</dt>
          <dd>
            <label className="toggle">
              <input type="checkbox" checked={draft.active} onChange={(e) => set('active', e.target.checked)} /> Remind us every month
            </label>
          </dd>
        </dl>
        <p className="muted small">Marking a bill paid adds it as an expense, split like any other.</p>
        <footer className="drawer-foot">
          <button type="submit" className="btn btn-primary" disabled={!valid}>
            {bill ? 'Save' : 'Add bill'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <span className="spacer" />
          {onDelete && <DeleteButton onDelete={onDelete} />}
        </footer>
      </form>
    </Drawer>
  );
}
