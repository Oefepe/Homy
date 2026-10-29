import type { ReactNode } from 'react';

/** Centered card used for sign-in, setup, loading and error states. */
export function Screen({ title, children, wide }: { title?: string; children: ReactNode; wide?: boolean }) {
  return (
    <main className="screen">
      <div className={`screen-card${wide ? ' screen-card-wide' : ''}`}>
        <div className="screen-logo" aria-hidden>
          <img src="/favicon.svg" alt="" width={40} height={40} />
        </div>
        {title && <h1>{title}</h1>}
        {children}
      </div>
    </main>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="spinner-row" role="status">
      <span className="spinner" aria-hidden />
      <span>{label}</span>
    </div>
  );
}
