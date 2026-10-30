import {
  DIET_LIMITS,
  formatQuantity,
  ingredientText,
  MEAL_SLOTS,
  parseIngredient,
  parseIngredientLines,
  type Meal,
  type MealSlot,
  type Member,
  type Recipe,
  type ShoppingNeed,
  type SystemField,
} from '@homy/core';
import { useState, type FormEvent, type ReactNode } from 'react';
import { DeleteButton, Drawer } from '../../ui/Drawer';
import { PeoplePicker } from '../../ui/PeoplePicker';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const clampInt = (v: string, min: number, max: number) => Math.max(min, Math.min(max, Math.round(Number(v) || min)));
const intOrNull = (v: string, max: number) => (v.trim() === '' ? null : Math.max(0, Math.min(max, Math.round(Number(v) || 0))));

function DrawerTop({ label, onClose }: { label: string; onClose: () => void }) {
  return (
    <div className="drawer-top">
      <span className="muted small">{label}</span>
      <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
        ✕
      </button>
    </div>
  );
}

function Foot({ isNew, createLabel, valid, onClose, onDelete, extra }: { isNew: boolean; createLabel: string; valid: boolean; onClose: () => void; onDelete?: () => void; extra?: ReactNode }) {
  return (
    <footer className="drawer-foot">
      <button type="submit" className="btn btn-primary" disabled={!valid}>
        {isNew ? createLabel : 'Save'}
      </button>
      <button type="button" className="btn btn-ghost" onClick={onClose}>
        Cancel
      </button>
      {extra}
      <span className="spacer" />
      {onDelete && <DeleteButton onDelete={onDelete} />}
    </footer>
  );
}

// ── Meal ────────────────────────────────────────────────────────────────────

export type MealDraft = Omit<Meal, SystemField>;

export function MealDrawer({
  meal,
  initial,
  recipes,
  members,
  onClose,
  onSave,
  onDelete,
  onOpenRecipe,
}: {
  meal?: Meal;
  initial: MealDraft;
  recipes: Recipe[];
  members: Member[];
  onClose: () => void;
  onSave: (draft: MealDraft) => void;
  onDelete?: () => void;
  onOpenRecipe: (id: string) => void;
}) {
  const [draft, setDraft] = useState<MealDraft>(initial);
  const set = (patch: Partial<MealDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const recipe = recipes.find((r) => r.id === draft.recipeId);
  const valid = draft.title.trim() !== '' && ISO_DATE.test(draft.date);
  const sorted = [...recipes].sort((a, b) => a.name.localeCompare(b.name));

  const chooseRecipe = (id: string) => {
    const r = recipes.find((x) => x.id === id);
    // Picking a recipe fills in its name and servings; switching back to a note keeps the text.
    set(r ? { recipeId: id, title: r.name, servings: r.servings } : { recipeId: '' });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onSave({ ...draft, title: draft.title.trim().slice(0, DIET_LIMITS.name) });
  };

  return (
    <Drawer label={meal ? 'Edit meal' : 'Plan a meal'} onClose={onClose}>
      <form onSubmit={submit} className="drawer-form">
        <DrawerTop label={meal ? 'Planned meal' : 'Plan a meal'} onClose={onClose} />

        <dl className="props">
          <dt>Recipe</dt>
          <dd>
            <select className="select" value={draft.recipeId} onChange={(e) => chooseRecipe(e.target.value)} aria-label="Recipe">
              <option value="">No recipe (just a note)</option>
              {sorted.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
              {draft.recipeId && !recipe && <option value={draft.recipeId}>(deleted recipe)</option>}
            </select>
          </dd>
        </dl>

        <input
          className="title-input"
          placeholder={draft.recipeId ? 'Meal name' : 'Leftovers, eating out, sandwiches…'}
          autoFocus={!meal}
          value={draft.title}
          maxLength={DIET_LIMITS.name}
          onChange={(e) => set({ title: e.target.value })}
          aria-label="Meal"
        />

        <dl className="props">
          <dt>Day</dt>
          <dd>
            <input type="date" className="input" value={draft.date} required onChange={(e) => e.target.value && set({ date: e.target.value })} aria-label="Day" />
          </dd>
          <dt>Meal</dt>
          <dd>
            <select className="select" value={draft.slot} onChange={(e) => set({ slot: e.target.value as MealSlot })} aria-label="Which meal">
              {MEAL_SLOTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.icon} {s.label}
                </option>
              ))}
            </select>
          </dd>
          <dt>Servings</dt>
          <dd>
            <input
              type="number"
              className="input input-num"
              min={1}
              max={DIET_LIMITS.maxServings}
              value={draft.servings}
              onChange={(e) => set({ servings: clampInt(e.target.value, 1, DIET_LIMITS.maxServings) })}
              aria-label="Servings"
            />
          </dd>
          <dt>Who</dt>
          <dd>
            <PeoplePicker members={members} value={draft.people} onChange={(people) => set({ people })} label="Who’s eating" />
          </dd>
        </dl>

        {recipe && (
          <section className="recipe-preview">
            <h3>
              Ingredients for {draft.servings} {draft.servings === 1 ? 'serving' : 'servings'}
              <button type="button" className="link-btn small" onClick={() => onOpenRecipe(recipe.id)}>
                Open recipe
              </button>
            </h3>
            {recipe.ingredients.length === 0 ? (
              <p className="muted small">This recipe has no ingredients yet.</p>
            ) : (
              <ul className="ingredient-list">
                {recipe.ingredients.map((i) => (
                  <li key={i.id}>
                    {ingredientText({ ...i, quantity: i.quantity === null ? null : (i.quantity * draft.servings) / Math.max(1, recipe.servings) })}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <textarea
          className="notes notes-short"
          placeholder="Notes…"
          rows={3}
          value={draft.notes}
          maxLength={DIET_LIMITS.notes}
          onChange={(e) => set({ notes: e.target.value })}
          aria-label="Notes"
        />

        <Foot isNew={!meal} createLabel="Add to plan" valid={valid} onClose={onClose} onDelete={onDelete} />
      </form>
    </Drawer>
  );
}

// ── Recipe ──────────────────────────────────────────────────────────────────

export type RecipeDraft = Omit<Recipe, SystemField>;

export function RecipeDrawer({
  recipe,
  initial,
  onClose,
  onSave,
  onDelete,
  onPlan,
}: {
  recipe?: Recipe;
  initial: RecipeDraft;
  onClose: () => void;
  onSave: (draft: RecipeDraft) => void;
  onDelete?: () => void;
  onPlan?: () => void;
}) {
  const [draft, setDraft] = useState<RecipeDraft>(initial);
  const [ingredientsText, setIngredientsText] = useState(initial.ingredients.map(ingredientText).join('\n'));
  const [tagsText, setTagsText] = useState(initial.tags.join(', '));
  const set = (patch: Partial<RecipeDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const valid = draft.name.trim() !== '';
  const lines = ingredientsText.split('\n').map(parseIngredient).filter((x) => x !== null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    // Keep ingredient ids stable when the line didn't change, so nothing else needs to.
    const old = new Map(initial.ingredients.map((i) => [ingredientText(i), i.id]));
    const ingredients = parseIngredientLines(ingredientsText, () => crypto.randomUUID().slice(0, 8)).map((i) => ({ ...i, id: old.get(ingredientText(i)) ?? i.id }));
    const tags = [...new Set(tagsText.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, DIET_LIMITS.tags);
    onSave({ ...draft, name: draft.name.trim().slice(0, DIET_LIMITS.name), ingredients, tags, url: draft.url.trim() });
  };

  return (
    <Drawer label={recipe ? 'Edit recipe' : 'New recipe'} onClose={onClose}>
      <form onSubmit={submit} className="drawer-form">
        <DrawerTop label={recipe ? 'Recipe' : 'New recipe'} onClose={onClose} />
        <input
          className="title-input"
          placeholder="Recipe name"
          autoFocus={!recipe}
          value={draft.name}
          maxLength={DIET_LIMITS.name}
          onChange={(e) => set({ name: e.target.value })}
          aria-label="Recipe name"
        />
        <dl className="props">
          <dt>Makes</dt>
          <dd className="inline-props">
            <input
              type="number"
              className="input input-num"
              min={1}
              max={DIET_LIMITS.maxServings}
              value={draft.servings}
              onChange={(e) => set({ servings: clampInt(e.target.value, 1, DIET_LIMITS.maxServings) })}
              aria-label="Servings"
            />
            <span className="muted">servings</span>
          </dd>
          <dt>Prep time</dt>
          <dd className="inline-props">
            <input
              type="number"
              className="input input-num"
              min={0}
              placeholder="–"
              value={draft.prepMinutes ?? ''}
              onChange={(e) => set({ prepMinutes: intOrNull(e.target.value, DIET_LIMITS.maxPrepMinutes) })}
              aria-label="Prep time in minutes"
            />
            <span className="muted">min</span>
          </dd>
          <dt>Calories</dt>
          <dd className="inline-props">
            <input
              type="number"
              className="input input-num"
              min={0}
              placeholder="–"
              value={draft.calories ?? ''}
              onChange={(e) => set({ calories: intOrNull(e.target.value, DIET_LIMITS.maxCalories) })}
              aria-label="Calories per serving"
            />
            <span className="muted">kcal per serving (optional)</span>
          </dd>
          <dt>Tags</dt>
          <dd>
            <input className="input" placeholder="quick, vegetarian…" value={tagsText} onChange={(e) => setTagsText(e.target.value)} aria-label="Tags, separated by commas" />
          </dd>
          <dt>Link</dt>
          <dd>
            <input className="input" type="url" placeholder="https://…" value={draft.url} maxLength={DIET_LIMITS.url} onChange={(e) => set({ url: e.target.value })} aria-label="Link" />
          </dd>
        </dl>

        <section>
          <h3 className="section-title">
            Ingredients <span className="muted small">one per line, e.g. “200 g flour”, “2 eggs”, “salt”</span>
          </h3>
          <textarea
            className="notes"
            rows={7}
            placeholder={'500 g ground beef\n1 can tomato sauce\n250 g pasta sheets\nsalt'}
            value={ingredientsText}
            onChange={(e) => setIngredientsText(e.target.value)}
            aria-label="Ingredients, one per line"
          />
          {lines.length > 0 && (
            <p className="muted small">
              {lines.length} {lines.length === 1 ? 'ingredient' : 'ingredients'}
              {lines.length > DIET_LIMITS.ingredients && ` (only the first ${DIET_LIMITS.ingredients} are kept)`} · amounts read as{' '}
              {lines
                .slice(0, 3)
                .map((l) => (l.quantity !== null ? `${formatQuantity(l.quantity)}${l.unit ? ` ${l.unit}` : ''} ${l.name}` : `${l.name} (to taste)`))
                .join(', ')}
              {lines.length > 3 && '…'}
            </p>
          )}
        </section>

        <section>
          <h3 className="section-title">Steps</h3>
          <textarea
            className="notes"
            rows={6}
            placeholder="How to make it…"
            value={draft.steps}
            maxLength={DIET_LIMITS.steps}
            onChange={(e) => set({ steps: e.target.value })}
            aria-label="Steps"
          />
        </section>

        <Foot
          isNew={!recipe}
          createLabel="Add recipe"
          valid={valid}
          onClose={onClose}
          onDelete={onDelete}
          extra={
            onPlan && (
              <button type="button" className="btn btn-sm" onClick={onPlan}>
                Plan this
              </button>
            )
          }
        />
      </form>
    </Drawer>
  );
}

// ── Add the week's ingredients to the shopping list ─────────────────────────

export function ImportDrawer({
  needs,
  weekLabel,
  onClose,
  onAdd,
}: {
  needs: ShoppingNeed[];
  weekLabel: string;
  onClose: () => void;
  onAdd: (chosen: ShoppingNeed[]) => void;
}) {
  // "To taste" things (salt, oil) are usually in the pantry, so they start unticked.
  const [chosen, setChosen] = useState(() => new Set(needs.filter((n) => n.quantity !== null).map((n) => n.key)));
  const toggle = (key: string) =>
    setChosen((s) => {
      const next = new Set(s);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <Drawer label="Add to shopping list" onClose={onClose}>
      <form
        className="drawer-form"
        onSubmit={(e) => {
          e.preventDefault();
          onAdd(needs.filter((n) => chosen.has(n.key)));
        }}
      >
        <DrawerTop label={`Ingredients for ${weekLabel}`} onClose={onClose} />
        <h2 className="drawer-heading">Add to shopping list</h2>
        {needs.length === 0 ? (
          <p className="muted">No recipes with ingredients are planned for {weekLabel}. Meals that are just a note don’t add anything.</p>
        ) : (
          <>
            <p className="muted small">Untick what you already have. Things already on the list get the amounts added.</p>
            <ul className="import-list">
              {needs.map((n) => (
                <li key={n.key}>
                  <label>
                    <input type="checkbox" checked={chosen.has(n.key)} onChange={() => toggle(n.key)} />
                    <span>
                      {n.quantity === null ? `${n.name} (to taste)` : ingredientText(n)}
                      <span className="muted small"> · {n.recipes.join(', ')}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        <footer className="drawer-foot">
          <button type="submit" className="btn btn-primary" disabled={chosen.size === 0}>
            Add {chosen.size} {chosen.size === 1 ? 'item' : 'items'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <span className="spacer" />
        </footer>
      </form>
    </Drawer>
  );
}
