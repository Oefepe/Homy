import {
  BILL_DEFAULTS,
  EVENT_DEFAULTS,
  MEAL_DEFAULTS,
  RECIPE_DEFAULTS,
  SHOPPING_DEFAULTS,
  weekStartOf,
  DEMO_PARTNER,
  DEMO_USER,
  FINANCE_SETTINGS_ID,
  MEMBER_COLORS,
  TASK_DEFAULTS,
  TRANSACTION_DEFAULTS,
  addDays,
  addMonths,
  monthOf,
  toISODate,
  type Bill,
  type Budget,
  type CalendarEvent,
  type Meal,
  type Recipe,
  type ShoppingItem,
  type FinanceSettings,
  type Home,
  type Member,
  type Task,
  type Transaction,
} from '@homy/core';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { ensureMember, watchHome } from '../data/homes';
import { firestoreStore, memoryStore, type HomeStore } from '../data/store';
import { firebase } from '../firebase';
import { describeError } from '../lib/errors';
import { Screen, Spinner } from '../ui/Screen';

export interface WorkspaceValue {
  store: HomeStore;
  /** Changes when the home changes, for keys that must never mix two homes' data. */
  key: string;
  title: string;
  demo: boolean;
  /** Null in demo mode. */
  home: Home | null;
  me: Member;
  initialMembers: Member[];
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

function demoWorkspace(): WorkspaceValue {
  const now = new Date().toISOString();
  const today = toISODate(new Date());
  const sys = (id: string) => ({ id, createdAt: now, updatedAt: now, updatedBy: DEMO_USER.email });
  const me: Member = { ...sys('demo'), ...DEMO_USER, color: MEMBER_COLORS[0] };
  const partner: Member = { ...sys('demo-partner'), ...DEMO_PARTNER, color: MEMBER_COLORS[1] };
  const task = (id: string, t: Partial<Task>): Task => ({ ...TASK_DEFAULTS, ...sys(id), ...t });
  const tasks: Task[] = [
    task('d1', { title: 'Take out the recycling', assignee: me.email, dueDate: today, tags: ['weekly'] }),
    task('d2', { title: 'Book the plumber', priority: 'high', status: 'doing', assignee: partner.email, dueDate: addDays(today, -1) }),
    task('d3', { title: 'Buy groceries', tags: ['shopping'], dueDate: addDays(today, 2) }),
    task('d4', { title: 'Water the plants', status: 'done', completedAt: now, assignee: me.email }),
  ];
  const month = monthOf(today);
  const tx = (id: string, t: Partial<Transaction>): Transaction => ({ ...TRANSACTION_DEFAULTS, ...sys(id), date: today, ...t });
  const transactions: Transaction[] = [
    tx('f1', { description: 'Supermarket', amountCents: 38450, category: 'groceries', paidBy: me.email, date: addDays(today, -2) }),
    tx('f2', { description: 'Pizza night', amountCents: 9800, category: 'dining', paidBy: partner.email, date: addDays(today, -1) }),
    tx('f3', { description: 'Electricity', amountCents: 21300, category: 'utilities', paidBy: partner.email, date: addDays(today, -6) }),
    tx('f4', { description: 'Uber', amountCents: 3200, category: 'transport', paidBy: me.email }),
    tx('f5', { description: 'Supermarket', amountCents: 41000, category: 'groceries', paidBy: partner.email, date: `${addMonths(month, -1)}-12` }),
    tx('f6', { description: 'Cinema', amountCents: 7600, category: 'fun', paidBy: me.email, date: `${addMonths(month, -1)}-20` }),
    tx('f7', { description: 'Pharmacy', amountCents: 5400, category: 'health', paidBy: me.email, date: `${addMonths(month, -2)}-08` }),
  ];
  const bills: Bill[] = [
    { ...BILL_DEFAULTS, ...sys('b1'), name: 'Rent', amountCents: 250000, category: 'housing', dueDay: 5, payer: me.email },
    { ...BILL_DEFAULTS, ...sys('b2'), name: 'Internet', amountCents: 11990, category: 'utilities', dueDay: 15, payer: partner.email },
  ];
  const budgets: Budget[] = [
    { ...sys('groceries'), category: 'groceries', limitCents: 120000 },
    { ...sys('dining'), category: 'dining', limitCents: 30000 },
  ];
  const event = (id: string, e: Partial<CalendarEvent>): CalendarEvent => ({ ...EVENT_DEFAULTS, ...sys(id), date: today, ...e });
  const events: CalendarEvent[] = [
    event('e1', { title: 'Dentist', kind: 'appointment', date: addDays(today, 3), startTime: '09:30', endTime: '10:15', location: 'Clínica Sorriso', people: [partner.email] }),
    event('e2', { title: 'Dinner with friends', kind: 'social', date: addDays(today, 5), startTime: '20:00', location: 'Our place', checklist: [
      { id: 'c1', text: 'Buy wine', done: true },
      { id: 'c2', text: 'Clean the balcony', done: false },
      { id: 'c3', text: 'Order dessert', done: false },
    ] }),
    event('e3', { title: 'Weekend at the beach', kind: 'trip', date: addDays(today, 9), endDate: addDays(today, 11), checklist: [
      { id: 'c4', text: 'Book the pousada', done: true },
      { id: 'c5', text: 'Sunscreen', done: false },
    ] }),
    event('e4', { title: 'Yoga', kind: 'event', date: addDays(today, -14), startTime: '07:00', endTime: '08:00', repeat: 'weekly', people: [me.email] }),
    event('e5', { title: `${partner.name}'s birthday`, kind: 'birthday', date: `1994-${addDays(today, 16).slice(5)}`, repeat: 'yearly' }),
  ];
  const ing = (id: string, name: string, quantity: number | null, unit = '') => ({ id, name, quantity, unit });
  const recipe = (id: string, r: Partial<Recipe>): Recipe => ({ ...RECIPE_DEFAULTS, ...sys(id), ...r });
  const recipes: Recipe[] = [
    recipe('r1', { name: 'Overnight oats', servings: 1, prepMinutes: 5, calories: 380, tags: ['breakfast', 'quick'], ingredients: [ing('i1', 'Rolled oats', 50, 'g'), ing('i2', 'Milk', 150, 'ml'), ing('i3', 'Banana', 1), ing('i4', 'Honey', 1, 'tsp')], steps: 'Mix everything in a jar the night before. Keep in the fridge.' }),
    recipe('r2', { name: 'Lasagna', servings: 4, prepMinutes: 75, calories: 650, tags: ['comfort'], ingredients: [ing('i5', 'Pasta sheets', 250, 'g'), ing('i6', 'Ground beef', 500, 'g'), ing('i7', 'Tomato sauce', 2, 'can'), ing('i8', 'Mozzarella', 300, 'g'), ing('i9', 'Salt', null)] }),
    recipe('r3', { name: 'Chicken salad', servings: 2, prepMinutes: 20, calories: 420, tags: ['quick', 'light'], ingredients: [ing('i10', 'Chicken breast', 300, 'g'), ing('i11', 'Lettuce', 1), ing('i12', 'Cherry tomatoes', 200, 'g'), ing('i13', 'Olive oil', null)] }),
    recipe('r4', { name: 'Rice and beans', servings: 4, prepMinutes: 40, tags: ['brazilian'], ingredients: [ing('i14', 'Rice', 2, 'cup'), ing('i15', 'Black beans', 500, 'g'), ing('i16', 'Garlic', 3, 'clove'), ing('i17', 'Onion', 1)] }),
  ];
  const week = weekStartOf(today);
  const meal = (id: string, day: number, m: Partial<Meal>): Meal => ({ ...MEAL_DEFAULTS, ...sys(id), date: addDays(week, day), ...m });
  const meals: Meal[] = [
    meal('m1', 1, { slot: 'breakfast', recipeId: 'r1', title: 'Overnight oats', servings: 1, people: [me.email] }),
    meal('m2', 1, { slot: 'dinner', recipeId: 'r3', title: 'Chicken salad', servings: 2 }),
    meal('m3', 2, { slot: 'lunch', recipeId: 'r4', title: 'Rice and beans', servings: 4, notes: 'Makes leftovers for Thursday' }),
    meal('m4', 3, { slot: 'dinner', recipeId: 'r2', title: 'Lasagna', servings: 4 }),
    meal('m5', 4, { slot: 'lunch', title: 'Leftovers', servings: 2 }),
    meal('m6', 5, { slot: 'dinner', title: 'Eating out', servings: 2 }),
  ];
  const item = (id: string, s: Partial<ShoppingItem>): ShoppingItem => ({ ...SHOPPING_DEFAULTS, ...sys(id), ...s });
  const shopping: ShoppingItem[] = [
    item('s1', { name: 'Coffee', quantity: 500, unit: 'g' }),
    item('s2', { name: 'Toilet paper', quantity: null }),
    item('s3', { name: 'Eggs', quantity: 12, done: true }),
  ];
  const settings: FinanceSettings[] = [{ ...sys(FINANCE_SETTINGS_ID), shares: { [me.email]: 60, [partner.email]: 40 } }];

  return {
    store: memoryStore(DEMO_USER.email, { members: [me, partner], tasks, transactions, bills, budgets, settings, events, recipes, meals, shopping }),
    key: 'demo',
    title: 'Demo home',
    demo: true,
    home: null,
    me,
    initialMembers: [me, partner],
  };
}

type State =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'missing' }
  | { status: 'ready'; home: Home; members: Member[] };

/** Opens one home (or the demo): joins it if needed, then keeps its name in sync. */
export function WorkspaceProvider({
  homeId,
  onLeave,
  children,
}: {
  /** Ignored in demo mode. */
  homeId: string | null;
  /** Go back to choosing or creating a home. */
  onLeave: () => void;
  children: ReactNode;
}) {
  const auth = useAuth();
  const user = auth.user!;
  const demo = auth.mode === 'demo';
  const [demoValue] = useState(() => (demo ? demoWorkspace() : null));
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (demo || !homeId) return;
    const { db } = firebase();
    let members: Member[] | null = null;
    let home: Home | null | undefined;
    let cancelled = false;
    const publish = () => {
      if (cancelled || members === null || home === undefined) return;
      setState(home ? { status: 'ready', home, members } : { status: 'missing' });
    };
    const fail = (error: unknown) => !cancelled && setState({ status: 'error', error });

    setState({ status: 'loading' });
    let unsubscribe = () => {};
    // Join first: membership is checked by the security rules on everything that follows.
    ensureMember(db, homeId, user)
      .then((list) => {
        members = list;
        unsubscribe = watchHome(db, homeId, (h) => ((home = h), publish()), fail);
      })
      .catch(fail);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [demo, homeId, user, attempt]);

  if (demoValue) return <WorkspaceContext.Provider value={demoValue}>{children}</WorkspaceContext.Provider>;

  if (state.status === 'loading') {
    return (
      <Screen>
        <Spinner label="Opening your home…" />
      </Screen>
    );
  }

  if (state.status !== 'ready') {
    return (
      <Screen title="Can't open this home">
        <p className="error-text">
          {state.status === 'missing'
            ? 'This home no longer exists, or you were removed from it.'
            : describeError(state.error, user.email)}
        </p>
        <div className="row-actions">
          {state.status === 'error' && (
            <button className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          )}
          <button className="btn" onClick={onLeave}>
            Choose another home
          </button>
          <button className="btn btn-ghost" onClick={auth.signOut}>
            Sign out
          </button>
        </div>
      </Screen>
    );
  }

  return (
    <ReadyWorkspace home={state.home} members={state.members} user={user}>
      {children}
    </ReadyWorkspace>
  );
}

function ReadyWorkspace({
  home,
  members,
  user,
  children,
}: {
  home: Home;
  members: Member[];
  user: { uid: string; email: string };
  children: ReactNode;
}) {
  const [store] = useState(() => firestoreStore(firebase().db, home.id, user.email));
  const me = members.find((m) => m.id === user.uid)!;
  const value: WorkspaceValue = { store, key: home.id, title: home.name, demo: false, home, me, initialMembers: members };
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside <WorkspaceProvider>');
  return ctx;
}
