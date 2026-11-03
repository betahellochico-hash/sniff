# Sniffus Analytics Dashboard

A mobile-friendly dashboard for BUSCAR, Tahmeed, and Jambojet page views, unique browsers, and individual booking request amounts. It uses PostHog for the travel sites and Vercel Web Analytics for visits to this dashboard. Ordinary link and button clicks are not tracked.

## Deploy to Vercel

1. Import `dansguru/sniffus` from GitHub into Vercel. Set the project root to the repository root. `vercel.json` configures Vercel to serve the `public` folder and deploy the `api` serverless functions; no build command is needed.
2. Before exposing the dashboard, enable **Deployment Protection** in the Vercel project settings and require Vercel authentication for production and preview deployments. The dashboard API returns business analytics and must not be publicly accessible.
3. In **Project Settings → Environment Variables**, add:
   - `POSTHOG_PROJECT_ID`: your PostHog project ID.
   - `POSTHOG_PERSONAL_API_KEY`: a personal API key with **Query Read** permission.
   - `POSTHOG_APP_HOST`: `https://us.posthog.com` or `https://eu.posthog.com`, matching the project region.
4. In the Vercel project, open **Analytics → Web Analytics** and enable it. Redeploy after enabling so Vercel can provide its analytics script endpoint.
5. Deploy or redeploy the `main` branch.

The PostHog read key is used only by the serverless API functions. Never add it to a website config, client-side variable, or committed file. The public PostHog project token used by the BUSCAR, Tahmeed, and Jambojet sites is a separate write-only ingestion key. Do not add the read key with a `NEXT_PUBLIC_` or other client-exposed prefix.

## Run locally

Requirements: Node.js 18 or later. No package installation is needed.

1. Copy `.env.example` to `.env`:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Add your PostHog personal API key to `.env`.
3. Start the dashboard and open <http://127.0.0.1:4170>:

   ```powershell
   npm start
   ```

The local server binds to `127.0.0.1`; Vercel serves the static dashboard and the `api/` serverless functions when deployed.

## Metrics and privacy

- Visitors are distinct pseudonymous browser IDs that viewed a page, not verified individual people.
- Each booking request with a fare is listed separately with its amount and route; totals sum those individual amounts. These are requested booking values, not confirmed bookings or collected revenue.
- Jambojet booking values are captured when a visitor clicks Pay to send a booking request. The amount is recorded in KES even when the booking page displays USD.
- Generic link/button clicks and support-only WhatsApp redirects are not recorded.
- PostHog person profiles and GeoIP are disabled. Passenger names, phone numbers, IDs, full booking messages, and payment details are not sent to PostHog.
- Vercel Web Analytics separately measures visits to the Sniffus dashboard; it does not replace the PostHog metrics for the travel websites.
