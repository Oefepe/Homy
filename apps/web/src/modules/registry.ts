/** Every module in the sidebar. Each one keeps its data in its own Firestore collection. */
export interface ModuleInfo {
  id: string;
  path: string;
  icon: string;
  label: string;
  ready: boolean;
  /** Shown on the placeholder page until the module is built. */
  summary: string;
  planned: string[];
}

export const MODULES: ModuleInfo[] = [
  {
    id: 'tasks',
    path: '/tasks',
    icon: '✅',
    label: 'Tasks',
    ready: true,
    summary: 'Chores and to-dos for the house.',
    planned: [],
  },
  {
    id: 'finances',
    path: '/finances',
    icon: '💰',
    label: 'Finances',
    ready: true,
    summary: 'Shared spending, budgets and bills.',
    planned: [],
  },
  {
    id: 'calendar',
    path: '/calendar',
    icon: '📅',
    label: 'Calendar',
    ready: true,
    summary: 'Events, birthdays, task due dates and bills in one place.',
    planned: [],
  },
  {
    id: 'diet',
    path: '/diet',
    icon: '🥗',
    label: 'Diet',
    ready: true,
    summary: 'Week meal plan, recipes and the shopping list.',
    planned: [],
  },
];
