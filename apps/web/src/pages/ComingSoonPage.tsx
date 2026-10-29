import type { ModuleInfo } from '../modules/registry';

export function ComingSoonPage({ module }: { module: ModuleInfo }) {
  return (
    <div className="page">
      <header className="page-head">
        <h1>
          <span aria-hidden>{module.icon}</span> {module.label}
        </h1>
        <p className="muted">{module.summary}</p>
      </header>
      <div className="callout">
        <strong>Coming in a later milestone.</strong> This module will run as its own <code>{module.id}</code> container
        and keep its data in a <code>{module.label}</code> tab of your sheet. Planned:
        <ul>
          {module.planned.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
