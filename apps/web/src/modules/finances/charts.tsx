import { categoryInfo, formatBRL, monthLabel, type BudgetProgress, type CategoryId } from '@homy/core';
import { useState } from 'react';

/**
 * Spending per category as a sorted horizontal bar list: one hue (it's magnitude, not identity),
 * label and value on each row so nothing depends on colour or hover.
 */
export function CategoryBars({ spending }: { spending: Map<CategoryId, number> }) {
  const rows = [...spending.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (rows.length === 0) return <p className="muted small">No spending this month yet.</p>;
  const max = rows[0]![1];
  const total = rows.reduce((a, [, v]) => a + v, 0);
  return (
    <ul className="hbars" aria-label="Spending by category">
      {rows.map(([id, cents]) => {
        const c = categoryInfo(id);
        return (
          <li key={id} className="hbar-row" title={`${c.label}: ${formatBRL(cents)} (${Math.round((cents / total) * 100)}%)`}>
            <span className="hbar-label">
              <span aria-hidden>{c.icon}</span> {c.label}
            </span>
            <span className="hbar-track">
              <span className="hbar-fill" style={{ width: `${Math.max(2, (cents / max) * 100)}%` }} />
            </span>
            <span className="hbar-value">{formatBRL(cents)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Spending per month: vertical bars on one baseline, hover shows the exact amount. */
export function MonthBars({
  data,
  selected,
  onSelect,
}: {
  data: { month: string; totalCents: number }[];
  selected: string;
  onSelect?: (month: string) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...data.map((d) => d.totalCents));
  const shown = data.find((d) => d.month === (hover ?? selected));
  return (
    <figure className="vbars-figure">
      <figcaption className="vbars-caption">
        {shown ? (
          <>
            <strong>{formatBRL(shown.totalCents)}</strong> <span className="muted small">in {monthLabel(shown.month, 'long')}</span>
          </>
        ) : (
          <span className="muted small">Hover a month</span>
        )}
      </figcaption>
      <div className="vbars" role="list" aria-label="Spending per month">
        {data.map((d) => (
          <button
            key={d.month}
            role="listitem"
            type="button"
            className={`vbar-col${d.month === selected ? ' selected' : ''}`}
            onMouseEnter={() => setHover(d.month)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(d.month)}
            onBlur={() => setHover(null)}
            onClick={() => onSelect?.(d.month)}
            aria-label={`${monthLabel(d.month, 'long')}: ${formatBRL(d.totalCents)}`}
          >
            <span className="vbar-area">
              <span className="vbar" style={{ height: `${d.totalCents > 0 ? Math.max(3, (d.totalCents / max) * 100) : 0}%` }} />
            </span>
            <span className="vbar-label">{monthLabel(d.month).split(' ')[0]}</span>
          </button>
        ))}
      </div>
    </figure>
  );
}

const STATE_TEXT = { ok: 'On track', near: 'Close to limit', over: 'Over budget' } as const;
const STATE_ICON = { ok: '✓', near: '!', over: '✕' } as const;

/** One budget: progress bar plus a text state, so the status never relies on colour alone. */
export function BudgetBar({ progress }: { progress: BudgetProgress }) {
  const { budget, spentCents, ratio, state } = progress;
  const c = categoryInfo(budget.category);
  const left = budget.limitCents - spentCents;
  return (
    <div className={`budget budget-${state}`}>
      <div className="budget-head">
        <span>
          <span aria-hidden>{c.icon}</span> {c.label}
        </span>
        <span className="small">
          {formatBRL(spentCents)} <span className="muted">of {formatBRL(budget.limitCents)}</span>
        </span>
      </div>
      <div className="budget-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
        <span className="budget-fill" style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      </div>
      <div className="budget-foot small">
        <span className="budget-state">
          <span aria-hidden>{STATE_ICON[state]}</span> {STATE_TEXT[state]}
        </span>
        <span className="muted">{left >= 0 ? `${formatBRL(left)} left` : `${formatBRL(-left)} over`}</span>
      </div>
    </div>
  );
}
