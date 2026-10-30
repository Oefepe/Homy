/**
 * Homy's data model. Each type is one Firestore collection under `homes/{homeId}/`.
 * firestore.rules checks the same fields and limits on every write.
 */

/** Fields every stored document gets. Timestamps are ISO-8601 strings. */
export interface SystemFields {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** Email of whoever last changed the document. */
  updatedBy: string;
}

export type SystemField = keyof SystemFields;
/** What callers pass when creating a document: any subset of the fields, the rest get defaults. */
export type NewOf<T extends SystemFields> = Partial<Omit<T, SystemField>>;
export type PatchOf<T extends SystemFields> = Partial<Omit<T, SystemField>>;

/** The shared home itself: `homes/{homeId}`. */
export interface Home {
  id: string;
  name: string;
  /** Lower-case Google emails allowed in. Adding your partner's email here is how you invite them. */
  memberEmails: string[];
  ownerUid: string;
  createdAt: string;
}

export const LIMITS = {
  homeName: 80,
  maxMembers: 10,
  memberName: 80,
  taskTitle: 200,
  taskNotes: 5000,
  maxTags: 20,
  tagLength: 40,
} as const;

/** People sharing the home: `homes/{homeId}/members/{uid}`. Added when someone opens the home. */
export interface Member extends SystemFields {
  name: string;
  email: string;
  color: string;
}

export const MEMBER_DEFAULTS: Omit<Member, SystemField> = { name: '', email: '', color: '#7c6f64' };

export const TASK_STATUSES = ['todo', 'doing', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

/** `homes/{homeId}/tasks/{taskId}` */
export interface Task extends SystemFields {
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** Member email, or empty for "anyone". */
  assignee: string;
  /** YYYY-MM-DD */
  dueDate: string | null;
  tags: string[];
  notes: string;
  completedAt: string | null;
}

export const TASK_DEFAULTS: Omit<Task, SystemField> = {
  title: '',
  status: 'todo',
  priority: 'medium',
  assignee: '',
  dueDate: null,
  tags: [],
  notes: '',
  completedAt: null,
};

// ── Finances ────────────────────────────────────────────────────────────────
// Money is stored as whole centavos (integers), always in BRL.

export const CATEGORIES = [
  { id: 'groceries', label: 'Groceries', icon: '🛒' },
  { id: 'housing', label: 'Rent & housing', icon: '🏠' },
  { id: 'utilities', label: 'Utilities', icon: '💡' },
  { id: 'transport', label: 'Transport', icon: '🚗' },
  { id: 'dining', label: 'Eating out', icon: '🍽️' },
  { id: 'household', label: 'Household', icon: '🧺' },
  { id: 'health', label: 'Health', icon: '💊' },
  { id: 'fun', label: 'Fun', icon: '🎬' },
  { id: 'travel', label: 'Travel', icon: '✈️' },
  { id: 'other', label: 'Other', icon: '📦' },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as CategoryId[];

export const TRANSACTION_KINDS = ['expense', 'settlement'] as const;
export type TransactionKind = (typeof TRANSACTION_KINDS)[number];

/**
 * `homes/{homeId}/transactions/{id}`. An expense is split between members by the home's shares.
 * A settlement is one person paying another back.
 */
export interface Transaction extends SystemFields {
  kind: TransactionKind;
  description: string;
  amountCents: number;
  category: CategoryId;
  /** Email of who paid. */
  paidBy: string;
  /** Settlements only: email of who received the money. */
  paidTo: string;
  /** YYYY-MM-DD */
  date: string;
  /** Set when the expense came from marking a recurring bill as paid. */
  billId: string;
  notes: string;
}

export const TRANSACTION_DEFAULTS: Omit<Transaction, SystemField> = {
  kind: 'expense',
  description: '',
  amountCents: 0,
  category: 'other',
  paidBy: '',
  paidTo: '',
  date: '1970-01-01',
  billId: '',
  notes: '',
};

/** `homes/{homeId}/budgets/{categoryId}`: a monthly spending limit for one category. */
export interface Budget extends SystemFields {
  category: CategoryId;
  limitCents: number;
}

export const BUDGET_DEFAULTS: Omit<Budget, SystemField> = { category: 'other', limitCents: 0 };

/** `homes/{homeId}/bills/{id}`: something paid every month (rent, internet…). */
export interface Bill extends SystemFields {
  name: string;
  amountCents: number;
  category: CategoryId;
  /** Day of the month it's due (1–31; short months use their last day). */
  dueDay: number;
  /** Who usually pays it (email), or empty. */
  payer: string;
  active: boolean;
  /** Months already paid, as YYYY-MM (the most recent 24 are kept). */
  paidMonths: string[];
}

export const BILL_DEFAULTS: Omit<Bill, SystemField> = {
  name: '',
  amountCents: 0,
  category: 'utilities',
  dueDay: 10,
  payer: '',
  active: true,
  paidMonths: [],
};

/** `homes/{homeId}/settings/finances`: home-wide finance settings. */
export interface FinanceSettings extends SystemFields {
  /** Percentage of each shared expense that each member (by email) pays, e.g. { a: 60, b: 40 }. */
  shares: Record<string, number>;
}

export const FINANCE_SETTINGS_ID = 'finances';
export const FINANCE_SETTINGS_DEFAULTS: Omit<FinanceSettings, SystemField> = { shares: {} };

export const FINANCE_LIMITS = {
  /** R$ 10 million, in centavos. */
  maxAmountCents: 1_000_000_000,
  description: 120,
  notes: 2000,
  billName: 80,
  paidMonthsKept: 24,
} as const;

// ── Calendar ────────────────────────────────────────────────────────────────

export const EVENT_KINDS = [
  { id: 'event', label: 'Event', icon: '📌' },
  { id: 'appointment', label: 'Appointment', icon: '🩺' },
  { id: 'social', label: 'Social', icon: '🥂' },
  { id: 'trip', label: 'Trip', icon: '🧳' },
  { id: 'birthday', label: 'Birthday', icon: '🎂' },
  { id: 'anniversary', label: 'Anniversary', icon: '💞' },
  { id: 'reminder', label: 'Reminder', icon: '🔔' },
] as const;
export type EventKind = (typeof EVENT_KINDS)[number]['id'];
export const EVENT_KIND_IDS = EVENT_KINDS.map((k) => k.id) as EventKind[];

export const EVENT_REPEATS = ['none', 'weekly', 'monthly', 'yearly'] as const;
export type EventRepeat = (typeof EVENT_REPEATS)[number];

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

/** `homes/{homeId}/events/{id}`: anything with a date: plans, appointments, birthdays, trips. */
export interface CalendarEvent extends SystemFields {
  title: string;
  kind: EventKind;
  /** First day, YYYY-MM-DD. For repeating events, the first occurrence. */
  date: string;
  /** Last day for events that span several days (YYYY-MM-DD), or null for one day. */
  endDate: string | null;
  /** HH:MM, or null for all-day. */
  startTime: string | null;
  /** HH:MM, or null. Only set when startTime is. */
  endTime: string | null;
  location: string;
  /** Who it's for (emails). Empty means everyone. */
  people: string[];
  repeat: EventRepeat;
  /** What to bring, book or do. */
  checklist: ChecklistItem[];
  notes: string;
}

export const EVENT_DEFAULTS: Omit<CalendarEvent, SystemField> = {
  title: '',
  kind: 'event',
  date: '1970-01-01',
  endDate: null,
  startTime: null,
  endTime: null,
  location: '',
  people: [],
  repeat: 'none',
  checklist: [],
  notes: '',
};

export const EVENT_LIMITS = {
  title: 120,
  location: 200,
  notes: 5000,
  checklistItems: 50,
  checklistText: 200,
  people: 10,
} as const;

// ── Diet ────────────────────────────────────────────────────────────────────

export const MEAL_SLOTS = [
  { id: 'breakfast', label: 'Breakfast', icon: '🥐' },
  { id: 'lunch', label: 'Lunch', icon: '🥗' },
  { id: 'dinner', label: 'Dinner', icon: '🍝' },
  { id: 'snack', label: 'Snack', icon: '🍎' },
] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number]['id'];
export const MEAL_SLOT_IDS = MEAL_SLOTS.map((s) => s.id) as MealSlot[];

export interface Ingredient {
  id: string;
  name: string;
  /** null for "to taste" ingredients like salt. */
  quantity: number | null;
  /** "g", "ml", "tbsp"… or empty for a count ("2 eggs"). */
  unit: string;
}

/** `homes/{homeId}/recipes/{id}` */
export interface Recipe extends SystemFields {
  name: string;
  /** How many servings the ingredient amounts make. */
  servings: number;
  ingredients: Ingredient[];
  steps: string;
  tags: string[];
  prepMinutes: number | null;
  /** Per serving, if you track it. */
  calories: number | null;
  /** Where the recipe came from (a website, a video). */
  url: string;
}

export const RECIPE_DEFAULTS: Omit<Recipe, SystemField> = {
  name: '',
  servings: 2,
  ingredients: [],
  steps: '',
  tags: [],
  prepMinutes: null,
  calories: null,
  url: '',
};

/** `homes/{homeId}/meals/{id}`: one planned meal on one day. */
export interface Meal extends SystemFields {
  /** YYYY-MM-DD */
  date: string;
  slot: MealSlot;
  /** A recipe from the library, or empty for a quick note ("Leftovers", "Eating out"). */
  recipeId: string;
  /** The recipe's name when planned, or the quick note. */
  title: string;
  /** Servings to cook; scales the recipe's ingredients on the shopping list. */
  servings: number;
  /** Who's eating (emails). Empty means everyone. */
  people: string[];
  notes: string;
}

export const MEAL_DEFAULTS: Omit<Meal, SystemField> = {
  date: '1970-01-01',
  slot: 'dinner',
  recipeId: '',
  title: '',
  servings: 2,
  people: [],
  notes: '',
};

/** `homes/{homeId}/shopping/{id}`: one line on the shared shopping list. */
export interface ShoppingItem extends SystemFields {
  name: string;
  quantity: number | null;
  unit: string;
  done: boolean;
}

export const SHOPPING_DEFAULTS: Omit<ShoppingItem, SystemField> = { name: '', quantity: null, unit: '', done: false };

export const DIET_LIMITS = {
  name: 120,
  ingredients: 60,
  unit: 20,
  steps: 10000,
  tags: 10,
  url: 500,
  notes: 1000,
  maxServings: 50,
  maxQuantity: 100000,
  maxCalories: 10000,
  maxPrepMinutes: 1440,
} as const;

/** Collections inside a home, with their row type and defaults. New modules add an entry. */
export interface CollectionTypes {
  members: Member;
  tasks: Task;
  transactions: Transaction;
  budgets: Budget;
  bills: Bill;
  settings: FinanceSettings;
  events: CalendarEvent;
  recipes: Recipe;
  meals: Meal;
  shopping: ShoppingItem;
}
export type CollectionName = keyof CollectionTypes;

export const COLLECTION_DEFAULTS: { [K in CollectionName]: Omit<CollectionTypes[K], SystemField> } = {
  members: MEMBER_DEFAULTS,
  tasks: TASK_DEFAULTS,
  transactions: TRANSACTION_DEFAULTS,
  budgets: BUDGET_DEFAULTS,
  bills: BILL_DEFAULTS,
  settings: FINANCE_SETTINGS_DEFAULTS,
  events: EVENT_DEFAULTS,
  recipes: RECIPE_DEFAULTS,
  meals: MEAL_DEFAULTS,
  shopping: SHOPPING_DEFAULTS,
};
