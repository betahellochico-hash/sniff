# Sniffus Analytics Dashboard

A small, local-only dashboard for analytics from the BUSCAR and Tahmeed websites. It displays page views, unique browsers, site clicks, WhatsApp redirects, and the fare included in booking requests.

## Requirements

- Node.js 18 or later
- A PostHog project and a personal API key with **Query Read** permission

The dashboard uses Node.js built-in modules and does not require an `npm install`.

## Configure

1. Copy `.env.example` to `.env`:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Set the values in `.env`:

   - `POSTHOG_PROJECT_ID`: your PostHog project ID.
   - `POSTHOG_PERSONAL_API_KEY`: a personal API key with **Query Read** permission.
   - `POSTHOG_APP_HOST`: `https://us.posthog.com` or `https://eu.posthog.com`, matching your project region.
   - `PORT`: the local dashboard port; defaults to `4170`.

Keep `.env` private. It is excluded from Git; never commit the personal API key or put it in either website. The public PostHog project token used by the websites is for event ingestion and is separate from this read key.

## Run locally

```powershell
npm start
```

Open <http://127.0.0.1:4170>. The server binds to the local computer only. Set `PORT` in `.env` if you need another port.

## Metrics and privacy

- Visitors count distinct pseudonymous browser IDs that viewed a page; they are not verified individual people.
- Booking value is the exact fare sent in a WhatsApp booking request, not confirmed bookings or collected revenue. Support redirects are not included in booking value.
- The dashboard reports aggregated PostHog data and a limited list of recent event properties.
- Passenger names, phone numbers, IDs, full booking messages, and payment details are not sent to analytics. PostHog person profiles and GeoIP are disabled.

Do not expose this local dashboard to an untrusted network. If the deployment model changes, add appropriate authentication and access controls before making it remotely accessible.
