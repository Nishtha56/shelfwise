# ShelfWise

A stock and expiry tracker that helps small shops see what is running out, what is expiring and why stock changed.

## Features

- Accounts with separate data for each shop
- Bulk upload of products from Excel or CSV, with a check of every row first
- Product management with search, filters, sorting and pagination
- Settings page where each shop adds and deletes its own product categories
- Stock in and out with a permanent history
- Protection against selling more than is in stock
- Billing with a cart, cash or UPI payment, change calculation and printable saved bills that show the shop’s GST number
- Profile with picture, username, phone, GST number and password change
- Draft bills: put a cart aside, then open it again from the Bills page. A draft holds no stock and uses the current price
- Bill history with search by customer name, phone, email or bill number, and filters for date, price range and payment method, and cash and UPI totals for the bills shown. Click a total to see only those bills
- Discount percent per product, applied in billing and shown on the bill
- Optional customer name, phone and email on each bill
- Send a bill on WhatsApp or by email
- Stock reduces automatically when a bill is saved; expired items cannot be billed
- Dashboard with total earned, profit, today’s sales, stock value, low stock and expiry
- Charts for sales by day, earnings by category, top products and stock value by category, over 7, 30 or 90 days

## Technologies

MongoDB, Express, React, Node.js, Mongoose, Zod, TanStack Query, Tailwind CSS, Three.js, Vitest

## Architecture

In production, Express serves both the API and the built React app.

```mermaid
flowchart LR
  U[Browser: React app] -->|HTTPS, JSON, httpOnly cookie| E[Express: helmet, rate limit]
  E --> R[Routes: auth and validation] --> C[Controllers] --> S[Services] --> M[Mongoose models] --> DB[(MongoDB Atlas)]
```

| Layer | Responsibility |
|---|---|
| Route | Connects URL, auth, validation and controller |
| Controller | Calls a service and sends the response |
| Service | Business rules and database access |
| Model | Fields, constraints and indexes |

## Setup

Requirements: Node.js 22.22 or newer, and a MongoDB Atlas database.

```bash
npm ci
npm ci --prefix server
npm ci --prefix client
cp server/.env.example server/.env
```

Fill in `server/.env`:

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Signs login tokens, at least 32 random characters |
| `PORT` | API port, 5000 by default |
| `SMTP_USER`, `SMTP_PASS` | Optional: mail account for emailing bills. Gmail needs an app password |
| `SMTP_HOST`, `SMTP_PORT` | Optional: Gmail by default |

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Run

```bash
npm run seed --prefix server   # optional demo data
npm run dev                    # http://localhost:5173
npm run dev:local              # same, with a database on your PC (no Atlas)
npm test
```

The seed script creates `demo@shelfwise.test` with password `demo-pass-123`, and replaces only that account's data.

## API

All routes start with `/api`. All except register, login, logout and health need a login.

| Method | Route | Purpose |
|---|---|---|
| POST | `/auth/register` | Create an account and log in |
| POST | `/auth/login` | Log in with email or username |
| POST | `/auth/logout` | Log out |
| GET | `/auth/me` | Current user |
| PATCH | `/profile` | Edit details; a new email needs the current password |
| POST | `/profile/password` | Change password and log out other devices |
| PUT, DELETE | `/profile/picture` | Set or remove the picture |
| GET | `/products` | List: `search`, `category`, `status`, `sort`, `page`, `limit` |
| POST | `/products` | Create, with optional opening stock |
| POST | `/products/bulk` | Create up to 500 products, all or none |
| GET | `/products/:id` | One product |
| PATCH | `/products/:id` | Edit details, not quantity |
| DELETE | `/products/:id` | Archive |
| GET, POST | `/categories` | List with product counts, or add one |
| DELETE | `/categories/:name` | Delete; its products move to Other |
| POST | `/movements` | Record stock in or out |
| GET | `/products/:id/movements` | Product history |
| GET | `/dashboard/summary` | Dashboard numbers: `since` sets the start of today |
| GET | `/dashboard/sales` | Earnings, profit and chart data: `days` (7, 30, 90), `timezone` |
| POST | `/bills` | Sell a cart for cash or UPI and save the bill |
| GET | `/bills` | Bill history: `search`, `from`, `before`, `minPaise`, `maxPaise`, `paymentMethod`, `page`, `limit` |
| GET | `/bills/:id` | One bill |
| POST | `/bills/:id/email` | Email a bill to a customer |
| GET, POST | `/drafts` | List draft bills, or save the cart as one (`draftId` replaces that draft) |
| DELETE | `/drafts/:id` | Delete a draft |
| GET | `/health` | Server check |

## Testing

`npm test` runs API tests against a temporary MongoDB replica set. The first run downloads MongoDB (about 600 MB), which can exceed the test timeout; run it again once the download finishes.

Result on 26 December 2026: 47 of 47 tests passed.

## Screenshots

Taken with the seeded demo data.

![Login page with a 3D stockroom](docs/screenshots/login.png)

| Dashboard | Product list |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Product list](docs/screenshots/product-list.png) |

| Product details | Overselling blocked |
|---|---|
| ![Product details](docs/screenshots/product-details.png) | ![Oversell error](docs/screenshots/oversell-error.png) |

| Discounts | Profile |
|---|---|
| ![Discounts](docs/screenshots/discounts.png) | ![Profile](docs/screenshots/profile.png) |

| Billing | Saved bill |
|---|---|
| ![Billing](docs/screenshots/billing.png) | ![Bill](docs/screenshots/bill.png) |

| Bill history |
|---|
| ![Bill history](docs/screenshots/bills.png) |

| Mobile billing | Mobile bills |
|---|---|
| ![Mobile billing](docs/screenshots/mobile-billing.png) | ![Mobile bills](docs/screenshots/mobile-bills.png) |

| Mobile dashboard | Mobile list | Mobile details |
|---|---|---|
| ![Mobile dashboard](docs/screenshots/mobile-dashboard.png) | ![Mobile list](docs/screenshots/mobile-products.png) | ![Mobile details](docs/screenshots/mobile-details.png) |

## AI development experience

The first version of this code was written by Code0 (CodeZero). See `docs/code0-log.md`.

To be completed with 3 to 5 tasks: how Code0 helped, what I verified myself, and the outcome.

## Known limitations

- One expiry date per product, so batches are not tracked separately.
- Stock uses whole numbers only.
- Deleting a category also moves its past sales to Other in the charts.
- One user per shop, with no staff roles.
- No "forgot password" by email, and no email verification.
- A copied login token works until it expires or the password is changed, even after logout.
- Stock value uses the current cost price.
- Bills saved before cost was recorded use the current cost price for profit.
- Manual "Stock out" entries are not counted as sales.
- WhatsApp opens with the bill filled in, and the shopkeeper presses send.
- UPI is recorded, not checked: the shopkeeper confirms the money arrived.
- Billing has no card payments, GST or whole-bill discounts, and a saved bill cannot be cancelled or refunded.
- Expiry days change at midnight UTC (5:30 am in India).

## Future improvements

Online payments, bill returns, GST, barcode scanning, staff roles, batch-wise expiry, a 7-day stock chart and CSV export.
