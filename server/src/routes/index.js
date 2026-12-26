import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import * as auth from '../controllers/auth.controller.js';
import * as bill from '../controllers/bill.controller.js';
import * as category from '../controllers/category.controller.js';
import * as draft from '../controllers/draft.controller.js';
import * as product from '../controllers/product.controller.js';
import * as profile from '../controllers/profile.controller.js';
import * as stock from '../controllers/stock.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../schemas/auth.schema.js';
import { createBillSchema, emailBillSchema, listBillsSchema, salesSchema, summarySchema } from '../schemas/bill.schema.js';
import { createCategorySchema } from '../schemas/category.schema.js';
import { saveDraftSchema } from '../schemas/draft.schema.js';
import { createMovementSchema } from '../schemas/movement.schema.js';
import {
  bulkProductsSchema,
  createProductSchema,
  historySchema,
  listProductsSchema,
  updateProductSchema,
} from '../schemas/product.schema.js';
import { changePasswordSchema, pictureSchema, updateProfileSchema } from '../schemas/profile.schema.js';
import { ApiError } from '../utils/ApiError.js';

export function apiRouter() {
  const router = Router();
  // Created per app, so each test app starts with a fresh count.
  const tooMany = (req, res, next) => next(new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Too many attempts. Try again later'));
  const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    handler: tooMany,
  });
  // Every registration counts: each one costs a password hash and a database record.
  const registerLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, handler: tooMany });

  // Stops an account being used to send bulk mail.
  const emailLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, handler: tooMany });

  router.get('/health', (req, res) => res.json({ data: { status: 'ok' } }));

  router.post('/auth/register', registerLimit, validate({ body: registerSchema }), auth.register);
  router.post('/auth/login', loginLimit, validate({ body: loginSchema }), auth.login);
  router.post('/auth/logout', auth.logout);
  router.get('/auth/me', requireAuth, auth.me);

  // Limits guesses at the current password. Only failed requests count.
  const passwordLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, skipSuccessfulRequests: true, handler: tooMany });
  router.patch('/profile', requireAuth, passwordLimit, validate({ body: updateProfileSchema }), profile.update);
  router.post('/profile/password', requireAuth, passwordLimit, validate({ body: changePasswordSchema }), profile.changePassword);
  router.put('/profile/picture', requireAuth, validate({ body: pictureSchema }), profile.setPicture);
  router.delete('/profile/picture', requireAuth, profile.removePicture);

  // A malformed id is treated like a missing record. Runs after requireAuth, so logged-out requests get 401.
  const idFor = (name) => (req, res, next) =>
    /^[0-9a-f]{24}$/i.test(req.params.id) ? next() : next(new ApiError(404, 'NOT_FOUND', `${name} not found`));
  const checkId = idFor('Product');

  router.get('/products', requireAuth, validate({ query: listProductsSchema }), product.list);
  router.post('/products', requireAuth, validate({ body: createProductSchema }), product.create);
  router.post('/products/bulk', requireAuth, validate({ body: bulkProductsSchema }), product.createMany);
  router.get('/products/:id', requireAuth, checkId, product.get);
  router.patch('/products/:id', requireAuth, checkId, validate({ body: updateProductSchema }), product.update);
  router.delete('/products/:id', requireAuth, checkId, product.archive);
  router.get('/products/:id/movements', requireAuth, checkId, validate({ query: historySchema }), product.movements);

  router.get('/categories', requireAuth, category.list);
  router.post('/categories', requireAuth, validate({ body: createCategorySchema }), category.add);
  router.delete('/categories/:name', requireAuth, category.remove);

  router.post('/movements', requireAuth, validate({ body: createMovementSchema }), stock.createMovement);
  router.get('/dashboard/summary', requireAuth, validate({ query: summarySchema }), stock.summary);
  router.get('/dashboard/sales', requireAuth, validate({ query: salesSchema }), stock.sales);

  router.post('/bills', requireAuth, validate({ body: createBillSchema }), bill.create);
  router.get('/bills', requireAuth, validate({ query: listBillsSchema }), bill.list);
  router.get('/bills/:id', requireAuth, idFor('Bill'), bill.get);
  router.post('/bills/:id/email', requireAuth, emailLimit, idFor('Bill'), validate({ body: emailBillSchema }), bill.email);

  router.get('/drafts', requireAuth, draft.list);
  router.post('/drafts', requireAuth, validate({ body: saveDraftSchema }), draft.save);
  router.delete('/drafts/:id', requireAuth, idFor('Draft'), draft.remove);

  return router;
}
