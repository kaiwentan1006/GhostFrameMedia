# ghostframe-admin-api

Visitor tracking, anonymous desktop app events, and the admin dashboard for the
GhostFrame landing site. This is a separate Node/Express service: the landing
site stays a static Astro build.

## What it tracks

- **Site visitors** (`POST /api/track`, called from every landing page via the
  beacon in `src/layouts/BaseLayout.astro`): IP (best-effort geolocated to
  country/region/city/ISP, plus a free VPN/hosting heuristic via ip-api.com),
  page path, referrer, user agent, and an anonymous per-browser visitor id.
- **Download starts** (`POST /api/download`): visitor id, IP, and country.
- **Desktop app events** (`POST /api/app/ping`): anonymous per-install id,
  event type, app version, OS version, CPU/GPU model, and RAM. No images, file
  names, prompts, or output paths are sent. The first event for an install is
  canonicalized as `install` (and presence heartbeats also ensure an install
  row exists), so a lost first ping does not drop an install count.
  - **Live presence** (`POST /api/app/presence`): the persistent background
    agent reports online/app-active/busy state, current mode/stage, running
    apps, hardware, setup progress, update state, and service status every
    ~45s. The admin Live page shows online/offline and active app sessions.
  - Disable in the app with `GHOSTFRAME_NO_TELEMETRY=1`.
  - Override with `GHOSTFRAME_TELEMETRY_URL` / `GHOSTFRAME_PRESENCE_URL`.

## Production setup

1. Create a Turso database. Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` on
   the `ghostframe-media` Render web service.
2. Keep `ALLOWED_ORIGIN=https://www.ghostframe.media`.
3. Set `SITE_URL=https://www.ghostframe.media` and
   `PUBLIC_API_URL=https://www.account.ghostframe.media`.
4. Set the Google OAuth credentials as described below. Without them, Google
   sign-in stays disabled. Add
   `https://www.account.ghostframe.media/api/auth/callback/google` as an
   authorized redirect URI in the Google OAuth client.
5. Set `PUBLIC_ADMIN_API_URL=https://www.account.ghostframe.media` on the
   landing static site.

Use `https://www.ghostframe.media` as the canonical browser origin. The apex
`https://ghostframe.media` redirects to `www`; keep both Render `SITE_URL`
values and `ALLOWED_ORIGIN` on `www`. Desktop approval links are generated from
the API's `SITE_URL`, so they open on the same origin that stores the web session.

## Accounts, sign-in, crypto payments

The account API serves the landing `/account/` page and the GhostFrame desktop
app. Tables are created on startup. Users create a unique hosted crypto invoice
for a $10–$500 account-credit top-up. A signed provider notification credits the
user once. Premium and Max are purchased from that balance, and paid plans can
renew automatically from it.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `SITE_URL` | Landing origin: `https://www.ghostframe.media`. |
| `PUBLIC_API_URL` | API origin: `https://www.account.ghostframe.media`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth client. Callback: `${PUBLIC_API_URL}/api/auth/callback/google`. |
| `NOWPAYMENTS_ENVIRONMENT` | `sandbox` or `production`; defaults to `production`. The local `.env.example` selects sandbox. |
| `NOWPAYMENTS_API_KEY` | API key used to create hosted BTC, ETH and SOL invoices. |
| `NOWPAYMENTS_IPN_SECRET` | Secret used to verify signed payment notifications. |
| `NOWPAYMENTS_EMAIL`, `NOWPAYMENTS_PASSWORD` | Server-only merchant credentials used to obtain the short-lived bearer token required for invoice payment-history checks. |

Create a NOWPayments merchant account and configure the settlement wallet
destinations there. Use the existing business wallets:

- SOL (Solana): `E1zRKEzxub6UsCotEiUsKyNwxaBpNHA3aSAMaTjxuS7J`
- ETH (Ethereum): `0xc27a3b7b282a438096b4307fdb1543ca6c6a6281`
- BTC (Bitcoin): `bc1qdkwcl562vq3y47633d9qadhq5tmz20fa9x7xe9`

Set the provider's API key, IPN secret, account email and account password in
the corresponding `NOWPAYMENTS_*` Render secrets. Keep `NOWPAYMENTS_IPN_SECRET`
equal to the IPN secret configured in NOWPayments. The account credentials are
used only on the server to obtain the short-lived token required for payment
history checks.

GhostFrame supplies `ipn_callback_url` when it creates each invoice, using
`${PUBLIC_API_URL}/api/billing/crypto/ipn`. With the production API origin this
is `https://www.account.ghostframe.media/api/billing/crypto/ipn`; there is no
separate callback URL to configure in the NOWPayments dashboard. New invoices
use the current `PUBLIC_API_URL`; invoices created earlier keep the callback
URL sent when they were created. The endpoint accepts signed JSON only. Never
put either secret in the static site or browser code.

The provider's public API documentation describes IPNs as POST requests with a
payment-status JSON body and an `x-nowpayments-sig` header. It does not publish
a retry schedule, so do not assume a retry count or timing. The provider also
says no callbacks are sent after an invoice expires, even if funds arrive later.
The server checks pending and expired invoices against provider payment history
every minute, up to 25 due invoices per pass. The authenticated account page's
"Check payment" action uses the same reconciliation path. A fully paid
standalone deposit can be credited after expiry; repeated reconciliation is
idempotent and cannot add a second credit-ledger entry. Repeated or underpaid
deposits are flagged for manual review because their value may differ from the
invoice quote.
Payment-history requests also require a short-lived bearer token. Localhost is
not a reachable callback for the provider; sandbox tests need a public API URL.

### Admin interface

- `/ghostframemedia-admin` — overview dashboard (installs, app events, online
  devices, active app sessions, traffic, recent activity).
- `/ghostframemedia-admin/presence` — live device presence with online/offline
  state, active mode, running apps, hardware, setup/update status and delete.
- `/ghostframemedia-admin/users` — full user CRUD (create, search/read, edit
  plan/status/credits/auto-renew, delete with related session/usage cleanup).

### Endpoints

- `GET /api/auth/providers` — configured sign-in providers.
- `GET /api/auth/start?provider=google&flow=web|device&device=CODE&ref=CODE` — starts Google OAuth.
- `GET /api/auth/callback/:provider` — completes sign-in.
- `POST /api/auth/exchange {code}` → `{token, expiresAt, profile}`.
- `POST /api/auth/logout` (Bearer token).
- `POST /api/auth/logout-all` (Bearer token) → revokes every GhostFrame web and desktop session for that account.
- `POST /api/account/device/start {deviceId, components, appVersion}`.
- `POST /api/account/device/approve {code}` (Bearer token) → approves a desktop request from an already signed-in web account.
- `POST /api/account/device/poll {code, deviceId}`.
- `GET /api/account/profile` → profile with plan, usage, referrals, team, credit balance and auto-renew state.
- `POST /api/billing/topups {amountCents, currency}` (Bearer token) → creates a unique hosted invoice.
- `GET /api/billing/topups` and `GET /api/billing/topups/:topupId` (Bearer token) → top-up status.
- `POST /api/billing/topups/:topupId/reconcile` (Bearer token) → checks provider payment history and credits a completed late deposit once.
- `POST /api/billing/crypto/ipn` → signed provider callback; credits a finished invoice once.
- `POST /api/account/plan/purchase {plan, expectedPlanRenewsAt}` (Bearer token) → buys a paid month with account credit.
- `POST /api/account/plan/auto-renew {enabled}` (Bearer token) → controls balance-funded monthly renewal.
- `POST /api/account/consume {mode, regenerate}` — enforces plan access and quota.
- `POST /api/account/team/invite {email}` — creates a 7-day invite link.
- `POST /api/account/team/accept {token}`; `DELETE /api/account/team/members/:userId`; `POST /api/account/team/leave`.
- `POST /api/app/ping` — durable desktop install/launch/activity event (first launch canonicalized as install; duplicates ignored by `eventId`).
- `POST /api/app/presence` — live device heartbeat (creates the install row if missing, upserts presence state, running apps, setup/update progress).

### Rules

- Only a Google email explicitly marked verified can link provider accounts.
- A desktop device hash can be bound to one account only.
- A signed-in web session can approve a desktop request without repeating Google authentication; the user must still confirm the one-time device code.
- Free: 30 generations/month, GPU Fast and legacy CPU modes. Premium ($14.99/month): 5/day and 150/month, GPU Normal and regeneration. Max ($99.99/month): unlimited, every mode and up to 5 team seats.
- Team access is granted when Max is purchased with account credit. Removing a member or ending the owner's active Max term ends shared access.
- A referral is recorded at sign-up. The invitee's first confirmed top-up completes it and grants the referrer one 50% plan-purchase discount. Credit changes, top-ups, purchases and renewals are recorded in the append-only credit ledger.
- Auto-renew is enabled when a paid plan is purchased. A background worker checks due plans every minute and debits the matching monthly price from account credit. If funds are insufficient, the plan expires and auto-renew turns off.
- `npm test` runs the focused server tests.

### Google OAuth scope

Google requests `openid email profile` and provides the `email_verified` flag.

For local OAuth testing, use callback URLs under `http://localhost:8787`, and
set `SITE_URL=http://localhost:4321`, `PUBLIC_API_URL=http://localhost:8787`,
and `ALLOWED_ORIGIN=http://localhost:4321`. Provider IPNs require a public
callback URL even when `NOWPAYMENTS_ENVIRONMENT=sandbox`.
