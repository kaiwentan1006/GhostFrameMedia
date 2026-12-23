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
  names, prompts, or output paths are sent.
  - Disable in the app with `GHOSTFRAME_NO_TELEMETRY=1`.
  - Override with `GHOSTFRAME_TELEMETRY_URL`.

## Production setup

1. Create a Turso database. Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` on
   the `ghostframe-media` Render web service.
2. Keep `ALLOWED_ORIGIN=https://www.ghostframe.media`.
3. Set `SITE_URL=https://www.ghostframe.media` and
   `PUBLIC_API_URL=https://ghostframe-media.onrender.com`.
4. Set provider credentials as described below. Without them, those sign-in
   buttons stay disabled.
5. Set `PUBLIC_ADMIN_API_URL=https://ghostframe-media.onrender.com` on the
   landing static site.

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
| `PUBLIC_API_URL` | API origin: `https://ghostframe-media.onrender.com`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth client. Callback: `${PUBLIC_API_URL}/api/auth/callback/google`. |
| `X_CLIENT_ID`, `X_CLIENT_SECRET` | X OAuth 2.0 confidential client. Callback: `${PUBLIC_API_URL}/api/auth/callback/x`. Request `users.read users.email`; email can still be absent. |
| `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | Facebook Login app. Callback: `${PUBLIC_API_URL}/api/auth/callback/facebook`. Request `email,public_profile`; email can be absent and Facebook does not return a separate verified-email flag here. |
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
the corresponding `NOWPAYMENTS_*` Render secrets. The account credentials are
used only on the server to obtain the short-lived token required for payment
history checks. The callback URL is
`${PUBLIC_API_URL}/api/billing/crypto/ipn`; it accepts signed JSON only. Never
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

### Endpoints

- `GET /api/auth/providers` — configured sign-in providers.
- `GET /api/auth/start?provider=google|x|facebook&flow=web|device&device=CODE&ref=CODE` — starts OAuth.
- `GET /api/auth/callback/:provider` — completes sign-in.
- `POST /api/auth/exchange {code}` → `{token, expiresAt, profile}`.
- `POST /api/auth/logout` (Bearer token).
- `POST /api/account/device/start {deviceId, components, appVersion}`.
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

### Rules

- Only a provider email explicitly marked verified can link provider accounts. Google returns that flag. X email is optional and not treated as verified here. Facebook email is optional and has no verified flag in this flow, so neither is used for email-based linking.
- A desktop device hash can be bound to one account only.
- Free: 30 generations/month, GPU Fast and legacy CPU modes. Premium ($14.99/month): 5/day and 150/month, GPU Normal and regeneration. Max ($99.99/month): unlimited, every mode and up to 5 team seats.
- Team access is granted when Max is purchased with account credit. Removing a member or ending the owner's active Max term ends shared access.
- A referral is recorded at sign-up. The invitee's first confirmed top-up completes it and grants the referrer one 50% plan-purchase discount. Credit changes, top-ups, purchases and renewals are recorded in the append-only credit ledger.
- Auto-renew is enabled when a paid plan is purchased. A background worker checks due plans every minute and debits the matching monthly price from account credit. If funds are insufficient, the plan expires and auto-renew turns off.
- `npm test` runs the focused server tests.

### OAuth scopes

- Google: `openid email profile`; Google provides `email_verified`.
- X: `users.read users.email`; the profile request asks for `email`. X can return no email, and this response does not prove that email is verified. X sign-in is not used to link accounts by email.
- Facebook: `email,public_profile`; users can decline permissions and Facebook may omit email. The Graph API response used here has no separate verified-email flag. Do not treat an email field alone as verified.

For local OAuth testing, use callback URLs under `http://localhost:8787`, and
set `SITE_URL=http://localhost:4321`, `PUBLIC_API_URL=http://localhost:8787`,
and `ALLOWED_ORIGIN=http://localhost:4321`. Provider IPNs require a public
callback URL even when `NOWPAYMENTS_ENVIRONMENT=sandbox`.
