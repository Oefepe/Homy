import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AppLayout } from './layout/AppLayout';
import { useStoredState } from './lib/storage';
import { MODULES } from './modules/registry';
import { CalendarPage } from './modules/calendar/CalendarPage';
import { DietPage } from './modules/diet/DietPage';
import { FinancesPage } from './modules/finances/FinancesPage';
import { TasksPage } from './modules/tasks/TasksPage';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { HomeSetupPage } from './pages/HomeSetupPage';
import { SettingsPage } from './pages/SettingsPage';
import { WelcomePage } from './pages/WelcomePage';
import { Screen, Spinner } from './ui/Screen';
import { ToastProvider } from './ui/Toast';
import { WorkspaceProvider } from './workspace/WorkspaceContext';

function Gate() {
  const auth = useAuth();
  if (!auth.ready) {
    return (
      <Screen>
        <Spinner label="Loading…" />
      </Screen>
    );
  }
  if (!auth.mode || !auth.user) return <WelcomePage />;
  // Keyed by account, so the remembered home is read fresh after signing in or switching accounts.
  return <SignedIn key={`${auth.mode}:${auth.user.uid}`} uid={auth.user.uid} demo={auth.mode === 'demo'} />;
}

function SignedIn({ uid, demo }: { uid: string; demo: boolean }) {
  const [homeId, setHomeId] = useStoredState<string | null>(`homy.home.${uid}`, null);
  if (!demo && !homeId) return <HomeSetupPage onChoose={setHomeId} />;

  const leave = () => setHomeId(null);
  return (
    <WorkspaceProvider key={homeId ?? 'demo'} homeId={homeId} onLeave={leave}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/tasks" replace />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="finances" element={<FinancesPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="diet" element={<DietPage />} />
          {/* Events used to be a separate module; they now live in the calendar. */}
          <Route path="events" element={<Navigate to="/calendar" replace />} />
          {MODULES.filter((m) => !m.ready).map((m) => (
            <Route key={m.id} path={m.path.slice(1)} element={<ComingSoonPage module={m} />} />
          ))}
          <Route path="settings" element={<SettingsPage onLeaveHome={leave} />} />
          <Route path="*" element={<Navigate to="/tasks" replace />} />
        </Route>
      </Routes>
    </WorkspaceProvider>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Gate />
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
