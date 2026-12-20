# Intercape Website Visits

A small dashboard for Intercape page visits and anonymous unique browser counts. It reads only `page_view` events tagged with `site=intercape` from PostHog. It does not collect booking values, clicks, routes, passenger details, or payment information.

## Deploy to Vercel

1. Import this repository into Vercel with the repository root as the project root. `vercel.json` serves `public` and deploys the API function; no build command is needed.
2. Protect the dashboard with Vercel Deployment Protection.
3. Set these server environment variables:
   - `POSTHOG_PROJECT_ID`: the PostHog project ID.
   - `POSTHOG_PERSONAL_API_KEY`: a personal API key with Query Read permission. Keep this private key on the server.
   - `POSTHOG_APP_HOST`: `https://us.posthog.com` or `https://eu.posthog.com`, matching the project region.
4. Deploy or redeploy `main`.

Intercape sends page visits to PostHog using its public write-only project token. The dashboard reads counts using the server-only personal API key.

## Run locally

Requirements: Node.js 18 or later. Copy `.env.example` to `.env`, add the personal API key, then run `npm start` and open <http://127.0.0.1:4170>.

## Counting and privacy

- A page visit is counted for each loaded Intercape page.
- Unique visitors are anonymous browser IDs counted once over the selected period. Clearing browser storage or using a different browser/device creates another ID, so this estimates browsers, not verified people.
- PostHog person profiles and GeoIP are disabled. Only the site name and page path are sent with each visit.
