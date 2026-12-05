# Setup

## 1. Create the Supabase project (free)

1. Go to supabase.com, sign in with GitHub, and create a project named `pricepact`. Pick the US East region. Save the database password somewhere safe.
2. Open **SQL Editor**, paste the contents of each file in `supabase/migrations/` in name order, and run it.
   (Or with the Supabase CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`.)
3. Open **Authentication > URL Configuration**:
   - Site URL: `https://pxjakh.github.io/pricepact`
   - Redirect URLs: add `https://pxjakh.github.io/pricepact/**`, `http://localhost:8081/**` and `pricepact://**`
4. Open **Project Settings > API** and copy the **Project URL** and the **anon public** key.

The anon key is designed to be public: row-level security decides what each person can read. Never copy the `service_role` key into the app or the repo.

## 2. Run the app locally

```bash
npm install
cp apps/mobile/.env.example apps/mobile/.env
# paste the Project URL and anon key into apps/mobile/.env
npm run web
```

To try it on a phone, run `npx expo start` in `apps/mobile` and scan the QR code with the Expo Go app.

## 3. Publish the website on GitHub Pages

1. In the GitHub repo, open **Settings > Pages** and set **Source** to **GitHub Actions**.
   (Pages on a private repo needs a paid GitHub plan. The repo has no secrets in it, so making it public is safe.)
2. Open **Settings > Secrets and variables > Actions > Variables** and add:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
3. Every push to `main` runs `.github/workflows/deploy-web.yml` and publishes to `https://pxjakh.github.io/pricepact`.

## 4. Secrets for later phases

These go in **Supabase > Edge Functions > Secrets**, never in the repo, the app or chat:

| Secret | Phase | Where to get it |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | 2 | console.anthropic.com |
| `STRIPE_SECRET_KEY` (test mode, starts with `sk_test_`) | 4 | dashboard.stripe.com |
| `STRIPE_WEBHOOK_SECRET` | 4 | Stripe webhook settings |

## 5. Database tests on your machine

`scripts/test-db.sh` needs a running Postgres 15+ (Postgres.app on Mac works). It creates a throwaway `pricepact_test` database, applies a small stand-in for Supabase's `auth` schema, runs every migration, then runs every `supabase/tests/*_test.sql` file. Set `PGHOST`, `PGPORT` and `PGUSER` if your Postgres isn't on `/tmp:5433` as `postgres`.
