# Homy: architecture and plan

A Notion-style home organizer for two people: **tasks, finances, calendar (with events) and diet**.
It's a web app on Firebase: Google sign-in, a Firestore database that syncs live between the two of you,
and Firebase Hosting so it opens on laptops and phones. Everything runs on the free Spark plan.

(Until 2026-10-29 Homy ran in Docker on each laptop with a Google Sheet as the database. Why it moved
and the free-tier estimate are in [FIREBASE_MIGRATION.md](FIREBASE_MIGRATION.md).)

## Architecture

```
 Browser or phone: React app served by Firebase Hosting (https://homy-513116.web.app)
   │
   │  Firebase Auth: Google popup, session refreshes itself
   │  Firestore SDK: offline cache, live listeners, optimistic writes
   ▼
 Cloud Firestore (nam5), guarded by firestore.rules
   homes/{homeId}                 name, memberEmails[], ownerUid, createdAt
   homes/{homeId}/members/{uid}   name, email, color
   homes/{homeId}/tasks/{id}      title, status, priority, assignee, dueDate, tags, notes, completedAt
   homes/{homeId}/transactions, budgets, bills, settings   (finances)
   homes/{homeId}/events/{id}     title, kind, date, endDate, startTime, endTime, location, people[], repeat, checklist[], notes
   homes/{homeId}/recipes/{id}    name, servings, ingredients[{name, quantity, unit}], steps, tags, prepMinutes, calories, url
   homes/{homeId}/meals/{id}      date, slot, recipeId, title, servings, people[], notes
   homes/{homeId}/shopping/{id}   name, quantity, unit, done
   (every document also has id, createdAt, updatedAt, updatedBy)
```

- **No servers of our own.** The browser talks to Firestore directly. `firestore.rules` is the backend:
  only emails in a home's `memberEmails` can read or write it, and every field is checked on write
  (types, allowed values, lengths, `updatedBy` must be the writer).
- **Sharing:** one person creates a home and invites the other's Google email in Settings. The invite
  shows up on the partner's setup screen live, and opening it adds them to `members`.
- **Sync:** screens subscribe to their collection (`onSnapshot`), so changes from the other person appear
  within a second. Writes update the screen immediately. If the rules reject a write, Firestore undoes
  it locally and Homy shows a message. Conflicts are last-write-wins per field.
- **Offline:** Firestore's persistent cache keeps the app readable offline and queues writes until you're back.
- **Demo mode:** an in-memory version of the same data layer (`memoryStore`) with sample data. Needs no Firebase.

### Repo layout (pnpm monorepo)

| Path | What it is |
| --- | --- |
| `packages/core` | Data types (`tables.ts`), defaults, limits, and pure logic (task rules, dates, members) with tests. |
| `apps/web` | React + Vite UI. `firebase.ts` (setup), `auth/`, `data/` (Firestore + memory stores, homes), `workspace/` (current home + collection hooks), `modules/<name>/` (screens). |
| `firestore.rules` | Security rules: who can access what, plus field checks. |
| `packages/rules-tests` | Rules tests against the Firestore emulator (`pnpm test:rules`, needs Java 21+). |
| `firebase.json`, `.firebaserc` | Hosting, rules and emulator config; project `homy-513116`. |

### Adding a module (e.g. finances)

1. `packages/core/src/tables.ts`: add the type (e.g. `Transaction`), its defaults, and an entry in
   `CollectionTypes` and `COLLECTION_DEFAULTS`. Put pure logic and tests next to it.
2. `firestore.rules`: add `match /transactions/{id}` under `homes/{homeId}` with a `validTransaction()` check.
   Add cases to `packages/rules-tests`.
3. `apps/web/src/modules/finances/`: `api.ts` (`useCollection('transactions')`) and pages.
4. `apps/web/src/modules/registry.ts`: set `ready: true`, and add the route in `App.tsx`.
5. `pnpm release`.

## Milestones

| # | Milestone | Status |
| --- | --- | --- |
| M1 | Monorepo, data layer, Google sign-in, Tasks module (board, table, editing panel, filters), demo mode | ✅ Done (Docker + Sheets) |
| M1.5 | **Move to Firebase**: Auth, Firestore + rules, Hosting, create/join home, invites | ✅ Done (deployed 2026-10-29) |
| M2 | **Finances**: expenses in BRL, home-wide fixed split (Settings), who-owes-whom + settle up, monthly budgets per category, recurring bills (mark paid → expense), spending charts | ✅ Code done, deploy pending |
| M3+M4 | **Calendar (with events)**, merged into one module: month grid + agenda, events with date/time/end date/place/people/notes, weekly/monthly/yearly repeats (birthdays and anniversaries show the year count), per-event checklists; task due dates and bills appear on the same calendar; filter by person and by source; colour by person. Old /events links redirect to /calendar | ✅ Code done, deploy pending |
| M5 | **Diet**: week meal plan (breakfast/lunch/dinner/snack, per person, copy last week), recipe library (ingredients typed one per line, e.g. "200 g flour", scaled by servings), shared shopping list filled from the week's meals (merges amounts), optional calories per serving with daily totals; meals can be shown on the calendar | ✅ Code done, deploy pending |
| M6 | Polish: recurring tasks, task ordering within a column, installable PWA, keyboard shortcuts, CI (typecheck + tests + deploy preview), smaller bundle (lazy-load modules) | Planned |

### Open questions for later milestones

- ~~Finances currency and splitting~~ Decided: BRL only, one home-wide percentage split.
- **Calendar:** read-only aggregation in Homy, or also sync with Google Calendar? Syncing needs the Calendar
  API scope, and doing it in the background needs Cloud Functions, which require the paid Blaze plan.
- ~~Diet: calories or only planning?~~ Decided: planning + shopping, with optional calories per recipe serving (no macros).
- **Reminders** (email or push for due tasks) need server code, so they'd also need the Blaze plan.

## Known limits

- Free plan: 50k reads and 20k writes per day. Two people use a few thousand reads at most (see
  FIREBASE_MIGRATION.md). Over the limit, Firestore refuses requests until midnight Pacific; it never bills.
- Task lists load the whole `tasks` collection. Fine for thousands of tasks. Past that, load open tasks plus
  recently finished ones.
- No scheduled backups on the free plan. Export with `gcloud firestore export` if needed.
- Two people editing the *same field of the same task* at the same moment: the last save wins.
