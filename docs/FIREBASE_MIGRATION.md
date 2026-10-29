# Moving Homy to Firebase

Decided 2026-10-29. Homy moves from "Docker on each laptop + a shared Google Sheet" to a hosted
Firebase app: **Firebase Auth** (Google sign-in), **Cloud Firestore** (database, real-time) and
**Firebase Hosting** (HTTPS, works on phones). Everything stays on the free **Spark** plan.

## What's already set up (Firebase Console)

| Item | Value |
| --- | --- |
| Project | `homy-513116` (Google Cloud project "Homy", Firebase added, Analytics off) |
| Plan | Spark (free, no billing account, can't be charged) |
| Auth | Google provider on. Authorized domains include `localhost`, `homy-513116.web.app`, `homy-513116.firebaseapp.com` |
| Firestore | `(default)` database, Standard edition, location `nam5` (US multi-region, permanent), production mode (deny all until our rules are deployed) |
| Web app | "Homy Web", linked to Hosting site `homy-513116`. Config in `apps/web/.env.local` (public values) |

## Target architecture

```
 Browser / phone (React app, served by Firebase Hosting)
   │  Firebase Auth (Google popup; session refreshes itself, no hourly reconnect)
   │  Firestore SDK with offline cache + live listeners (onSnapshot)
   ▼
 Cloud Firestore
   homes/{homeId}                 name, memberEmails[], ownerUid, createdAt
   homes/{homeId}/members/{uid}   name, email, color, joinedAt
   homes/{homeId}/tasks/{id}      title, status, priority, assignee, dueDate, tags, notes,
                                  completedAt, createdAt, updatedAt, updatedBy
   …/transactions, /events, /meals (later modules: one subcollection each)
```

No servers of our own: the browser talks to Firestore directly and **`firestore.rules` is the backend**.

### Sharing a home between the two of you

1. First person signs in → **Create our home** → a `homes` doc with `memberEmails: [their email]`.
2. In Settings they add the partner's email to `memberEmails`.
3. Partner signs in → the app finds homes where `memberEmails` contains their email → **Join**.

### Security rules (summary)

- Signed in with a verified Google email, and that email is in the home's `memberEmails` → may read
  and write the home's subcollections.
- Creating a home: only with yourself as the sole member.
- Changing `memberEmails`: members only, and you can't remove the last member.
- Field checks on writes (types, enum values, max lengths), replacing the old services' validation.
- Everything else is denied.

## Code changes

| Area | Change |
| --- | --- |
| `services/*`, `packages/service-kit`, `packages/sheets-db`, `infra/gateway`, `docker/`, `docker-compose.yml` | **Removed.** They were never committed, so a backup lives at `../Homy-sheets-docker-backup-2026-10-29.tar.gz`. Firestore and its rules replace them. |
| `packages/core` | Keeps task rules, dates and member helpers. Table schemas become plain TS types and validators shared by the UI and rule tests. |
| `apps/web` | Add the `firebase` SDK. `auth/` uses `signInWithPopup(GoogleAuthProvider)`. A small data layer wraps Firestore (`useCollection` live hook, add/update/delete with `updatedAt`/`updatedBy`). TanStack Query polling goes away. Setup screen becomes "Create our home / Join a home". Demo mode keeps an in-memory version of the same data layer. |
| Root | `firebase.json` (hosting + rules), `.firebaserc`, `firestore.rules`, `firestore.indexes.json`. Scripts: `pnpm emulators`, `pnpm release`. |
| Tests | Unit tests for core stay. New rules tests with `@firebase/rules-unit-testing` against the local emulator (needs Java). |
| Docs | `GOOGLE_SETUP.md` → `FIREBASE_SETUP.md` (mostly "run `firebase login`, then `pnpm release`"). `PLAN.md` gets the new architecture. |

The Google Sheets sign-in/setup work from earlier the same day is superseded by this.
There's no data to migrate: nothing was stored in a real sheet yet.

### Steps

1. Firebase scaffolding: config files, SDK, auth, emulator scripts.
2. Data layer + rules + rule tests.
3. Port the Tasks module and Members, plus the create/join home flow.
4. Delete the old services/infra, update docs.
5. You run `firebase login` once (interactive), then `pnpm release` → https://homy-513116.web.app

## Will it fit the free tier?

Yes, with a wide margin. Spark limits that matter, per day unless noted:

| Resource | Free limit | Homy estimate (2 people) |
| --- | --- | --- |
| Firestore reads | 50,000 | ~1,000–3,000 |
| Firestore writes | 20,000 | ~50–300 |
| Firestore deletes | 20,000 | a handful |
| Firestore storage | 1 GiB total | a few MB, even after years |
| Hosting transfer | 360 MB/day (~10 GB/month) | ~0.5 MB per cold load; usually served from the browser cache |
| Auth (Google sign-in) | 50,000 monthly active users | 2 |

Why reads stay low:
- Listeners cost one read per document when they start, then only one per changed document.
- The offline cache means reopening the app within ~30 minutes only re-reads what changed.
- Lists load open tasks plus recently finished ones, not the full history.

Worst case: 1,000 tasks fully reloaded 25 times a day would be 25,000 reads, still under the limit.

On Spark there's no billing account, so going over can't cost money. Firestore would just refuse
requests until the daily reset (midnight Pacific time). The free plan does **not** include
Cloud Functions or scheduled backups. The design avoids both. If a later feature needs them
(e.g. reminders by email), switching to the pay-as-you-go Blaze plan keeps the same free allowance,
and a budget alert can be set at $1.
