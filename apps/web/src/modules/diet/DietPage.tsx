import {
  addDays,
  copyWeek,
  dayCalories,
  displayName,
  findMember,
  ingredientText,
  MEAL_DEFAULTS,
  MEAL_SLOTS,
  mealsOn,
  mergeIntoShopping,
  parseIngredient,
  RECIPE_DEFAULTS,
  shoppingFromMeals,
  sortShopping,
  toISODate,
  weekDays,
  weekStartOf,
  type Meal,
  type MealSlot,
  type Member,
  type Recipe,
  type ShoppingItem,
  type ShoppingNeed,
} from '@homy/core';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { describeError } from '../../lib/errors';
import { useStoredState } from '../../lib/storage';
import { Avatar } from '../../ui/Avatar';
import { Spinner } from '../../ui/Screen';
import { useToast } from '../../ui/Toast';
import { useMembers } from '../../workspace/collections';
import { useWorkspace } from '../../workspace/WorkspaceContext';
import { useMealMutations, useMeals, useRecipeMutations, useRecipes, useShopping, useShoppingMutations } from './api';
import { ImportDrawer, MealDrawer, RecipeDrawer, type MealDraft, type RecipeDraft } from './drawers';

type Tab = 'plan' | 'recipes' | 'shopping';
const TABS: { id: Tab; label: string }[] = [
  { id: 'plan', label: 'Week plan' },
  { id: 'recipes', label: 'Recipes' },
  { id: 'shopping', label: 'Shopping list' },
];

const dayHead = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const weekLabel = (start: string) => `${shortDate(start)} – ${shortDate(addDays(start, 6))}`;

export function DietPage() {
  const ws = useWorkspace();
  const members = useMembers();
  const toast = useToast();
  const recipesQuery = useRecipes();
  const mealsQuery = useMeals();
  const shoppingQuery = useShopping();
  const recipeMut = useRecipeMutations();
  const mealMut = useMealMutations();
  const shopMut = useShoppingMutations();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useStoredState<Tab>('homy.diet.tab', 'plan');
  const today = toISODate(new Date());
  const [week, setWeek] = useState(weekStartOf(today));

  const recipes = useMemo(() => recipesQuery.data ?? [], [recipesQuery.data]);
  const meals = useMemo(() => mealsQuery.data ?? [], [mealsQuery.data]);
  const shopping = useMemo(() => shoppingQuery.data ?? [], [shoppingQuery.data]);

  // Drawers live in the URL so the back button closes them (and the calendar can link to a meal).
  const close = useCallback(() => setParams({}, { replace: true }), [setParams]);
  const mealParam = params.get('meal');
  const recipeParam = params.get('recipe');
  const openMeal = meals.find((m) => m.id === mealParam);
  const openRecipe = recipes.find((r) => r.id === recipeParam);
  const importing = params.get('import') === '1';

  const planMeal = (date: string, slot: MealSlot, recipeId = '') => setParams({ meal: 'new', date, slot, ...(recipeId ? { recipe_for: recipeId } : {}) });
  const newMealDraft = (): MealDraft => {
    const r = recipes.find((x) => x.id === params.get('recipe_for'));
    return {
      ...MEAL_DEFAULTS,
      date: params.get('date') || today,
      slot: (params.get('slot') as MealSlot) || 'dinner',
      servings: r?.servings ?? Math.max(1, members.length),
      ...(r ? { recipeId: r.id, title: r.name } : {}),
    };
  };

  const days = weekDays(week);
  const weekMeals = meals.filter((m) => m.date >= week && m.date <= days[6]!);
  const lastWeekMeals = copyWeek(meals, addDays(week, -7), week);
  const copyLastWeek = () => {
    for (const m of lastWeekMeals) mealMut.create(m);
    toast.info(`Copied ${lastWeekMeals.length} meals from last week.`);
  };

  const addToShopping = (chosen: ShoppingNeed[]) => {
    const { updates, creates } = mergeIntoShopping(shopping, chosen);
    for (const u of updates) shopMut.update(u.id, { quantity: u.quantity });
    for (const c of creates) shopMut.create({ ...c, done: false });
    toast.info(`Added ${chosen.length} ${chosen.length === 1 ? 'item' : 'items'} to the shopping list.`);
    close();
    setTab('shopping');
  };

  const loading = recipesQuery.isPending || mealsQuery.isPending || shoppingQuery.isPending;
  const error = recipesQuery.error ?? mealsQuery.error ?? shoppingQuery.error;
  const openCount = shopping.filter((i) => !i.done).length;

  return (
    <div className="page page-wide">
      <header className="page-head">
        <div className="page-title-row">
          <h1>
            <span aria-hidden>🥗</span> Diet
          </h1>
          {(mealsQuery.isFetching || recipesQuery.isFetching || shoppingQuery.isFetching) && <span className="sync-dot" title="Saving…" />}
        </div>
        <div className="toolbar">
          <div className="tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
                {t.label}
                {t.id === 'shopping' && openCount > 0 && <span className="tab-count">{openCount}</span>}
              </button>
            ))}
          </div>
          {tab === 'plan' && (
            <div className="month-switch" aria-label="Week">
              <button className="icon-btn" aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}>
                ‹
              </button>
              <span className="month-name">{weekLabel(week)}</span>
              <button className="icon-btn" aria-label="Next week" onClick={() => setWeek(addDays(week, 7))}>
                ›
              </button>
              <button className="btn btn-ghost btn-sm" disabled={week === weekStartOf(today)} onClick={() => setWeek(weekStartOf(today))}>
                This week
              </button>
            </div>
          )}
          <span className="spacer" />
          {tab === 'plan' && (
            <>
              {weekMeals.length === 0 && lastWeekMeals.length > 0 && (
                <button className="btn btn-sm" onClick={copyLastWeek}>
                  Copy last week
                </button>
              )}
              <button className="btn btn-sm" onClick={() => setParams({ import: '1' })}>
                🛒 Add to shopping list
              </button>
            </>
          )}
          {tab === 'recipes' && (
            <button className="btn btn-primary btn-sm" onClick={() => setParams({ recipe: 'new' })}>
              + Recipe
            </button>
          )}
          {tab === 'shopping' && (
            <button className="btn btn-sm" onClick={() => setParams({ import: '1' })}>
              Add from this week’s meals
            </button>
          )}
        </div>
      </header>

      {loading ? (
        <Spinner label="Loading…" />
      ) : error ? (
        <p className="error-text">{describeError(error, ws.me.email, 'module')}</p>
      ) : tab === 'plan' ? (
        <WeekPlan
          days={days}
          today={today}
          meals={weekMeals}
          recipes={recipes}
          members={members}
          me={ws.me.email}
          onOpen={(m) => setParams({ meal: m.id })}
          onAdd={planMeal}
        />
      ) : tab === 'recipes' ? (
        <RecipeList recipes={recipes} meals={meals} onOpen={(r) => setParams({ recipe: r.id })} onNew={() => setParams({ recipe: 'new' })} />
      ) : (
        <ShoppingList items={shopping} />
      )}

      {(mealParam === 'new' || openMeal) && (
        <MealDrawer
          key={openMeal?.id ?? 'new'}
          meal={openMeal}
          initial={openMeal ?? newMealDraft()}
          recipes={recipes}
          members={members}
          onClose={close}
          onSave={(draft) => {
            if (openMeal) mealMut.update(openMeal.id, draft);
            else mealMut.create(draft);
            setWeek(weekStartOf(draft.date));
            close();
          }}
          onDelete={
            openMeal
              ? () => {
                  mealMut.remove(openMeal.id);
                  close();
                }
              : undefined
          }
          onOpenRecipe={(id) => setParams({ recipe: id })}
        />
      )}

      {(recipeParam === 'new' || openRecipe) && (
        <RecipeDrawer
          key={openRecipe?.id ?? 'new'}
          recipe={openRecipe}
          initial={openRecipe ?? (RECIPE_DEFAULTS as RecipeDraft)}
          onClose={close}
          onSave={(draft) => {
            if (openRecipe) recipeMut.update(openRecipe.id, draft);
            else recipeMut.create(draft);
            close();
          }}
          onDelete={
            openRecipe
              ? () => {
                  recipeMut.remove(openRecipe.id);
                  close();
                }
              : undefined
          }
          onPlan={openRecipe ? () => planMeal(today, 'dinner', openRecipe.id) : undefined}
        />
      )}

      {importing && (
        <ImportDrawer needs={shoppingFromMeals(meals, recipes, week, days[6]!)} weekLabel={weekLabel(week)} onClose={close} onAdd={addToShopping} />
      )}
    </div>
  );
}

// ── Week plan ───────────────────────────────────────────────────────────────

function WeekPlan({
  days,
  today,
  meals,
  recipes,
  members,
  me,
  onOpen,
  onAdd,
}: {
  days: string[];
  today: string;
  meals: Meal[];
  recipes: Recipe[];
  members: Member[];
  me: string;
  onOpen: (m: Meal) => void;
  onAdd: (date: string, slot: MealSlot) => void;
}) {
  const tracksCalories = recipes.some((r) => r.calories !== null);
  const [person, setPerson] = useState(me);

  return (
    <>
      {tracksCalories && (
        <p className="muted small plan-calories">
          Daily calories for{' '}
          <select className="select select-inline" value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Calories for">
            {members.map((m) => (
              <option key={m.id} value={m.email}>
                {m.email === me ? 'me' : displayName(m)}
              </option>
            ))}
          </select>{' '}
          (one serving of each recipe meal they’re in; only recipes with calories count)
        </p>
      )}
      <div className="week-plan">
        {days.map((day) => {
          const dayMeals = mealsOn(meals, day);
          const kcal = tracksCalories ? dayCalories(dayMeals, recipes, day, person) : null;
          return (
            <section key={day} className={`plan-day${day === today ? ' today' : ''}${day < today ? ' past' : ''}`} aria-label={dayHead(day)}>
              <header className="plan-day-head">
                <span>{day === today ? `Today · ${dayHead(day)}` : dayHead(day)}</span>
                {kcal !== null && <span className="muted small">≈ {kcal.toLocaleString('pt-BR')} kcal</span>}
              </header>
              {MEAL_SLOTS.map((slot) => {
                const inSlot = dayMeals.filter((m) => m.slot === slot.id);
                return (
                  <div key={slot.id} className="plan-slot">
                    <span className="plan-slot-label" title={slot.label}>
                      <span aria-hidden>{slot.icon}</span> <span className="plan-slot-name">{slot.label}</span>
                    </span>
                    {inSlot.map((m) => (
                      <button key={m.id} className={`meal-card${m.recipeId ? '' : ' note'}`} onClick={() => onOpen(m)}>
                        <span className="meal-title">{m.title}</span>
                        {m.people.length > 0 && (
                          <span className="meal-people">
                            {m.people.map((e) => (
                              <Avatar key={e} member={findMember(members, e)} size={16} />
                            ))}
                          </span>
                        )}
                      </button>
                    ))}
                    <button className="plan-add" aria-label={`Add ${slot.label.toLowerCase()} on ${dayHead(day)}`} onClick={() => onAdd(day, slot.id)}>
                      +
                    </button>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </>
  );
}

// ── Recipes ─────────────────────────────────────────────────────────────────

function RecipeList({ recipes, meals, onOpen, onNew }: { recipes: Recipe[]; meals: Meal[]; onOpen: (r: Recipe) => void; onNew: () => void }) {
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const tags = [...new Set(recipes.flatMap((r) => r.tags))].sort();
  const q = search.trim().toLowerCase();
  const timesPlanned = (id: string) => meals.filter((m) => m.recipeId === id).length;
  const shown = recipes
    .filter((r) => (!tag || r.tags.includes(tag)) && (!q || r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q))))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (recipes.length === 0) {
    return (
      <section className="panel">
        <p className="empty">
          No recipes yet.{' '}
          <button className="link-btn" onClick={onNew}>
            Add your first one
          </button>{' '}
          — with ingredients, planning it adds them to the shopping list for you.
        </p>
      </section>
    );
  }

  return (
    <>
      <div className="recipe-filters">
        <input className="input input-search" placeholder="Search recipes or ingredients…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search recipes" />
        {tags.length > 0 && (
          <div className="source-toggles" role="group" aria-label="Tag">
            {tags.map((t) => (
              <button key={t} className={`chip-toggle${tag === t ? ' on' : ''}`} aria-pressed={tag === t} onClick={() => setTag(tag === t ? '' : t)}>
                {t}
              </button>
            ))}
          </div>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="empty">No recipes match.</p>
      ) : (
        <ul className="recipe-grid">
          {shown.map((r) => {
            const n = timesPlanned(r.id);
            return (
              <li key={r.id}>
                <button className="recipe-card" onClick={() => onOpen(r)}>
                  <strong>{r.name}</strong>
                  <span className="muted small">
                    {[`${r.servings} ${r.servings === 1 ? 'serving' : 'servings'}`, r.prepMinutes ? `${r.prepMinutes} min` : '', r.calories !== null ? `${r.calories} kcal` : '', `${r.ingredients.length} ingredients`]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {r.tags.length > 0 && (
                    <span className="recipe-tags">
                      {r.tags.map((t) => (
                        <span key={t} className="chip tag">
                          {t}
                        </span>
                      ))}
                    </span>
                  )}
                  {n > 0 && <span className="muted small">Planned {n}×</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

// ── Shopping list ───────────────────────────────────────────────────────────

function ShoppingList({ items }: { items: ShoppingItem[] }) {
  const mut = useShoppingMutations();
  const [text, setText] = useState('');
  const sorted = sortShopping(items);
  const toBuy = sorted.filter((i) => !i.done);
  const inBasket = sorted.filter((i) => i.done);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseIngredient(text);
    if (!parsed) return;
    mut.create({ ...parsed, done: false });
    setText('');
  };

  const row = (i: ShoppingItem) => (
    <li key={i.id} className={`shop-item${i.done ? ' done' : ''}`}>
      <label>
        <input type="checkbox" checked={i.done} onChange={(e) => mut.update(i.id, { done: e.target.checked })} />
        <span>{ingredientText(i)}</span>
      </label>
      <button className="icon-btn" aria-label={`Remove ${i.name}`} onClick={() => mut.remove(i.id)}>
        ✕
      </button>
    </li>
  );

  return (
    <section className="panel page-narrow shop-panel">
      <form className="inline-form" onSubmit={add}>
        <input className="input" placeholder="Add an item, e.g. “2 l milk”" value={text} onChange={(e) => setText(e.target.value)} aria-label="New shopping item" />
        <button className="btn btn-primary" type="submit" disabled={!text.trim()}>
          Add
        </button>
      </form>
      {items.length === 0 ? (
        <p className="empty">The list is empty. Add items here, or pull in the ingredients for this week’s meals.</p>
      ) : (
        <>
          {toBuy.length === 0 ? <p className="all-square"><span aria-hidden>✓</span> Everything’s in the basket.</p> : <ul className="shop-list">{toBuy.map(row)}</ul>}
          {inBasket.length > 0 && (
            <>
              <div className="shop-basket-head">
                <span className="muted small">In the basket ({inBasket.length})</span>
                <button className="btn btn-ghost btn-sm" onClick={() => inBasket.forEach((i) => mut.remove(i.id))}>
                  Clear
                </button>
              </div>
              <ul className="shop-list">{inBasket.map(row)}</ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
