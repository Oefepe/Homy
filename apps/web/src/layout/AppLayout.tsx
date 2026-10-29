import { displayName } from '@homy/core';
import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { MODULES } from '../modules/registry';
import { Avatar } from '../ui/Avatar';
import { useMembers } from '../workspace/collections';
import { useWorkspace } from '../workspace/WorkspaceContext';

export function AppLayout() {
  const ws = useWorkspace();
  const members = useMembers();
  const me = members.find((m) => m.id === ws.me.id) ?? ws.me;
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setMenuOpen(false);
  }

  return (
    <div className="app">
      <aside className={`sidebar${menuOpen ? ' open' : ''}`}>
        <div className="sidebar-head">
          <img src="/favicon.svg" alt="" width={22} height={22} />
          <div className="sidebar-title">
            <strong>{ws.title || 'Homy'}</strong>
            {ws.demo && <span className="badge">Demo</span>}
          </div>
          <button className="icon-btn menu-btn" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
            ☰
          </button>
        </div>
        <nav className="nav">
          {MODULES.map((m) => (
            <NavLink key={m.id} to={m.path} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              <span className="nav-icon" aria-hidden>
                {m.icon}
              </span>
              <span>{m.label}</span>
              {!m.ready && <span className="soon">soon</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <NavLink to="/settings" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="nav-icon" aria-hidden>
              ⚙️
            </span>
            <span>Settings</span>
          </NavLink>
          <div className="me">
            <Avatar member={me} size={24} />
            <span className="me-name">{displayName(me)}</span>
          </div>
        </div>
      </aside>

      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
