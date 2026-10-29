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
    id: 'events',
    path: '/events',
    icon: '🎉',
    label: 'Events',
    ready: false,
    summary: 'Plans, appointments and occasions.',
    planned: [
      'Events with date, time, place, people and notes',
      'Checklists per event (what to bring, what to book)',
      'Birthdays and anniversaries that repeat every year',
    ],
  },
  {
    id: 'calendar',
    path: '/calendar',
    icon: '📅',
    label: 'Calendar',
    ready: false,
    summary: 'One view of everything with a date.',
    planned: [
      'Month and week views',
      'Shows events, task due dates, bills and planned meals together',
      'Colour by person; click a day to add something',
    ],
  },
  {
    id: 'diet',
    path: '/diet',
    icon: '🥗',
    label: 'Diet',
    ready: false,
    summary: 'Meal plans, recipes and groceries.',
    planned: [
      'Weekly meal plan (breakfast, lunch, dinner) per person',
      'Recipe library with ingredients',
      'Shopping list generated from the week’s meals',
      'Optional calorie / macro tracking',
    ],
  },
];
