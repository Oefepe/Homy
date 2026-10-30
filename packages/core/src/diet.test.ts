import { describe, expect, it } from 'vitest';
import {
  copyWeek,
  dayCalories,
  ingredientText,
  MEAL_DEFAULTS,
  mergeIntoShopping,
  parseIngredient,
  RECIPE_DEFAULTS,
  SHOPPING_DEFAULTS,
  shoppingFromMeals,
  weekStartOf,
  type Meal,
  type Recipe,
  type ShoppingItem,
} from './index';

const sys = { createdAt: '', updatedAt: '', updatedBy: '' };
let n = 0;
const recipe = (over: Partial<Recipe>): Recipe => ({ ...RECIPE_DEFAULTS, ...sys, id: `r${++n}`, name: 'Pasta', ...over });
const meal = (over: Partial<Meal>): Meal => ({ ...MEAL_DEFAULTS, ...sys, id: `m${++n}`, date: '2026-11-02', ...over });
const ing = (name: string, quantity: number | null, unit = '') => ({ id: `i${++n}`, name, quantity, unit });

describe('parseIngredient', () => {
  it.each([
    ['200 g flour', { quantity: 200, unit: 'g', name: 'flour' }],
    ['200g flour', { quantity: 200, unit: 'g', name: 'flour' }],
    ['2 eggs', { quantity: 2, unit: '', name: 'eggs' }],
    ['1,5 kg batata', { quantity: 1.5, unit: 'kg', name: 'batata' }],
    ['2 xícaras de farinha', { quantity: 2, unit: 'cup', name: 'farinha' }],
    ['½ cup milk', { quantity: 0.5, unit: 'cup', name: 'milk' }],
    ['1/4 tsp salt', { quantity: 0.25, unit: 'tsp', name: 'salt' }],
    ['Salt and pepper', { quantity: null, unit: '', name: 'Salt and pepper' }],
  ])('%s', (line, expected) => {
    expect(parseIngredient(line)).toEqual(expected);
  });

  it('ignores blank lines and writes ingredients back as text', () => {
    expect(parseIngredient('   ')).toBeNull();
    expect(ingredientText({ quantity: 1.5, unit: 'kg', name: 'batata' })).toBe('1,5 kg batata');
    expect(ingredientText({ quantity: null, unit: '', name: 'salt' })).toBe('salt');
  });
});

describe('shopping', () => {
  const lasagna = recipe({ name: 'Lasagna', servings: 4, ingredients: [ing('Pasta sheets', 250, 'g'), ing('Tomato sauce', 1, 'can'), ing('salt', null)] });
  const salad = recipe({ name: 'Salad', servings: 2, ingredients: [ing('tomato sauce', 1, 'can'), ing('Lettuce', 1)] });

  it('scales by servings and adds up the same ingredient', () => {
    const needs = shoppingFromMeals(
      [meal({ recipeId: lasagna.id, servings: 2 }), meal({ recipeId: salad.id, servings: 2 }), meal({ title: 'Eating out' }), meal({ recipeId: salad.id, date: '2026-12-01' })],
      [lasagna, salad],
      '2026-11-01',
      '2026-11-07',
    );
    expect(needs.map((x) => [x.name, x.quantity, x.unit])).toEqual([
      ['Lettuce', 1, ''],
      ['Pasta sheets', 125, 'g'],
      ['salt', null, ''],
      ['Tomato sauce', 1.5, 'can'],
    ]);
    expect(needs[3]!.recipes).toEqual(['Lasagna', 'Salad']);
  });

  it('adds to items still on the list instead of duplicating them', () => {
    const item = (over: Partial<ShoppingItem>): ShoppingItem => ({ ...SHOPPING_DEFAULTS, ...sys, id: `s${++n}`, ...over });
    const existing = [item({ name: 'lettuce', quantity: 1 }), item({ name: 'Milk', quantity: 1, unit: 'l', done: true })];
    const { updates, creates } = mergeIntoShopping(existing, [
      { name: 'Lettuce', quantity: 2, unit: '' },
      { name: 'Milk', quantity: 1, unit: 'l' },
    ]);
    expect(updates).toEqual([{ id: existing[0]!.id, quantity: 3 }]);
    expect(creates).toEqual([{ name: 'Milk', quantity: 1, unit: 'l' }]);
  });
});

describe('weeks and calories', () => {
  it('finds the Sunday a week starts on and copies a week forward', () => {
    expect(weekStartOf('2026-10-29')).toBe('2026-10-25');
    const copied = copyWeek([meal({ date: '2026-10-27', title: 'Soup' }), meal({ date: '2026-11-02' })], '2026-10-25', '2026-11-01');
    expect(copied).toHaveLength(1);
    expect(copied[0]).toMatchObject({ date: '2026-11-03', title: 'Soup' });
  });

  it('adds one serving per meal a person is part of', () => {
    const oats = recipe({ calories: 350 });
    const stew = recipe({ calories: 600 });
    const meals = [meal({ recipeId: oats.id, people: ['a'] }), meal({ recipeId: stew.id }), meal({ title: 'Snack' })];
    expect(dayCalories(meals, [oats, stew], '2026-11-02', 'a')).toBe(950);
    expect(dayCalories(meals, [oats, stew], '2026-11-02', 'b')).toBe(600);
    expect(dayCalories(meals, [oats, stew], '2026-11-03', 'a')).toBeNull();
  });
});
