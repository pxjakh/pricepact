# PricePact

**Agree on the price. Get paid safely.**

PricePact helps homeowners and renovation contractors go from a vague quote to a safe payment. Each side sets a private price limit, AI agents negotiate a fair price inside both, both people e-sign a plain-language agreement that is then locked, and the customer's money is held for each milestone until the work is confirmed. A Risk Agent warns about scams like paying everything upfront or paying outside the app.

Built for the Fiserv Future Techies 2027 challenge, Track 3: Merchant & Checkout Innovation.

## What works today (Phase 1)

- Sign up, sign in, password reset
- Choose a role: contractor or customer (fixed once chosen)
- Contractor business setup: trade, service area, license and insurance (shown, not verified), crew names
- Create jobs and send a one-time invite link (expires in 14 days)
- Customers open the invite, see who invited them, create an account and join
- Dashboard of active and past jobs, with a stage tracker on each job
- Database security: every table uses row-level security, tested in `supabase/tests`

Coming next: scope and price agents, private limits and live negotiation (Phase 2), e-signed locked agreements (Phase 3), Stripe milestone holds, disputes and the Risk Agent (Phase 4). See the [build plan](https://claude.ai/artifact/CrJNQzbmyVHiJvZBRVJxkC).

## Repository layout

| Path | What it is |
| --- | --- |
| `apps/mobile` | The app (Expo + React Native). One codebase for the website, iPhone and Android. Screens live in `src/app`. |
| `packages/shared` | TypeScript types, money helpers, form validation and the rule-based red-flag checks, with unit tests |
| `supabase/migrations` | Database tables, security rules and functions |
| `supabase/tests` | SQL tests that prove the security rules work |
| `scripts/test-db.sh` | Applies migrations to a fresh Postgres and runs the SQL tests |
| `docs/SETUP.md` | How to connect Supabase, run locally and publish the website |

## Quick start

```bash
npm install
cp apps/mobile/.env.example apps/mobile/.env   # then fill in your Supabase URL and anon key
npm run web                                     # opens the app in your browser
```

Checks:

```bash
npm run typecheck
npm test
./scripts/test-db.sh    # needs a local Postgres; see docs/SETUP.md
```

PricePact is a student project. Payments run in Stripe test mode, and nothing in the app is legal advice.
