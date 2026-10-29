import { amountInputText, CATEGORIES, displayName, findMember, parseAmount, type Member } from '@homy/core';
import { useState } from 'react';

/**
 * R$ amount field. Accepts "12,50", "1.234,56" or "12.5". Calls onChange with centavos
 * (or null while the text isn't a valid amount).
 */
export function AmountInput({
  value,
  onChange,
  onCommit,
  label = 'Amount',
  autoFocus,
}: {
  value: number | null;
  onChange?: (cents: number | null) => void;
  /** Called on blur with a valid amount that differs from `value`. */
  onCommit?: (cents: number) => void;
  label?: string;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(value ? amountInputText(value) : '');
  const parsed = text.trim() ? parseAmount(text) : null;
  const invalid = text.trim() !== '' && parsed === null;
  return (
    <span className={`amount-input${invalid ? ' invalid' : ''}`}>
      <span className="amount-prefix" aria-hidden>
        R$
      </span>
      <input
        className="input"
        inputMode="decimal"
        placeholder="0,00"
        value={text}
        autoFocus={autoFocus}
        aria-label={label}
        aria-invalid={invalid}
        onChange={(e) => {
          setText(e.target.value);
          onChange?.(e.target.value.trim() ? parseAmount(e.target.value) : null);
        }}
        onBlur={() => {
          if (parsed !== null) {
            setText(amountInputText(parsed));
            if (parsed !== value) onCommit?.(parsed);
          }
        }}
      />
    </span>
  );
}

export function CategorySelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Category">
      {CATEGORIES.map((c) => (
        <option key={c.id} value={c.id}>
          {c.icon} {c.label}
        </option>
      ))}
    </select>
  );
}

export function MemberSelect({
  value,
  members,
  onChange,
  label,
  allowNone,
}: {
  value: string;
  members: Member[];
  onChange: (email: string) => void;
  label: string;
  /** Adds an empty option with this text (e.g. "Anyone"). */
  allowNone?: string;
}) {
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {allowNone !== undefined && <option value="">{allowNone}</option>}
      {members.map((m) => (
        <option key={m.id} value={m.email}>
          {displayName(m)}
        </option>
      ))}
      {value && !findMember(members, value) && <option value={value}>{value}</option>}
    </select>
  );
}

/** Display name for an email, falling back to the email's first part. */
export function nameOf(members: Member[], email: string): string {
  const m = findMember(members, email);
  return m ? displayName(m) : email.split('@')[0] || email;
}
