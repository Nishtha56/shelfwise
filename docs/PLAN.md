# ShelfWise: MERN Project Plan

**ShelfWise** is a stock and expiry tracker for small shops. This file covers what to build, how it is designed, the order to build it in, how to test it, how to document Code0 usage, and what to submit.

> To use a different idea, keep sections 5 to 15 as the structure and change the models, endpoints and screens.

## Contents

1. [How the plan covers the task](#1-how-the-plan-covers-the-task)
2. [Problem and users](#2-problem-and-users)
3. [Features and scope](#3-features-and-scope)
4. [User workflows](#4-user-workflows)
5. [Technology stack](#5-technology-stack)
6. [System architecture](#6-system-architecture)
7. [Database design](#7-database-design)
8. [API design](#8-api-design)
9. [Folder structure](#9-folder-structure)
10. [Key backend code](#10-key-backend-code)
11. [Frontend plan](#11-frontend-plan)
12. [Build steps](#12-build-steps)
13. [Testing and debugging](#13-testing-and-debugging)
14. [Using and documenting Code0](#14-using-and-documenting-code0)
15. [Deployment](#15-deployment)
16. [README template](#16-readme-template)
17. [Known limitations](#17-known-limitations)
18. [Questions you should be able to answer](#18-questions-you-should-be-able-to-answer)
19. [Submission checklist](#19-submission-checklist)

---

## 1. How the plan covers the task

| Evaluation area | Weight | What earns it here | Section |
|---|---|---|---|
| Technical skills and implementation | 25% | Full MERN app with auth, transactions and aggregation | 6, 7, 8, 10 |
| Code quality and maintainability | 20% | Layered backend, one error format, ESLint, small commits | 9, 10 |
| Problem-solving | 15% | Preventing overselling, keeping an auditable stock history | 7, 10 |
| AI tool usage | 15% | Five Code0 activities, each with your own verification | 14 |
| Functionality and testing | 10% | Automated API tests and a manual test checklist | 13 |
| Repository and documentation | 10% | Public repo, full README, screenshots, demo | 16, 19 |
| Independent understanding | 5% | You can explain each design decision | 18 |

## 2. Problem and users

Small shops often track stock in a notebook or from memory. This causes three problems:

- Items run out before anyone notices.
- Products expire on the shelf.
- When the count is wrong, nobody can tell why.

**User:** the owner of a small shop.

**Solution:** each product has a live quantity, and every change to it is recorded with a reason. The dashboard shows what needs attention today.

## 3. Features and scope

### Must have

- Register, log in and log out. Each user sees only their own shop's data.
- Add, edit, view and archive products.
- Record stock coming in and going out, with a reason.
- Block any sale larger than the available stock.
- Show the full stock history of each product.
- Dashboard with total products, stock value, low stock, expired and expiring within 30 days.
- Search, category filter, status filter, sorting and pagination.

### Add only if the must-haves are finished and tested

- Chart of stock in and out over the last 7 days.
- CSV export of products.

### Out of scope

Billing, GST, barcode scanning, multiple staff roles and batch-wise expiry. List these as future work, so it is clear they were left out on purpose.

## 4. User workflows

1. **First use:** register → empty dashboard → "Add your first product" → enter details and opening stock → product appears in the list.
2. **Sale:** open product → "Stock out" → reason `sale`, quantity 3 → quantity drops and a history row appears.
3. **Sale larger than stock:** try to sell 10 when 4 remain → the form shows "Only 4 pcs in stock" and nothing changes.
4. **Restock:** dashboard → "Low stock" card → filtered list → "Stock in" → reason `purchase` → item leaves the low-stock list.
5. **Expiry:** dashboard → "Expired" card → "Stock out" with reason `expired`.
6. **Count correction:** shelf count differs from the app → "Stock in" or "Stock out" with reason `correction` and a note.

## 5. Technology stack

| Layer | Choice | Why |
|---|---|---|
| Database | MongoDB Atlas with Mongoose 9 | Atlas clusters are replica sets, which transactions require |
| API | Node.js 22.22+ (or 24), Express 5 | Express 5 passes errors from async handlers to the error handler |
| Validation | Zod | Readable schemas with a message per field |
| Auth | `jsonwebtoken`, `bcryptjs`, httpOnly cookie | Page JavaScript cannot read the token |
| Security | `helmet`, `express-rate-limit` | Safe headers and limits on login attempts |
| Frontend | React 19 with Vite | Fast setup and builds |
| Routing | React Router | Protected pages and URL-based filters |
| Server data | TanStack Query | Caching, loading and error states, refresh after changes |
| Forms | React Hook Form with Zod | Field-level validation |
| Styling | Tailwind CSS 4 | Consistent, responsive UI |
| Tests | Vitest, Supertest, `mongodb-memory-server` | API tests against a real temporary MongoDB |

The project uses JavaScript with ES modules (`"type": "module"`).

## 6. System architecture

### Overview

```mermaid
flowchart LR
  U[Browser: React app] -->|HTTPS, JSON, httpOnly cookie| E[Express server]
  subgraph E1[Express server]
    E --> MW[Middleware: helmet, JSON, cookies, rate limit]
    MW --> R[Routes: auth check and validation]
    R --> C[Controllers: HTTP only]
    C --> S[Services: business rules]
    S --> M[Mongoose models]
  end
  M --> DB[(MongoDB Atlas)]
```

In production, Express also serves the built React files. The app and API share one address, so there is one deployment, no CORS setup and no cross-site cookie problem. In development, Vite forwards `/api` requests to Express.

### What each layer does

| Layer | Responsibility | Must not do |
|---|---|---|
| Route | Connect URL, auth, validation and controller | Contain logic |
| Controller | Read the validated request, call a service, send the response | Query the database |
| Service | Apply business rules and use models | Use `req` or `res` |
| Model | Define fields, constraints and indexes | Know about HTTP |

### Request flow: recording a sale

```mermaid
sequenceDiagram
  participant B as React
  participant A as Express
  participant S as Movement service
  participant D as MongoDB
  B->>A: POST /api/movements (OUT, sale, 3)
  A->>A: Check cookie, validate body
  A->>S: recordMovement(userId, data)
  S->>D: Start transaction
  S->>D: Reduce quantity only if quantity >= 3
  alt Enough stock
    S->>D: Insert movement and commit
    A-->>B: 201 product and movement
    B->>B: Refresh product, history, dashboard
  else Not enough stock
    S->>D: Abort
    A-->>B: 409 INSUFFICIENT_STOCK
    B->>B: Show message in the form
  end
```

## 7. Database design

```mermaid
erDiagram
  USER ||--o{ PRODUCT : owns
  USER ||--o{ STOCK_MOVEMENT : owns
  PRODUCT ||--o{ STOCK_MOVEMENT : has
```

### User

| Field | Type | Rules |
|---|---|---|
| `name` | String | Required, 2 to 60 characters |
| `shopName` | String | Required, up to 80 characters |
| `email` | String | Required, unique, stored in lowercase |
| `passwordHash` | String | Required, `select: false` so queries omit it by default |

### Product

| Field | Type | Rules |
|---|---|---|
| `owner` | ObjectId | Required, references User |
| `name` | String | Required, up to 100 characters |
| `sku` | String | Required, uppercase, unique per owner |
| `category`, `unit` | String | From a fixed list |
| `costPaise`, `sellPaise` | Integer | 0 or more |
| `quantity` | Integer | 0 or more, changed only by stock movements |
| `reorderLevel` | Integer | 0 or more, default 5 |
| `expiryDate` | Date | Optional |
| `isArchived` | Boolean | Default false |

Indexes: `{ owner, sku }` unique, and `{ owner, isArchived, name }`.

### StockMovement

| Field | Type | Rules |
|---|---|---|
| `owner`, `product` | ObjectId | Required |
| `type` | String | `IN` or `OUT` |
| `reason` | String | IN: opening, purchase, customer-return, correction. OUT: sale, damaged, expired, correction |
| `quantity` | Integer | 1 or more |
| `quantityAfter` | Integer | Stock after this movement |
| `note` | String | Optional, up to 200 characters |

Indexes: `{ owner, createdAt }` and `{ product, createdAt }`.

### Design decisions

- **Money is stored in paise.** ₹45.50 is saved as `4550`, which avoids decimal rounding errors. The UI converts it with `Math.round(rupees * 100)`.
- **Movements are never edited or deleted.** Mistakes are fixed with a `correction` entry, so the history stays reliable.
- **Quantity is stored on the product and in the history.** The product copy makes lists fast, and a transaction keeps the two in step.
- **Products are archived, not deleted.** Their history remains valid. An archived product keeps its SKU.

## 8. API design

All routes start with `/api`. Every route except register, login and health needs a login.

| Method | Route | Purpose | Success | Main errors |
|---|---|---|---|---|
| POST | `/auth/register` | Create account and log in | 201 | 400, 409 |
| POST | `/auth/login` | Log in | 200 | 400, 401, 429 |
| POST | `/auth/logout` | Clear cookie | 204 | none |
| GET | `/auth/me` | Current user | 200 | 401 |
| GET | `/products` | List with filters | 200 | 400 |
| POST | `/products` | Create, with optional opening stock | 201 | 400, 409 |
| GET | `/products/:id` | One product | 200 | 404 |
| PATCH | `/products/:id` | Edit details, not quantity | 200 | 400, 404, 409 |
| DELETE | `/products/:id` | Archive | 204 | 404 |
| POST | `/movements` | Record stock in or out | 201 | 400, 404, 409 |
| GET | `/products/:id/movements` | Product history | 200 | 404 |
| GET | `/dashboard/summary` | Dashboard numbers | 200 | 401 |
| GET | `/health` | Server check | 200 | none |

**Product list filters:** `?search=milk&category=dairy&status=low&sort=name&page=1&limit=20`
Status values are `all`, `low`, `expiring` and `expired`. Limit is at most 50.

### Response formats

```json
{ "data": [], "meta": { "page": 1, "limit": 20, "total": 57 } }
```

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Check the highlighted fields",
    "details": [{ "field": "quantity", "message": "Too small: expected number to be >0" }]
  }
}
```

### Status codes

| Code | Used when |
|---|---|
| 400 | Input is invalid |
| 401 | Not logged in, or wrong email or password |
| 404 | Record is missing or belongs to another user |
| 409 | Duplicate email or SKU, or not enough stock |
| 429 | Too many login attempts |
| 500 | Unexpected error; details go to the server log only |

Another user's product returns 404 rather than 403, so the API does not reveal that it exists.

## 9. Folder structure

```text
shelfwise/
├── package.json              # scripts that run both apps
├── README.md
├── .gitignore                # node_modules, dist, .env, coverage
├── docs/
│   ├── PLAN.md               # this file
│   ├── code0-log.md          # notes written while using Code0
│   └── screenshots/
├── server/
│   ├── .env.example
│   ├── src/
│   │   ├── server.js         # connect database, then listen
│   │   ├── app.js            # Express setup, exported for tests
│   │   ├── config/           # env.js, db.js
│   │   ├── models/           # user, product, movement
│   │   ├── schemas/          # Zod schemas
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── middleware/       # requireAuth, validate, errorHandler
│   │   ├── utils/            # ApiError.js
│   │   └── seed.js           # demo user and products
│   └── tests/
└── client/
    ├── vite.config.js
    └── src/
        ├── main.jsx
        ├── App.jsx           # routes
        ├── api/              # client.js and one file per resource
        ├── components/       # Button, Field, Modal, EmptyState, ErrorState
        ├── features/         # auth, products, movements, dashboard
        └── utils/            # money.js, date.js
```

## 10. Key backend code

These are the parts that are easiest to get wrong. Type them in yourself and make sure you can explain each one.

> **Tested:** validation, error handling and the service's branching, with the database stubbed.
> **Not tested:** the transaction and the dashboard aggregation against a live MongoDB. The test in section 13 covers the transaction. Add one for the dashboard too.

### `utils/ApiError.js`

```js
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
```

### `middleware/validate.js`

```js
import { ApiError } from '../utils/ApiError.js';

// Express 5 makes req.query read-only, so parsed values go on req.validated.
export const validate = (schemas) => (req, res, next) => {
  req.validated = {};
  for (const part of Object.keys(schemas)) {
    const result = schemas[part].safeParse(req[part]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      }));
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Check the highlighted fields', details));
    }
    req.validated[part] = result.data;
  }
  next();
};
```

### `middleware/errorHandler.js`

```js
import { ApiError } from '../utils/ApiError.js';

export const notFound = (req, res, next) =>
  next(new ApiError(404, 'NOT_FOUND', `No route for ${req.method} ${req.originalUrl}`));

// Express identifies an error handler by its four arguments, so keep `next`.
export const errorHandler = (err, req, res, next) => {
  let e = err;
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {}).filter((k) => k !== 'owner').join(', ');
    e = new ApiError(409, 'DUPLICATE', `That ${field} is already in use`);
  } else if (err.type === 'entity.parse.failed') {
    e = new ApiError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  if (!(e instanceof ApiError)) {
    console.error(err);
    e = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong');
  }
  res.status(e.status).json({ error: { code: e.code, message: e.message, details: e.details } });
};
```

### `models/product.model.js`

```js
import mongoose from 'mongoose';

export const CATEGORIES = ['grocery', 'dairy', 'snacks', 'beverages', 'household', 'personal-care', 'other'];
export const UNITS = ['pcs', 'kg', 'litre', 'pack', 'box'];

const productSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 30 },
    category: { type: String, enum: CATEGORIES, default: 'other' },
    unit: { type: String, enum: UNITS, default: 'pcs' },
    costPaise: { type: Number, required: true, min: 0 },
    sellPaise: { type: Number, required: true, min: 0 },
    quantity: { type: Number, default: 0, min: 0 },
    reorderLevel: { type: Number, default: 5, min: 0 },
    expiryDate: { type: Date, default: null },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

productSchema.index({ owner: 1, sku: 1 }, { unique: true });
productSchema.index({ owner: 1, isArchived: 1, name: 1 });

export const Product = mongoose.model('Product', productSchema);
```

### `models/movement.model.js`

```js
import mongoose from 'mongoose';

export const REASONS = {
  IN: ['opening', 'purchase', 'customer-return', 'correction'],
  OUT: ['sale', 'damaged', 'expired', 'correction'],
};

const movementSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    type: { type: String, enum: ['IN', 'OUT'], required: true },
    reason: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    quantityAfter: { type: Number, required: true, min: 0 },
    note: { type: String, trim: true, maxlength: 200 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

movementSchema.index({ owner: 1, createdAt: -1 });
movementSchema.index({ product: 1, createdAt: -1 });

export const StockMovement = mongoose.model('StockMovement', movementSchema);
```

### `schemas/movement.schema.js`

```js
import { z } from 'zod';
import { REASONS } from '../models/movement.model.js';

export const createMovementSchema = z
  .object({
    productId: z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid product id'),
    type: z.enum(['IN', 'OUT']),
    reason: z.string(),
    quantity: z.number().int().positive().max(100000),
    note: z.string().trim().max(200).optional(),
  })
  .refine((m) => REASONS[m.type].includes(m.reason), {
    path: ['reason'],
    message: 'Reason does not match the movement type',
  });
```

### `services/movement.service.js`

This is the core of the app. Reading the quantity first and saving it afterwards would let two sales at the same moment both succeed. Here MongoDB checks and changes the stock in a single step.

```js
import mongoose from 'mongoose';
import { Product } from '../models/product.model.js';
import { StockMovement } from '../models/movement.model.js';
import { ApiError } from '../utils/ApiError.js';

export async function recordMovement(ownerId, { productId, type, reason, quantity, note }) {
  const delta = type === 'IN' ? quantity : -quantity;

  return mongoose.connection.transaction(async (session) => {
    const filter = { _id: productId, owner: ownerId, isArchived: false };
    // The stock check is part of the update filter, so check and write are one atomic step.
    if (type === 'OUT') filter.quantity = { $gte: quantity };

    const product = await Product.findOneAndUpdate(
      filter,
      { $inc: { quantity: delta } },
      { returnDocument: 'after', session }
    );

    if (!product) {
      const current = await Product.findOne({ _id: productId, owner: ownerId, isArchived: false }).session(session);
      if (!current) throw new ApiError(404, 'NOT_FOUND', 'Product not found');
      throw new ApiError(409, 'INSUFFICIENT_STOCK', `Only ${current.quantity} ${current.unit} in stock`);
    }

    const [movement] = await StockMovement.create(
      [{ owner: ownerId, product: productId, type, reason, quantity, note, quantityAfter: product.quantity }],
      { session }
    );
    return { product, movement };
  });
}
```

### `services/dashboard.service.js`

```js
import mongoose from 'mongoose';
import { Product } from '../models/product.model.js';

const DAY = 24 * 60 * 60 * 1000;

export async function getSummary(ownerId, now = new Date()) {
  // An item is usable through its expiry date, so compare against the start of today (UTC).
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const soon = new Date(today.getTime() + 30 * DAY);
  const countIf = (cond) => ({ $sum: { $cond: [cond, 1, 0] } });

  const [summary] = await Product.aggregate([
    // aggregate() does not cast strings to ObjectId the way find() does.
    { $match: { owner: new mongoose.Types.ObjectId(ownerId), isArchived: false } },
    {
      $group: {
        _id: null,
        totalProducts: { $sum: 1 },
        stockValuePaise: { $sum: { $multiply: ['$quantity', '$costPaise'] } },
        lowStock: countIf({ $lte: ['$quantity', '$reorderLevel'] }),
        expired: countIf({
          $and: [{ $ne: ['$expiryDate', null] }, { $gt: ['$quantity', 0] }, { $lt: ['$expiryDate', today] }],
        }),
        expiringSoon: countIf({
          $and: [{ $gt: ['$quantity', 0] }, { $gte: ['$expiryDate', today] }, { $lte: ['$expiryDate', soon] }],
        }),
      },
    },
    { $project: { _id: 0 } },
  ]);

  return summary ?? { totalProducts: 0, stockValuePaise: 0, lowStock: 0, expired: 0, expiringSoon: 0 };
}
```

### Rules for the remaining backend code

- **Ownership:** every query includes `owner: req.user.id`. Never accept `owner` from the request body.
- **Product creation:** save the product and its `opening` movement in one transaction. Skip the movement if opening stock is 0.
- **Product update:** the PATCH schema leaves out `quantity`. Use `z.strictObject` so sending it returns 400.
- **Search:** escape special characters before building a regular expression from user input.
- **Login errors:** return the same "Incorrect email or password" for both cases.
- **Cookie:** `httpOnly: true`, `sameSite: 'strict'`, `secure` in production, 7-day expiry.
- **Passwords:** 8 to 72 characters, hashed with bcrypt at cost 12. bcrypt reads only the first 72 bytes.
- **Behind a hosting proxy:** set `app.set('trust proxy', 1)` so rate limiting sees the real visitor address.
- **Middleware order:** API routes → API 404 → React files → error handler. In Express 5 the React fallback route is `/{*splat}`, not `*`.
- **Startup:** check environment variables with Zod and stop with a clear message if one is missing.

## 11. Frontend plan

### Pages

| Route | Page | Contents |
|---|---|---|
| `/login`, `/register` | Auth | Form, field errors, link to the other page |
| `/` | Dashboard | Summary cards that link to filtered lists |
| `/products` | Products | Search, filters, table, pagination |
| `/products/new`, `/products/:id/edit` | Product form | One shared form component |
| `/products/:id` | Product details | Details, Stock in, Stock out, history |
| `*` | Not found | Link to the dashboard |

### Every data screen needs four states

1. **Loading:** skeleton or spinner.
2. **Error:** a clear message and a Retry button.
3. **Empty:** what to do next, such as "Add your first product".
4. **Data:** the normal view.

### Implementation rules

- Use one `api/client.js` for all requests. It converts API errors into one error shape.
- On a 401, clear the cached user and go to `/login`. Skip this for the login request itself.
- Keep search, filters and page number in the URL, so refresh and Back work.
- Wait about 300 ms after typing before searching.
- After a stock movement, refresh the product, its history, the product list and the dashboard.
- Disable the submit button while saving, to prevent double entries.
- Show API `details` beside the matching form fields.
- Give every input a label, make the app usable by keyboard, and check it at 375 px width.
- Do not show low stock by colour alone. Add the text "Low".

## 12. Build steps

The schedule assumes 3 to 4 hours a day for 6 days. If your deadline is shorter, drop the optional features first and keep the testing and documentation time.

### Before you start

- Install Node.js 22.22 or newer, Git and VS Code 1.90 or newer.
- Create a free MongoDB Atlas cluster. Add a database user and allow your IP address.
- Install Code0 and sign in (section 14).
- Create a public GitHub repository named `shelfwise`.

### Day 1: Setup and authentication

```bash
mkdir shelfwise && cd shelfwise
git init
npm init -y
npm install -D concurrently

mkdir server && cd server
npm init -y
npm pkg set type=module
npm install express mongoose zod jsonwebtoken bcryptjs cookie-parser helmet express-rate-limit dotenv
npm install -D vitest supertest mongodb-memory-server eslint
cd ..

npm create vite@latest client -- --template react
cd client
npm install
npm install react-router @tanstack/react-query react-hook-form @hookform/resolvers zod
npm install tailwindcss @tailwindcss/vite
```

Then:

1. Add `.gitignore` **before the first commit**, so `.env` is never committed.
2. Create `server/.env`, and `server/.env.example` with the same names and no real values:

   ```env
   NODE_ENV=development
   PORT=5000
   MONGODB_URI=mongodb+srv://USER:PASSWORD@CLUSTER/shelfwise
   JWT_SECRET=replace-with-a-long-random-value
   ```

   Generate the secret with:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

3. Configure Vite in `client/vite.config.js`:

   ```js
   import { defineConfig } from 'vite';
   import react from '@vitejs/plugin-react';
   import tailwindcss from '@tailwindcss/vite';

   export default defineConfig({
     plugins: [react(), tailwindcss()],
     server: { proxy: { '/api': 'http://localhost:5000' } },
   });
   ```

   Replace the contents of `client/src/index.css` with `@import "tailwindcss";`.

4. Add scripts to the root `package.json`:

   ```json
   {
     "scripts": {
       "dev": "concurrently \"npm run dev --prefix server\" \"npm run dev --prefix client\"",
       "build": "npm ci --include=dev --prefix client && npm run build --prefix client && npm ci --prefix server",
       "start": "npm start --prefix server",
       "test": "npm test --prefix server"
     }
   }
   ```

   And to `server/package.json`:

   ```json
   {
     "scripts": {
       "dev": "node --watch src/server.js",
       "start": "node src/server.js",
       "seed": "node src/seed.js",
       "test": "vitest run"
     }
   }
   ```

5. Build `env.js`, `db.js`, `app.js`, `server.js`, the error handler and `/api/health`.
6. Build the User model, auth routes and `requireAuth`.

**Done when:** you can register, log in, call `/api/auth/me` and log out using an API client such as Postman.

### Day 2: Products and stock API

1. Product model, schemas, service, controller and routes.
2. Movement model and `recordMovement`.
3. Filters, sorting, pagination and product history.
4. Dashboard summary.
5. Seed script with one demo user and about 15 products, including low-stock, expired and expiring items.

**Done when:** every endpoint in section 8 works, and overselling returns 409.

### Day 3: Frontend foundation

1. Router, query client, API client and layout.
2. Login, register and protected routes.
3. Product list with search, filters and pagination.
4. Shared product form for add and edit.

**Done when:** a new user can register and manage products in the browser.

### Day 4: Stock screens and dashboard

1. Product details page with history.
2. Stock in and stock out form.
3. Dashboard cards linking to filtered lists.
4. Loading, error and empty states on every screen.
5. Mobile layout and keyboard check.

**Done when:** all six workflows in section 4 work.

### Day 5: Testing, fixing and deployment

1. Write the automated tests and complete the manual checklist in section 13.
2. Fix bugs and record them in the bug log.
3. Deploy and repeat the main workflows on the live site.

### Day 6: Documentation and submission

1. Take screenshots and record a 2 to 3 minute demo.
2. Complete the README and Code0 section from your log.
3. Clone the repo into a new folder and follow your own README from the start.
4. Practise the questions in section 18, then submit.

### Git habits

Commit after each working step so the history shows how the project grew:

```text
feat(auth): add register and login endpoints
feat(stock): record movements in a transaction
test(stock): cover concurrent sales
fix(products): escape special characters in search
docs: add setup steps and screenshots
```

## 13. Testing and debugging

### Automated API tests

| Area | Cases |
|---|---|
| Auth | Register, duplicate email, wrong password, protected route without cookie |
| Products | Create, duplicate SKU, same SKU for another user, edit, archive, `quantity` rejected in PATCH |
| Ownership | User B cannot read, edit, archive or move stock on User A's product (404) |
| Movements | Stock in, stock out, too much stock out, wrong reason, zero, negative and decimal quantity |
| Concurrency | 10 sales at once with 5 in stock |
| Dashboard | Counts and value match known test data, empty shop returns zeros |

Save this as `server/tests/movement.test.js`. It uses a temporary replica set because transactions do not work on a standalone MongoDB.

```js
import { afterAll, beforeAll, expect, test } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Product } from '../src/models/product.model.js';
import { StockMovement } from '../src/models/movement.model.js';
import { recordMovement } from '../src/services/movement.service.js';

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([Product.init(), StockMovement.init()]);
}, 120_000); // The first run downloads MongoDB.

afterAll(async () => {
  await mongoose.disconnect();
  await replSet?.stop();
});

test('concurrent sales never oversell', async () => {
  const owner = new mongoose.Types.ObjectId().toString();
  const product = await Product.create({
    owner, name: 'Milk', sku: 'MILK-1', costPaise: 5000, sellPaise: 6000, quantity: 5,
  });

  const sale = { productId: product.id, type: 'OUT', reason: 'sale', quantity: 1 };
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, () => recordMovement(owner, sale))
  );

  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
  expect((await Product.findById(product.id)).quantity).toBe(0);
  expect(await StockMovement.countDocuments({ product: product.id })).toBe(5);
});
```

### Manual checklist

- [ ] Complete all six workflows from section 4.
- [ ] Refresh on `/products/:id`; the page still loads on the live site.
- [ ] Log out, press Back; private data does not reload.
- [ ] Stop the server; the UI shows an error and Retry works after restart.
- [ ] Double-click Save on a stock form; only one movement is created.
- [ ] Search for `(` and `.*`; no error appears.
- [ ] Enter ₹45.50; it is still ₹45.50 after saving and reloading.
- [ ] Use the app at 375 px width and with the keyboard only.

### Verify the database

For one product, open Atlas and check that total `IN` minus total `OUT` equals `quantity`, and that the latest movement's `quantityAfter` matches it.

### Bug log

Record real bugs only. Two or three well-explained ones are enough.

| Bug | How to reproduce | Cause | Fix | Commit |
|---|---|---|---|---|
| | | | | |

## 14. Using and documenting Code0

Code0 is also called CodeZero. These details come from its [Marketplace page](https://marketplace.visualstudio.com/items?itemName=frigga.code0), checked on 25 December 2026.

### Setup

1. Install it from the Marketplace and open it from the Activity Bar.
2. Sign in to a Frigga account, verify your email and choose an organisation.
3. Add the `shelfwise` repository with **+** in the Files view.
4. Choose a chat provider: a free OpenRouter account, or a supported coding CLI you already use.

Free OpenRouter accounts have a daily request limit, and one turn can use several requests. Spread Code0 work over several days rather than leaving it to the end.

### Modes

| Mode | Behaviour | Use it for |
|---|---|---|
| Normal | You confirm each edit and command | Most of this project |
| Planned | No repository changes until you approve a plan | Larger features |
| Auto | Small, clear changes go ahead directly | Small refactors |
| Coffee | Runs an approved plan without stopping | Avoid here; you need to review each step |

### Five activities

| # | Task | Code0 feature | Example prompt | What to verify yourself |
|---|---|---|---|---|
| 1 | API creation | Planned mode | "Plan the product CRUD API using our route, controller and service layers. Every query must be limited to the logged-in owner. PATCH must reject quantity." | Read every query for `owner`. Try to access another user's product. |
| 2 | Database integration | Chat | "Review recordMovement for race conditions. What happens if two requests sell the last item?" | Run the concurrency test. Check the movement total in Atlas. |
| 3 | Component development | Normal mode | "Build StockMovementForm with React Hook Form. Show the reasons for the selected type, and show a 409 error in the form." | Test invalid values, overselling, double-click and mobile width. |
| 4 | Testing | Test Writer agent | "Suggest missing test cases for the movements API, including ownership and boundary values." | Break the code on purpose and confirm the test fails. |
| 5 | Debugging or refactoring | Bug Hunter agent, Code Graph | "Dashboard counts are zero, but products exist. Find the cause." | Reproduce the bug first, then confirm the fix and rerun all tests. |

Activity 5 is only an example. Use a real bug you meet. Code0's specialist agents report problems but do not edit code, so you or the main chat apply the fix.

### Log each activity as it happens

Copy this into `docs/code0-log.md`. Save a screenshot each time.

```markdown
### Activity 1: <title>

- **Date and mode:**
- **Goal:**
- **Prompt I used:**
- **What Code0 suggested:**
- **What I accepted, changed or rejected, and why:**
- **How I verified it:**
- **Final outcome:**
- **Commit:**
- **Screenshot:**
```

**Write only what really happened.** Evaluators can ask about any entry, and an honest "Code0 missed the owner check and I added it" is stronger than claiming everything worked first time. If you used other AI tools, including for this plan, mention them in the README too.

Never paste `.env` values, passwords or your database address into a chat.

## 15. Deployment

One web service, such as Render, is enough because Express serves the React build.

1. Push the repository to GitHub.
2. Create a Node web service from it.
3. Set the build command to `npm run build` and the start command to `npm start`.
4. Set `NODE_ENV=production`, `MONGODB_URI` and a **new** `JWT_SECRET`. Let the host set `PORT`.
5. Allow the host's outgoing IP addresses in Atlas. If they are not fixed, `0.0.0.0/0` works, but use a strong password and a database user limited to this database.
6. Check `/api/health`, then run all six workflows on the live site.
7. Seed a demo account containing sample data only.

Free hosting may pause when idle, making the first request slow. If yours does, say so beside the demo link.

## 16. README template

````markdown
# ShelfWise

A stock and expiry tracker that helps small shops see what is running out, what is expiring and why stock changed.

**Live demo:** <link>
**Demo video:** <link>
**Demo login:** <email> / <password>

## Features

- Secure accounts with separate data for each shop
- Product management with search, filters and pagination
- Stock in and out with a permanent history
- Protection against selling more than is in stock
- Dashboard for stock value, low stock and expiry

## Technologies

MongoDB, Express.js, React.js, Node.js, Mongoose, Zod, TanStack Query, Tailwind CSS, Vitest

## Architecture

<Diagram and layer table from the plan>

## Setup

Requirements: Node.js 22.22 or newer, and a MongoDB Atlas database.

```bash
git clone <repo-url>
cd shelfwise
npm install
npm install --prefix server
npm install --prefix client
cp server/.env.example server/.env
```

Fill in `server/.env`:

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | Database connection |
| `JWT_SECRET` | Signs login tokens |
| `PORT` | API port, 5000 by default |

## Run

```bash
npm run seed --prefix server   # optional demo data
npm run dev                    # http://localhost:5173
npm test
```

## API

<Endpoint table from the plan>

## Screenshots

<Dashboard, product list, product details, oversell error, mobile view>

## Testing

<What is tested, the actual test result, and bugs found and fixed>

## AI development experience

<How you used Code0 overall, what it did well and where it was wrong>

### Task 1: <title>

- **How Code0 helped:**
- **What I verified independently:**
- **Final outcome:**

<Repeat for 3 to 5 tasks>

## Known limitations

## Future improvements
````

## 17. Known limitations

Include the ones that still apply:

- Each product has one expiry date, so batches with different dates are not tracked separately.
- Stock uses whole numbers. Loose goods such as 1.5 kg are not supported.
- Each shop has one user, with no staff roles.
- There is no password reset or email verification.
- Logging out clears the cookie, but a copied token would work until it expires.
- Stock value uses the current cost price, not the price paid for each purchase.
- Expiry days change at midnight UTC, which is 5:30 am in India.

## 18. Questions you should be able to answer

**Why MongoDB?** The task requires it, and a product is a natural document. Movements are a separate collection because the history keeps growing.

**How do you prevent overselling?** The stock check is part of the update filter: `quantity: { $gte: requested }`. If two requests compete for the last item, only one can match.

**Then why use a transaction?** The update protects the quantity. The transaction ensures the quantity and its history entry are saved together or not at all.

**Why validate on both client and server?** The client gives fast feedback. The server protects the data, because anyone can call the API directly.

**Why an httpOnly cookie instead of localStorage?** Injected scripts cannot read it. `sameSite: 'strict'` reduces the risk of other sites sending requests as the user.

**Why separate controllers and services?** Business rules can be tested without HTTP, and each file has one job.

**How is one shop's data protected from another?** Every query includes the owner ID from the verified token, never from the request.

**What would you improve next?** Batch-wise expiry, because one date per product is the biggest gap for a real shop.

Before submitting, open any three files and explain them line by line without help.

## 19. Submission checklist

**Application**
- [ ] MongoDB, Express, React and Node are all used
- [ ] All six workflows work on the live site
- [ ] Validation and error messages work
- [ ] All tests pass

**Repository**
- [ ] The repository is public and opens in a private browser window
- [ ] No `.env`, password or key appears anywhere in the Git history
- [ ] A fresh clone works using only the README
- [ ] Unused code and debug logs are removed

**README**
- [ ] Project name and description
- [ ] Features and functionality
- [ ] Technologies used
- [ ] Application architecture
- [ ] Setup and installation
- [ ] Running instructions
- [ ] Screenshots or demo
- [ ] AI development experience with Code0
- [ ] 3 to 5 specific Code0 tasks, with help, verification and outcome
- [ ] Known limitations

**Send**
- [ ] GitHub repository link
- [ ] Live demo and video links
