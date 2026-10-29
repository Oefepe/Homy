# Homy

A Notion-style organizer for your home: **tasks, finances, calendar (with events) and diet**, shared between
two people and synced live. Runs on Firebase (Google sign-in, Firestore, Hosting) on the free plan.

- **Live app:** <https://homy-513116.web.app> (after the first `pnpm release`)
- **Architecture and roadmap:** [docs/PLAN.md](docs/PLAN.md)
- **Firebase setup and deploying:** [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md)

## Development

Needs Node 22+ and pnpm 10.

```bash
pnpm install
pnpm dev             # http://localhost:5173 against the real Firebase project
pnpm dev:emulators   # same, but against local emulators (needs Java 21+); emulator UI on :4000
pnpm test            # unit tests
pnpm test:rules      # security rules tests in the Firestore emulator (needs Java 21+)
pnpm typecheck
```

**Try the demo** on the welcome page works without Firebase: sample data that resets on reload.

## Deploying

```bash
pnpm exec firebase login   # once per computer
pnpm release                # builds the app, uploads it and the security rules
```
