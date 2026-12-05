# Notes for AI coding agents working on PricePact

Read README.md and docs/SETUP.md first. The product plan is at https://claude.ai/artifact/CrJNQzbmyVHiJvZBRVJxkC.

## Rules

- TypeScript everywhere. Shared types and pure logic go in `packages/shared` with Vitest tests.
- Money is always integer cents (`packages/shared/src/money.ts`). Never use floats for money.
- Every new table gets row-level security in the same migration, plus a test in `supabase/tests/`. Run `./scripts/test-db.sh`.
- Never edit an existing migration that may have been applied. Add a new file named `YYYYMMDDHHMMSS_description.sql`.
- Secrets (Claude, Stripe, service_role) live only in Supabase Edge Function secrets. Only `EXPO_PUBLIC_*` values may reach the app, and those must be safe to publish.
- Private price limits must never be readable by the other party or sent to the other party's agent.
- Signed agreements are never edited. Changes go through change orders.
- UI copy is plain, short and friendly. Every AI-generated screen shows a "not legal advice" note.

## Expo (SDK 58)

Expo changes between SDK versions, so check the versioned docs (https://docs.expo.dev/versions/v58.0.0/ and https://docs.expo.dev/llms.txt) instead of relying on memory.

- Routes live in `apps/mobile/src/app` (Expo Router). Non-route code goes in `src/components` and `src/lib`.
- Add packages with `npx expo install <pkg>` from `apps/mobile` so versions match the SDK.
- Before finishing: `npm run typecheck`, `npm test`, and `npm run build:web` from the repo root.
