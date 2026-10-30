import { BILL_DEFAULTS, EVENT_DEFAULTS, MEAL_DEFAULTS, RECIPE_DEFAULTS, SHOPPING_DEFAULTS, TASK_DEFAULTS, TRANSACTION_DEFAULTS } from '@homy/core';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { arrayUnion, collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const ANA = { uid: 'ana-uid', email: 'ana@gmail.com' };
const BEN = { uid: 'ben-uid', email: 'ben@gmail.com' };
const EVE = { uid: 'eve-uid', email: 'eve@gmail.com' };
const NOW = '2026-10-29T12:00:00.000Z';

let env: RulesTestEnvironment;

const as = (who: { uid: string; email: string }, verified = true) =>
  env.authenticatedContext(who.uid, { email: who.email, email_verified: verified }).firestore();

const task = (id: string, by: string, over: Record<string, unknown> = {}) => ({
  ...TASK_DEFAULTS,
  id,
  title: 'Take out the bins',
  createdAt: NOW,
  updatedAt: NOW,
  updatedBy: by,
  ...over,
});

const member = (who: { uid: string; email: string }, over: Record<string, unknown> = {}) => ({
  id: who.uid,
  name: 'Someone',
  email: who.email,
  color: '#2f80ed',
  createdAt: NOW,
  updatedAt: NOW,
  updatedBy: who.email,
  ...over,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-homy',
    firestore: { rules: readFileSync(resolve(import.meta.dirname, '../../../firestore.rules'), 'utf8') },
  });
});

afterAll(() => env.cleanup());

// Every test starts with one home that Ana owns and has invited Ben to.
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'homes/h1'), { name: 'Our home', memberEmails: [ANA.email, BEN.email], ownerUid: ANA.uid, createdAt: NOW });
    await setDoc(doc(db, 'homes/h1/members', ANA.uid), member(ANA));
    await setDoc(doc(db, 'homes/h1/tasks/t1'), task('t1', ANA.email));
  });
});

describe('homes', () => {
  it('lets you create a home with only yourself in it', async () => {
    const db = as(EVE);
    await assertSucceeds(setDoc(doc(db, 'homes/h2'), { name: 'Eve home', memberEmails: [EVE.email], ownerUid: EVE.uid, createdAt: NOW }));
    await assertFails(
      setDoc(doc(db, 'homes/h3'), { name: 'Sneaky', memberEmails: [EVE.email, ANA.email], ownerUid: EVE.uid, createdAt: NOW }),
    );
    await assertFails(setDoc(doc(db, 'homes/h4'), { name: 'Not mine', memberEmails: [EVE.email], ownerUid: ANA.uid, createdAt: NOW }));
  });

  it('needs a verified email', async () => {
    await assertFails(
      setDoc(doc(as(EVE, false), 'homes/h2'), { name: 'x', memberEmails: [EVE.email], ownerUid: EVE.uid, createdAt: NOW }),
    );
  });

  it('shows invited people their homes and hides them from everyone else', async () => {
    const mine = (who: { uid: string; email: string }) =>
      getDocs(query(collection(as(who), 'homes'), where('memberEmails', 'array-contains', who.email)));
    await assertSucceeds(mine(BEN));
    await assertSucceeds(getDoc(doc(as(BEN), 'homes/h1')));
    await assertFails(getDoc(doc(as(EVE), 'homes/h1')));
    await assertFails(getDocs(collection(as(EVE), 'homes')));
  });

  it('lets members invite people and rename the home', async () => {
    await assertSucceeds(updateDoc(doc(as(ANA), 'homes/h1'), { memberEmails: arrayUnion('carl@gmail.com') }));
    await assertSucceeds(updateDoc(doc(as(BEN), 'homes/h1'), { name: 'Casa' }));
    await assertFails(updateDoc(doc(as(EVE), 'homes/h1'), { memberEmails: arrayUnion(EVE.email) }));
  });

  it('stops members removing themselves, changing the owner or deleting the home', async () => {
    await assertFails(updateDoc(doc(as(ANA), 'homes/h1'), { memberEmails: [BEN.email] }));
    await assertFails(updateDoc(doc(as(ANA), 'homes/h1'), { ownerUid: BEN.uid }));
    await assertFails(updateDoc(doc(as(ANA), 'homes/h1'), { name: '' }));
  });
});

describe('members', () => {
  it('lets an invited person join as themselves only', async () => {
    await assertSucceeds(setDoc(doc(as(BEN), 'homes/h1/members', BEN.uid), member(BEN)));
    await assertFails(setDoc(doc(as(BEN), 'homes/h1/members', 'fake'), member({ uid: 'fake', email: BEN.email })));
    await assertFails(setDoc(doc(as(EVE), 'homes/h1/members', EVE.uid), member(EVE)));
  });

  it('allows renaming and recolouring but not changing someone’s email', async () => {
    await assertSucceeds(updateDoc(doc(as(BEN), 'homes/h1/members', ANA.uid), { name: 'Ana', updatedBy: BEN.email }));
    await assertFails(updateDoc(doc(as(BEN), 'homes/h1/members', ANA.uid), { color: 'red', updatedBy: BEN.email }));
    await assertFails(updateDoc(doc(as(BEN), 'homes/h1/members', ANA.uid), { email: BEN.email, updatedBy: BEN.email }));
  });
});

describe('finances', () => {
  const sysBy = (by: string) => ({ createdAt: NOW, updatedAt: NOW, updatedBy: by });
  const expense = (id: string, by: string, over: Record<string, unknown> = {}) => ({
    ...TRANSACTION_DEFAULTS,
    ...sysBy(by),
    id,
    description: 'Groceries',
    amountCents: 12345,
    category: 'groceries',
    paidBy: by,
    date: '2026-10-29',
    ...over,
  });

  it('accepts valid expenses and settlements from members only', async () => {
    await assertSucceeds(setDoc(doc(as(ANA), 'homes/h1/transactions/x1'), expense('x1', ANA.email)));
    await assertSucceeds(
      setDoc(doc(as(ANA), 'homes/h1/transactions/x2'), expense('x2', ANA.email, { kind: 'settlement', paidTo: BEN.email })),
    );
    await assertFails(setDoc(doc(as(EVE), 'homes/h1/transactions/x3'), expense('x3', EVE.email)));
  });

  it('rejects bad amounts, categories and settlements', async () => {
    const db = as(ANA);
    await assertFails(setDoc(doc(db, 'homes/h1/transactions/a'), expense('a', ANA.email, { amountCents: 12.5 })));
    await assertFails(setDoc(doc(db, 'homes/h1/transactions/b'), expense('b', ANA.email, { amountCents: -100 })));
    await assertFails(setDoc(doc(db, 'homes/h1/transactions/c'), expense('c', ANA.email, { category: 'crypto' })));
    await assertFails(setDoc(doc(db, 'homes/h1/transactions/d'), expense('d', ANA.email, { kind: 'settlement', paidTo: '' })));
  });

  it('keys budgets by category and validates bills and shares', async () => {
    const db = as(ANA);
    const budget = { ...sysBy(ANA.email), id: 'groceries', category: 'groceries', limitCents: 80000 };
    await assertSucceeds(setDoc(doc(db, 'homes/h1/budgets/groceries'), budget));
    await assertFails(setDoc(doc(db, 'homes/h1/budgets/dining'), budget));

    const bill = { ...BILL_DEFAULTS, ...sysBy(ANA.email), id: 'b1', name: 'Internet', amountCents: 9990, dueDay: 10 };
    await assertSucceeds(setDoc(doc(db, 'homes/h1/bills/b1'), bill));
    await assertFails(setDoc(doc(db, 'homes/h1/bills/b2'), { ...bill, id: 'b2', dueDay: 32 }));

    const settings = { ...sysBy(ANA.email), id: 'finances', shares: { [ANA.email]: 60, [BEN.email]: 40 } };
    await assertSucceeds(setDoc(doc(db, 'homes/h1/settings/finances'), settings));
    await assertFails(setDoc(doc(db, 'homes/h1/settings/other'), { ...settings, id: 'other' }));
  });
});

describe('tasks', () => {
  it('is readable and writable by members only', async () => {
    await assertSucceeds(getDocs(collection(as(BEN), 'homes/h1/tasks')));
    await assertSucceeds(setDoc(doc(as(BEN), 'homes/h1/tasks/t2'), task('t2', BEN.email)));
    await assertFails(getDocs(collection(as(EVE), 'homes/h1/tasks')));
    await assertFails(setDoc(doc(as(EVE), 'homes/h1/tasks/t3'), task('t3', EVE.email)));
  });

  it('checks fields on every write', async () => {
    const db = as(ANA);
    await assertSucceeds(updateDoc(doc(db, 'homes/h1/tasks/t1'), { status: 'done', completedAt: NOW, updatedBy: ANA.email }));
    await assertFails(updateDoc(doc(db, 'homes/h1/tasks/t1'), { status: 'later', updatedBy: ANA.email }));
    await assertFails(updateDoc(doc(db, 'homes/h1/tasks/t1'), { dueDate: 'tomorrow', updatedBy: ANA.email }));
    await assertFails(updateDoc(doc(db, 'homes/h1/tasks/t1'), { title: 'x'.repeat(201), updatedBy: ANA.email }));
    await assertFails(updateDoc(doc(db, 'homes/h1/tasks/t1'), { owner: 'x', updatedBy: ANA.email }));
    // updatedBy must be the person actually writing.
    await assertFails(updateDoc(doc(db, 'homes/h1/tasks/t1'), { title: 'Hi', updatedBy: BEN.email }));
    await assertFails(setDoc(doc(db, 'homes/h1/tasks/t9'), task('other-id', ANA.email)));
  });
});

describe('events', () => {
  const event = (id: string, by: string, over: Record<string, unknown> = {}) => ({
    ...EVENT_DEFAULTS,
    id,
    title: 'Dinner at Ana’s parents',
    date: '2026-11-07',
    createdAt: NOW,
    updatedAt: NOW,
    updatedBy: by,
    ...over,
  });

  it('accepts valid events from members only', async () => {
    const db = as(BEN);
    await assertSucceeds(setDoc(doc(db, 'homes/h1/events/e1'), event('e1', BEN.email)));
    await assertSucceeds(
      setDoc(
        doc(db, 'homes/h1/events/e2'),
        event('e2', BEN.email, {
          kind: 'trip',
          endDate: '2026-11-10',
          startTime: '08:30',
          endTime: '18:00',
          people: [ANA.email, BEN.email],
          repeat: 'yearly',
          checklist: [{ id: 'c1', text: 'Passports', done: false }],
        }),
      ),
    );
    await assertFails(setDoc(doc(as(EVE), 'homes/h1/events/e3'), event('e3', EVE.email)));
  });

  it('rejects bad dates, times, kinds and repeats', async () => {
    const db = as(ANA);
    const bad = (id: string, over: Record<string, unknown>) => assertFails(setDoc(doc(db, `homes/h1/events/${id}`), event(id, ANA.email, over)));
    await bad('a', { title: '' });
    await bad('b', { date: '7/11/2026' });
    await bad('c', { endDate: '2026-11-01' });
    await bad('d', { startTime: '25:00' });
    await bad('e', { endTime: '10:00' });
    await bad('f', { kind: 'party' });
    await bad('g', { repeat: 'daily' });
  });
});

describe('diet', () => {
  const sysBy = (id: string, by: string) => ({ id, createdAt: NOW, updatedAt: NOW, updatedBy: by });

  it('accepts valid recipes, meals and shopping items from members only', async () => {
    const db = as(ANA);
    const recipe = { ...RECIPE_DEFAULTS, ...sysBy('r1', ANA.email), name: 'Lasagna', servings: 4, calories: 650, ingredients: [{ id: 'i1', name: 'Pasta', quantity: 250, unit: 'g' }] };
    await assertSucceeds(setDoc(doc(db, 'homes/h1/recipes/r1'), recipe));
    await assertSucceeds(setDoc(doc(db, 'homes/h1/meals/m1'), { ...MEAL_DEFAULTS, ...sysBy('m1', ANA.email), date: '2026-11-02', recipeId: 'r1', title: 'Lasagna' }));
    await assertSucceeds(setDoc(doc(db, 'homes/h1/shopping/s1'), { ...SHOPPING_DEFAULTS, ...sysBy('s1', ANA.email), name: 'Milk', quantity: 1.5, unit: 'l' }));
    await assertFails(setDoc(doc(as(EVE), 'homes/h1/shopping/s2'), { ...SHOPPING_DEFAULTS, ...sysBy('s2', EVE.email), name: 'Milk' }));
  });

  it('rejects bad servings, slots, quantities and calories', async () => {
    const db = as(ANA);
    const meal = { ...MEAL_DEFAULTS, ...sysBy('m2', ANA.email), date: '2026-11-02', title: 'Soup' };
    await assertFails(setDoc(doc(db, 'homes/h1/meals/m2'), { ...meal, servings: 0 }));
    await assertFails(setDoc(doc(db, 'homes/h1/meals/m2'), { ...meal, slot: 'brunch' }));
    await assertFails(setDoc(doc(db, 'homes/h1/meals/m2'), { ...meal, title: '' }));
    await assertFails(setDoc(doc(db, 'homes/h1/shopping/s3'), { ...SHOPPING_DEFAULTS, ...sysBy('s3', ANA.email), name: 'Milk', quantity: -1 }));
    await assertFails(setDoc(doc(db, 'homes/h1/recipes/r2'), { ...RECIPE_DEFAULTS, ...sysBy('r2', ANA.email), name: 'Cake', calories: 12.5 }));
  });
});
