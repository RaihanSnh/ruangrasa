# Ruangrasa Cafe Reservations

Ruangrasa is a multi-tenant cafe discovery and reservation app. It uses Next.js App Router for the website and REST API, Supabase Auth for sign-in, and Supabase PostgreSQL with Row Level Security (RLS) for tenant-scoped data. The customer and cafe interfaces are in Indonesian and use Indonesian Rupiah.

This guide covers local development, database setup, API usage, and deployment to Supabase and Vercel.

## Requirements

- Node.js 22.6 or newer. Node 24 is recommended for the demo user seeder.
- npm.
- Docker Desktop for Supabase local development and database integration tests.
- A Supabase account for hosted deployment.
- A Vercel account connected to the GitHub repository for web deployment.

## Run locally

### 1. Install dependencies and configure environment

From the project root:

```powershell
npm install
Copy-Item .env.example .env.local
```

On macOS or Linux, copy the environment file with `cp .env.example .env.local`.

### 2. Start Supabase locally

```powershell
npx supabase start
```

The first start downloads and launches the Supabase local services in Docker. Copy the local **Project URL** and **Publishable key** printed by the CLI into `.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-local-publishable-key
APP_URL=http://localhost:3000
```

Use the local Supabase values, not keys from a production project. The `SUPABASE_SECRET_KEY` is only needed for Admin API tasks such as sending staff invitations or creating demo users. Keep it server-side. Never prefix a secret with `NEXT_PUBLIC_`.

### 3. Apply migrations and sample cafe data

Reset creates the local database from scratch, applies every file in `supabase/migrations/` in timestamp order, then runs the configured `supabase/seed.sql` file:

```powershell
npx supabase db reset
```

Run this again whenever you want a clean local database. It deletes and recreates the local database, so do not use `db reset` against production. The SQL seed is deterministic and safe to run again. It creates example cafes and their rooms, tables, menus, hours, deposit settings, and loyalty settings. It does not create Auth users.

### 4. Create optional local demo accounts

The user seeder creates Auth users through the Supabase Auth Admin API. The Admin account is assigned to both sample cafes, `Senja & Senja` and `Ruang Pagi`. The Staff account is assigned to `Senja & Senja` only. This is why the SQL cafe seed alone has no owner: ownership is a user membership, so it is added after Auth accounts exist. Choose your own local password; it must be at least 12 characters.

```powershell
$env:DEMO_PASSWORD = "choose-a-local-password"
$env:SUPABASE_SECRET_KEY = "your-local-service-role-key"
$env:SEED_DEMO_USERS = "YES"
npm run seed:users
```

Log in at `/login` using `admin@ruangrasa.local` to manage both cafes, or `staff@ruangrasa.local` to operate Senja & Senja. `customer1@ruangrasa.local` and `customer2@ruangrasa.local` are customer accounts. Every account uses the password you set in `DEMO_PASSWORD`; no demo password is committed. After login, the account name appears in the public navigation and the dashboard lists each assigned cafe. The script refuses to seed a remote host unless `ALLOW_REMOTE_DEMO_SEED=YES` is also set. Do not seed these demo accounts in production.

New registrations can choose **Pelanggan** or **Admin kafe**. A cafe admin registers an account, confirms email if required, then completes `/onboard`; the new cafe is assigned to that account as `ADMIN`. Staff accounts are created by an Admin from the cafe dashboard using **Undang staff**. Staff receive a cafe-specific `STAFF` membership through Supabase Auth email invitation. A customer account can still make personal reservations even when it also has cafe memberships.

### 5. Run the app

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Stop the app with Ctrl+C. Keep `npx supabase start` running in a separate terminal while using database-backed features.

## Database migrations and seed data

The schema is in the ordered migrations below:

| Migration | Contents |
| --- | --- |
| `202612080001_core.sql` | Tenant, profile, cafe, menu, reservation, payment, loyalty, and notification tables; constraints and indexes; base RLS. |
| `202612080002_transaction_functions.sql` | Atomic reservation allocation, pre-order, payment, refund, loyalty, cafe onboarding, and reservation change functions. |
| `202612080003_midtrans_webhooks.sql` | Idempotent payment webhook event handling and trusted payment state changes. |
| `202612080004_cafe_media.sql` | Public cafe image bucket and membership-scoped Admin upload policies. |
| `202612080005_selected_table_booking.sql` | Validates customer-selected table codes and configured combinations inside the atomic booking transaction; exposes public room combination labels. |

The local `npx supabase db reset` command runs both migrations and sample cafe seed data. To inspect migration state:

```powershell
npx supabase migration list
```

Do not make schema edits directly in the hosted database dashboard. Add a migration, test it locally with `npx supabase db reset`, commit it, then push migrations to the linked project as described in [Deploy to Supabase](#deploy-to-supabase).

## Deploy to Supabase

Use a dedicated Supabase project for production. For testing the seed on a hosted database, use a separate development or staging project.

### 1. Link the project and apply migrations

Install or use the project Supabase CLI, sign in, and link the repository to the intended project:

```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase migration list --remote
npx supabase db push --dry-run --remote
npx supabase db push --remote
```

Check the project reference and dry-run output before pushing. `db push` applies only migrations that have not already been applied. It creates the `cafe-media` Storage bucket through migration 004.

### 2. Seed a non-production hosted database, if needed

Production does not need sample cafe records. For a new development or staging Supabase project, use this command in place of the final `db push` command above. It applies pending migrations and then the configured SQL seed:

```powershell
npx supabase db push --include-seed --remote
```

This includes `supabase/seed.sql` in the remote push. Review the target shown by the CLI and its confirmation before accepting. The SQL sample data is idempotent. Do not include seed data in a production push unless you deliberately want the sample cafes in production. The SQL seed creates cafe/catalog records only; create real user accounts through Supabase Auth signup or invitations.

### 3. Configure Supabase Auth URLs

In Supabase Dashboard, open **Authentication → URL Configuration**. Set the Site URL to the deployed Vercel URL and add the exact production and preview callback URLs, including `/auth/callback`. For local development the callback is `http://localhost:3000/auth/callback`. The app exchanges the confirmation code for a Supabase SSR cookie session, then redirects cafe admins to onboarding or customers to their dashboard.

## Deploy to Vercel

### 1. Import the repository

Push the code to GitHub, then import that repository in Vercel. Select the Next.js framework preset. The default install and build commands work with this project:

```text
Install: npm install
Build:   npm run build
Output:  Next.js default
```

Vercel serves the Next.js pages and Route Handlers as serverless functions. The app does not require a separately hosted server or worker.

### 2. Add Vercel environment variables

Add the following in Vercel **Project Settings → Environment Variables**. Set them for the appropriate Production, Preview, and Development targets.

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Browser-safe Supabase publishable key. |
| `APP_URL` | Yes | Canonical deployed app URL, including `https://`; used for gateway callbacks and staff invitations. |
| `SUPABASE_SECRET_KEY` | Only for protected Admin API operations | Server-only Supabase secret key for trusted Auth Admin and webhook/payment database operations. Never expose it to the browser. |
| `PAYMENT_PROVIDER` | Only to enable payments | Set to `midtrans` only after provider setup. Leave disabled when no provider is configured. |
| `PAYMENT_SECRET_KEY` | Midtrans only | Server-only Midtrans server key. |
| `PAYMENT_WEBHOOK_SECRET` | Midtrans only | Secret used to validate incoming webhook signatures. |
| `MIDTRANS_IS_PRODUCTION` | Midtrans only | `false` for sandbox; `true` for production. |

`EMAIL_PROVIDER_API_KEY` is listed for future provider integration; email or WhatsApp sending is not implemented as a separate provider adapter. Do not add credentials for an integration that is not configured.

### 3. Configure real payments only after testing

Set `PAYMENT_PROVIDER=midtrans`, the Midtrans server and webhook secrets, `SUPABASE_SECRET_KEY`, and `APP_URL`. Configure the notification URL in Midtrans as:

```text
https://YOUR_APP_DOMAIN/api/webhooks/payments/midtrans
```

Use Midtrans sandbox credentials first and verify checkout, signature validation, duplicate webhook handling, and payment state changes. A successful browser redirect does not mark a payment paid. Only a verified webhook does that. The mock payment mode is development-only and unavailable in production.

### 4. Deploy and apply database migrations

Deploy the Vercel project after environment variables are saved. Apply Supabase migrations separately from the Vercel build, using the Supabase steps above. This keeps database schema changes deliberate and prevents each application build from attempting a database mutation.

## REST API

All API routes are Next.js Route Handlers under `app/api`. Requests and responses use JSON unless a payment provider protocol requires otherwise. Protected routes read the Supabase Auth session from secure SSR cookies. RLS and server-side cafe membership checks enforce ownership. Send JSON mutation bodies with `Content-Type: application/json`. Most success responses use `{ "data": ... }`; errors use `{ "error": "..." }`, and validation errors can include `details`. Common status codes are `200` for reads/updates, `201` for creation, `400` for invalid input, `401` for sign-in required, `403` for insufficient access, `404` for missing records, `409` for business conflicts, and `503` when a required service is unavailable.

### Public cafe endpoints

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/cafes?q=...` | Public | List active public cafes, optionally filtered by name, city, or address. |
| `POST /api/cafes` | Signed-in user | Onboard a cafe and assign the creating user as Admin. Body fields are validated by the server. |
| `GET /api/cafes/[slug]` | Public | Read a public cafe and its public details. |
| `GET /api/cafes/[slug]/menu` | Public | Read active menu categories and items. |
| `GET /api/cafes/[slug]/availability` | Public | Check a room/time/guest request. This is an advisory check; booking rechecks availability in PostgreSQL. |

### Customer endpoints

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/reservations` | Customer | List the signed-in user's reservations. |
| `POST /api/reservations` | Customer | Atomically reserve the selected table codes or a private room. The server calls `reserve_tables_selected(...)`; availability, seat capacity, combination membership, cafe hours, and conflicts are rechecked inside PostgreSQL. |
| `POST /api/reservations/[id]/change-requests` | Reservation owner | Submit a change or cancellation request. |
| `GET /api/reservations/[id]/change-requests` | Request owner | Read the signed-in user's change requests. |
| `POST /api/pre-orders` | Customer | Submit menu item IDs and quantities for a reservation. The database recalculates prices and validates stock. |
| `POST /api/payments/checkout` | Customer | Create a payment intent from a reservation. Body: `{ "reservationId": "uuid" }`. Amounts come from the server/database. |
| `GET /api/payments/[id]` | Payment owner | Read payment state and details for the signed-in user. |
| `POST /api/refunds` | Payment owner | Request a refund. Body includes `paymentId`, `amount`, and `reason`; eligibility is checked in the database. |
| `GET /api/loyalty` | Customer | List the customer's cafe-specific points balances and ledger entries. |
| `POST /api/loyalty/redeem` | Customer | Redeem points for a reservation. Balance and limits are checked transactionally. |
| `GET /api/notifications` | Signed-in user | List the user's notifications. |
| `PATCH /api/notifications` | Signed-in user | Mark an owned notification read. Body: `{ "id": "uuid", "read": true }`. |

Example reservation request:

```json
{
  "cafeId": "cafe-uuid",
  "roomId": "room-uuid",
  "startsAt": "2026-12-20T10:00:00+07:00",
  "guestCount": 3,
  "privateRoom": false,
  "tableIds": ["table-uuid"],
  "name": "Guest name",
  "phone": "+628123456789",
  "notes": "Near the window, if available"
}
```

### Cafe Admin and Staff endpoints

`[cafeId]` must identify a cafe the signed-in user belongs to. Read routes are limited to assigned cafe membership. Mutations that change cafe setup require Admin membership. Reservation operations may also be performed by Staff as permitted by the route and cafe workflow.

| Method and path | Purpose |
| --- | --- |
| `GET /api/admin/[cafeId]/dashboard` | Reservation, order, and payment summary for the assigned cafe. |
| `GET /api/admin/[cafeId]/reservations` | List reservations; supports `status` and `date` query filters. |
| `PATCH /api/admin/[cafeId]/reservations/[id]` | Perform an allowed reservation lifecycle transition. |
| `PATCH /api/admin/[cafeId]/change-requests/[id]` | Approve or reject a customer's change request. |
| `GET, POST /api/admin/[cafeId]/floors` | List floors and create a floor. |
| `GET, POST /api/admin/[cafeId]/rooms` | List rooms and create a room under an assigned cafe floor. |
| `GET, POST /api/admin/[cafeId]/tables` | List tables and create a table. |
| `PATCH /api/admin/[cafeId]/tables/[id]` | Update table status or configuration. |
| `POST /api/admin/[cafeId]/table-combinations` | Configure an allowed table combination. |
| `GET, POST /api/admin/[cafeId]/menu` | List menu and create a category or item. |
| `PATCH /api/admin/[cafeId]/menu/[id]` | Update a menu item, price, stock, or availability. |
| `PATCH /api/admin/[cafeId]/pre-orders/[id]` | Update pre-order preparation status. |
| `PATCH /api/admin/[cafeId]` | Update cafe profile, branding, reservation rules, and deposit settings. |
| `GET, POST, DELETE /api/admin/[cafeId]/closures` | Read, create, and remove cafe closure dates. |
| `GET, PUT /api/admin/[cafeId]/hours` | Read and update weekly operating hours. |
| `GET, POST, DELETE /api/admin/[cafeId]/staff` | List, invite, and remove cafe staff. Invites require the server-only Supabase secret and configured Supabase email. |
| `PATCH /api/admin/[cafeId]/refunds/[id]` | Review a refund request and record its provider status/reference after processing. |

### Payment provider endpoint

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /api/webhooks/payments/[provider]` | Payment provider | Verify the provider signature and idempotently apply a trusted payment event. Do not call this endpoint from browser code. |
| `POST /api/payments/[id]/mock-confirm` | Local development only | Complete a mock payment when `PAYMENT_PROVIDER=mock`. Returns not found in production. |

Authentication registration, login, logout, and session refresh use Supabase Auth through the frontend Supabase client. There are no custom password endpoints. Input schemas, server-side ownership checks, and RLS remain authoritative. See the route source in `app/api/` for exact request schemas and response details.

## Environment variables

The starter template is `.env.example`. Use `.env.local` locally and Vercel Environment Variables when deployed.

| Variable | Use |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key; safe for browser use. |
| `SUPABASE_SECRET_KEY` | Optional server-only privileged Supabase key for Auth Admin and trusted payment/webhook operations. |
| `APP_URL` | Local or deployed canonical URL. |
| `PAYMENT_PROVIDER` | `midtrans` for configured gateway; `disabled` when not configured; `mock` only for local development. |
| `PAYMENT_SECRET_KEY` | Server-only payment provider secret. |
| `PAYMENT_WEBHOOK_SECRET` | Server-only webhook signature secret. |
| `MIDTRANS_IS_PRODUCTION` | Choose Midtrans sandbox or production endpoint. |
| `EMAIL_PROVIDER_API_KEY` | Reserved for an external email provider adapter; email delivery is not currently wired. |
| `DEMO_PASSWORD`, `SEED_DEMO_USERS`, `ALLOW_REMOTE_DEMO_SEED` | Opt-in demo user seeder controls. Never set these for production deployment. |

## Tests and useful commands

```powershell
npm test
npm run test:e2e
npm run lint
npm run build
npx supabase test db
```

Vitest covers critical pure business rules. Playwright checks public discovery and a phone viewport. Supabase pgTAP tests require Docker and a started local Supabase stack. The current end-to-end suite does not yet automate authenticated bookings or simultaneous reservation races.

## Project structure

| Path | Responsibility |
| --- | --- |
| `app/` | Public pages, customer/admin dashboards, and REST Route Handlers. |
| `components/` | Booking, catalog, and operations UI. |
| `lib/supabase/` | Supabase browser and cookie-based server clients. |
| `lib/data/` | Server-side catalog queries. |
| `lib/domain/` | Reusable business rules. |
| `supabase/migrations/` | PostgreSQL schema, RLS, storage policy, and transaction functions. |
| `supabase/seed.sql` | Idempotent example cafe/catalog data. |
| `supabase/tests/` | Database integration tests. |
| `scripts/seed-users.ts` | Explicitly opt-in local demo Auth user seeder. |

## Important implementation notes

- Reservation allocation uses a PostgreSQL transaction and a per-room advisory lock. It checks opening hours, closures, capacity, buffer time, maintenance, active allocations, and expired holds at commit time.
- Customers see available table codes such as `A1` and `A2`, select the tables for their party, and see the chosen codes in their confirmation and dashboard. Admins define which tables may be joined; the booking function rejects invalid combinations and rechecks all selected tables under the same room lock.
- Public cafe/catalog data is readable without a session. Private records are subject to RLS and ownership or cafe membership checks.
- Payment amounts are calculated on the server. Payments are not marked paid by a browser redirect. Midtrans payment status requires a valid webhook.
- Refund completion is not simulated. Staff must process the refund with the provider or approved manual process, then record its reference and status.
- Realtime subscriptions are scoped to authenticated operational views. Do not expose customer records through public subscriptions.
- Cafe media upload uses Supabase Storage bucket `cafe-media`; its policies are created by migration 004.
- In-app notifications exist. Email and WhatsApp delivery need provider integrations and credentials.
