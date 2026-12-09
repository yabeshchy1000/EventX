# EventX

An event booking platform. Customers browse events, book tickets, pay online with Stripe, get a QR ticket and review events they attended. Admins manage categories and events and see bookings and revenue.

## Features

**Customers**
- Register with email verification (6-digit code sent by Brevo) or sign in with Google
- Browse, search and filter events by category and date; switch to finished events
- Wishlist
- Book tickets (max 10 per event). Paid events hold the tickets for 30 minutes while the customer pays on Stripe Checkout
- Cancel a booking: unpaid ones release the tickets, paid ones are refunded automatically
- Digital ticket with a QR code (the booking reference)
- Rate and review an event after it has taken place (only customers with a paid booking, one review each)

**Admin**
- Dashboard: revenue, paid tickets sold, bookings by status, events, categories
- Create, edit and delete categories and events (with image upload)
- Bookings list with customer and payment details, filter by status

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Redux Toolkit, React Router, React Hook Form + Zod |
| Backend | Node.js, Express 5, TypeScript, TypeORM |
| Database | MySQL |
| Auth | JWT access token + rotating refresh token in an httpOnly cookie, Google sign-in, roles (customer, admin) |
| Payments | Stripe Checkout, webhooks, refunds |
| Email | Brevo transactional email API |
| Images | Cloudinary |
| Hosting | Vercel (frontend), Railway (backend + MySQL) |

## How payments work

1. The customer books. The server creates a `pending` booking, takes the tickets from the event and sets `expiresAt` (30 minutes).
2. The customer is sent to Stripe Checkout. The price always comes from the database, never from the browser.
3. When the payment succeeds, the booking becomes `confirmed`. This happens in three ways, all through one function (`settleBooking`) that asks Stripe what really happened: the Stripe webhook, the page the customer returns to, and a sweeper that runs every minute.
4. Unpaid bookings are cancelled when the time is up and the tickets go back to the event.
5. Cancelling a paid booking refunds it first and cancels it only if the refund succeeded. Refunds are idempotent, so a repeat never pays twice. A payment that arrives after the tickets were released is refunded automatically.

Prices are stored and charged in the currency set by `STRIPE_CURRENCY` (default `npr`).

## Project structure

```
client/   React app (Vite)
server/   Express API
  src/config/     env, database, Stripe, Cloudinary
  src/entities/   TypeORM entities (User, Event, Category, Booking, Review, ...)
  src/routes/     auth, events, bookings, payments (webhook), reviews, wishlist, admin
  src/services/   payments (settle, refund, sweeper), email verification
  src/scripts/    seed-admin, seed-events
```

## Run locally

Requirements: Node.js 20+, MySQL 8, accounts for Google OAuth, Brevo, Cloudinary and Stripe (test mode).

```bash
# 1. Server
cd server
cp .env.example .env        # fill in the values (see below)
npm install
npm run seed:admin          # creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD
npm run seed:events         # optional sample events
npm run dev                 # http://localhost:5000

# 2. Client (second terminal)
cd client
cp .env.example .env        # fill in the values
npm install
npm run dev                 # http://localhost:5173

# 3. Stripe webhook (third terminal)
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.expired --forward-to localhost:5000/api/payments/webhook
```

`stripe listen` prints a `whsec_...` secret. Put it in `STRIPE_WEBHOOK_SECRET`.

Test card: `4242 4242 4242 4242`, any future date, any CVC.

The tables are created automatically in development (`synchronize`).

## Environment variables

### server/.env

| Variable | Meaning |
| --- | --- |
| `PORT`, `NODE_ENV`, `CLIENT_URL` | Port, `development` or `production`, address of the frontend (no trailing slash) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `DB_SYNCHRONIZE` | `true` only for the very first production deploy, to create the tables. Remove it afterwards |
| `JWT_SECRET` | At least 32 random characters. Use a different one in production |
| `JWT_ACCESS_EXPIRES_IN_SECONDS`, `REFRESH_TOKEN_EXPIRES_IN_DAYS` | Token lifetimes |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Used only by `npm run seed:admin` |
| `GOOGLE_CLIENT_ID` | Google OAuth client |
| `BREVO_API_KEY`, `MAIL_FROM` | Brevo API key and a sender address verified in Brevo |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image upload |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CURRENCY` | Stripe key, webhook signing secret, currency (e.g. `npr`) |

### client/.env

| Variable | Meaning |
| --- | --- |
| `VITE_API_URL` | API address. Locally `http://localhost:5000/api`, on Vercel `/api` |
| `VITE_GOOGLE_CLIENT_ID` | Same Google client id |

## Deployment

- **Railway:** MySQL plus a service with root directory `server`. Set the variables above (`NODE_ENV=production`), health check path `/api/health`. Create the admin once with `seed:admin` pointed at the database.
- **Vercel:** root directory `client`, `VITE_API_URL=/api`. `client/vercel.json` forwards `/api/*` to the Railway backend, so the login cookie is first-party, and sends every other path to `index.html` for React Router.
- **Stripe:** add a webhook endpoint `https://<railway-domain>/api/payments/webhook` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.expired`, and put its signing secret in `STRIPE_WEBHOOK_SECRET`.
- **Google:** add the Vercel address to the authorized JavaScript origins.

## Security notes

- Passwords hashed with bcrypt; refresh tokens rotate and are stored hashed
- Role checks on the server for every admin and customer route; other people's bookings look like missing ones (404)
- Stripe webhook verifies the signature on the raw body, and the booking state is re-checked with Stripe instead of trusting the event
- Prices and amounts come from the database, never from the browser
- Customers never receive Stripe identifiers; responses list only the fields that are meant to be public
- Rate limits on login, booking, payment, cancel and review requests
- `helmet`, a single allowed CORS origin, validated input (Zod) on every write

## Known limits

- Payments run in Stripe **test mode**. Stripe accounts cannot currently be opened for Nepal, so real payments need a business in a supported country.
- Tables are created with TypeORM `synchronize` for the first deploy. A larger project should use migrations.
- The QR code holds the booking reference. A gate scanner app that checks it is not part of this project.