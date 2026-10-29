# Firebase setup and deploying

The Firebase project is already set up (2026-10-29). This page is for deploying, for checking the
setup, and for recreating it if ever needed.

## What exists

| Where | Setting |
| --- | --- |
| Project | `homy-513116` ("Homy"), Spark (free) plan, Analytics off |
| Authentication → Sign-in method | Google: enabled |
| Authentication → Settings → Authorized domains | `localhost`, `homy-513116.firebaseapp.com`, `homy-513116.web.app` |
| Firestore | `(default)`, Standard edition, location `nam5` |
| Project settings → Your apps | Web app "Homy Web", linked to Hosting site `homy-513116` |

## Deploying

From the Homy folder:

```bash
pnpm install
pnpm exec firebase login     # once per computer; opens a browser to sign in with the project owner's account
pnpm release                  # builds apps/web, uploads it to Hosting and firestore.rules to Firestore
```

Then open <https://homy-513116.web.app>.

**Until the first deploy, the database refuses everything**, because it was created in production mode.
That's also why sign-in works locally (`pnpm dev`) but creating a home fails until `firestore.rules` is deployed.
To push only rule changes: `pnpm release:rules`.

## Web config

`apps/web/.env.local` holds the web app's config (Project settings → Your apps → Homy Web → SDK setup).
These values are public by design: they say which project to talk to, and `firestore.rules` decides what
anyone may do. The file is git-ignored, so copy it to any other computer you build from. Your partner
doesn't need it; they just open the website.

## Inviting your partner

1. Open Homy, create your home.
2. Settings → **Invite someone** → their Google email.
3. They open <https://homy-513116.web.app>, sign in, and click **Open** on your home.

## Local testing without touching real data

Needs Java 21+ (`java -version`). Install e.g. Eclipse Temurin 21 if it's older.

```bash
pnpm dev:emulators   # app on :5173 using local Auth + Firestore emulators; emulator UI on :4000
pnpm test:rules      # security rules tests
```

## Troubleshooting

| Message | Fix |
| --- | --- |
| "This address isn't allowed to sign in" | Add the domain under Authentication → Settings → Authorized domains. |
| "isn't a member of this home" when creating a home | Rules not deployed yet: run `pnpm release:rules`. |
| "isn't a member of this home" for your partner | Check their exact Google email is under Settings → Invite. |
| "hit its free daily limit" | Wait for the reset (midnight Pacific). See usage in Firebase → Firestore → Usage. |
