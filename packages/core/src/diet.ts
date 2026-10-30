import { addDays } from './dates';
import { weekdayOf } from './calendar';
import { DIET_LIMITS, MEAL_SLOTS, MEAL_SLOT_IDS, type Ingredient, type Meal, type Recipe, type ShoppingItem } from './tables';

export const mealSlotInfo = (id: string) => MEAL_SLOTS.find((s) => s.id === id) ?? MEAL_SLOTS[2];

// ── Ingredients ─────────────────────────────────────────────────────────────

/** Units we recognise when parsing "200 g flour", mapped to how they're stored. */
const UNITS: Record<string, string> = {
  g: 'g', gr: 'g', gram: 'g', grams: 'g', grama: 'g', gramas: 'g',
  kg: 'kg', kilo: 'kg', kilos: 'kg',
  mg: 'mg',
  ml: 'ml',
  l: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l', litro: 'l', litros: 'l',
  tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', colher: 'tbsp', colheres: 'tbsp',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
  cup: 'cup', cups: 'cup', 'xícara': 'cup', 'xícaras': 'cup', xicara: 'cup', xicaras: 'cup',
  can: 'can', cans: 'can', lata: 'can', latas: 'can',
  pack: 'pack', packs: 'pack', pacote: 'pack', pacotes: 'pack',
  clove: 'clove', cloves: 'clove', dente: 'clove', dentes: 'clove',
  slice: 'slice', slices: 'slice', fatia: 'slice', fatias: 'slice',
  pinch: 'pinch', pitada: 'pinch',
  bunch: 'bunch', 'maço': 'bunch', maco: 'bunch',
  un: '', unit: '', units: '', unidade: '', unidades: '',
};

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

function parseNumber(text: string): number | null {
  if (FRACTIONS[text] !== undefined) return FRACTIONS[text]!;
  const frac = /^(\d+)\/(\d+)$/.exec(text);
  if (frac) return Number(frac[2]) > 0 ? Number(frac[1]) / Number(frac[2]) : null;
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * "200 g flour", "2 eggs", "1,5 kg batata", "½ cup milk", "salt" -> structured ingredient.
 * Returns null for blank lines. Also accepts the unit stuck to the number ("200g").
 */
export function parseIngredient(line: string): Omit<Ingredient, 'id'> | null {
  const text = line.trim().replace(/\s+/g, ' ');
  if (!text) return null;
  const m = /^(\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔])\s*([^\s\d]+)?\s*(.*)$/.exec(text);
  if (!m) return { name: text.slice(0, DIET_LIMITS.name), quantity: null, unit: '' };
  const quantity = parseNumber(m[1]!);
  let unitWord = (m[2] ?? '').toLowerCase().replace(/\.$/, '');
  let rest = m[3] ?? '';
  const unit = UNITS[unitWord];
  if (unit === undefined) {
    // Not a unit: it's the start of the name ("2 eggs").
    rest = `${m[2] ?? ''} ${rest}`.trim();
    unitWord = '';
  }
  // "200 g of flour", "2 xícaras de farinha"
  const name = rest.replace(/^(of|de|da|do)\s+/i, '').trim() || text;
  return {
    name: name.slice(0, DIET_LIMITS.name),
    quantity: quantity === null ? null : Math.min(quantity, DIET_LIMITS.maxQuantity),
    unit: unitWord ? unit! : '',
  };
}

/** 1.5 -> "1,5", 0.333 -> "0,33". */
export function formatQuantity(n: number): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

/** Back to one line: "200 g flour", "2 eggs", "salt". */
export function ingredientText(i: Pick<Ingredient, 'name' | 'quantity' | 'unit'>): string {
  return [i.quantity !== null ? formatQuantity(i.quantity) : '', i.unit, i.name].filter(Boolean).join(' ');
}

/** Parses a textarea with one ingredient per line. */
export function parseIngredientLines(text: string, makeId: () => string): Ingredient[] {
  return text
    .split('\n')
    .map(parseIngredient)
    .filter((i): i is Omit<Ingredient, 'id'> => i !== null)
    .slice(0, DIET_LIMITS.ingredients)
    .map((i) => ({ ...i, id: makeId() }));
}

// ── Weeks ───────────────────────────────────────────────────────────────────

/** The first day of the week containing `date` (weeks start on Sunday by default). */
export function weekStartOf(date: string, weekStart: 0 | 1 = 0): string {
  return addDays(date, -((weekdayOf(date) - weekStart + 7) % 7));
}

export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

/** Meals on one day, in slot order. */
export function mealsOn(meals: readonly Meal[], day: string): Meal[] {
  return meals
    .filter((m) => m.date === day)
    .sort((a, b) => MEAL_SLOT_IDS.indexOf(a.slot) - MEAL_SLOT_IDS.indexOf(b.slot) || a.createdAt.localeCompare(b.createdAt));
}

/** The meals of the week starting `from`, moved to the week starting `to` (same weekday and slot). */
export function copyWeek(meals: readonly Meal[], from: string, to: string) {
  const days = weekDays(from);
  const shift = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
  return meals
    .filter((m) => days.includes(m.date))
    .map(({ slot, recipeId, title, servings, people, notes, date }) => ({ date: addDays(date, shift), slot, recipeId, title, servings, people, notes }));
}

// ── Shopping ────────────────────────────────────────────────────────────────

export interface ShoppingNeed {
  key: string;
  name: string;
  quantity: number | null;
  unit: string;
  /** Recipes that need it, for context ("Lasagna, Salad"). */
  recipes: string[];
}

const itemKey = (name: string, unit: string) => `${name.trim().toLowerCase()}|${unit}`;

/**
 * Everything the meals between `from` and `to` need, with amounts scaled to the planned servings
 * and the same ingredient (same name and unit) added up.
 */
export function shoppingFromMeals(meals: readonly Meal[], recipes: readonly Recipe[], from: string, to: string): ShoppingNeed[] {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const needs = new Map<string, ShoppingNeed>();
  for (const meal of meals) {
    if (meal.date < from || meal.date > to) continue;
    const recipe = byId.get(meal.recipeId);
    if (!recipe) continue;
    const scale = meal.servings / Math.max(1, recipe.servings);
    for (const ing of recipe.ingredients) {
      const key = itemKey(ing.name, ing.unit);
      const need = needs.get(key) ?? { key, name: ing.name.trim(), quantity: null, unit: ing.unit, recipes: [] };
      if (ing.quantity !== null) need.quantity = round2((need.quantity ?? 0) + ing.quantity * scale);
      if (!need.recipes.includes(recipe.name)) need.recipes.push(recipe.name);
      needs.set(key, need);
    }
  }
  return [...needs.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * How to add needs to the list: items still to buy with the same name and unit get the amount
 * added; everything else becomes a new item.
 */
export function mergeIntoShopping(existing: readonly ShoppingItem[], needs: readonly Pick<ShoppingNeed, 'name' | 'quantity' | 'unit'>[]) {
  const open = new Map(existing.filter((i) => !i.done).map((i) => [itemKey(i.name, i.unit), i]));
  const updates: { id: string; quantity: number | null }[] = [];
  const creates: { name: string; quantity: number | null; unit: string }[] = [];
  for (const need of needs) {
    const item = open.get(itemKey(need.name, need.unit));
    if (!item) creates.push({ name: need.name, quantity: need.quantity, unit: need.unit });
    else if (need.quantity !== null) updates.push({ id: item.id, quantity: round2((item.quantity ?? 0) + need.quantity) });
  }
  return { updates, creates };
}

/** Items to buy first (A–Z), then the ones already in the basket. */
export function sortShopping(items: readonly ShoppingItem[]): ShoppingItem[] {
  return [...items].sort((a, b) => Number(a.done) - Number(b.done) || a.name.localeCompare(b.name));
}

// ── Calories ────────────────────────────────────────────────────────────────

/**
 * Calories one person eats on a day: one serving of each recipe meal they're part of.
 * Null when none of that day's meals has calories set.
 */
export function dayCalories(meals: readonly Meal[], recipes: readonly Recipe[], day: string, person: string): number | null {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  let total: number | null = null;
  for (const meal of meals) {
    if (meal.date !== day || (meal.people.length > 0 && !meal.people.includes(person))) continue;
    const kcal = byId.get(meal.recipeId)?.calories;
    if (kcal != null) total = (total ?? 0) + kcal;
  }
  return total;
}
