import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { Bill } from '../src/models/bill.model.js';
import { StockMovement } from '../src/models/movement.model.js';
import { Product } from '../src/models/product.model.js';
import { User } from '../src/models/user.model.js';
import { expiryWindow } from '../src/utils/dates.js';

let replSet;
let app;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([User.init(), Product.init(), StockMovement.init(), Bill.init()]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await replSet?.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany(), Product.deleteMany(), StockMovement.deleteMany(), Bill.deleteMany()]);
  app = createApp();
});

const account = (email) => ({ name: 'Asha', shopName: 'Corner Shop', email, password: 'password-123' });

async function signUp(email = 'a@example.com') {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send(account(email)).expect(201);
  return agent;
}

const item = (extra = {}) => ({ name: 'Milk', sku: 'milk-1', costPaise: 4550, sellPaise: 5000, ...extra });

async function addProduct(agent, extra) {
  const res = await agent.post('/api/products').send(item(extra)).expect(201);
  return res.body.data;
}

const move = (agent, productId, type, reason, quantity) =>
  agent.post('/api/movements').send({ productId, type, reason, quantity });

describe('auth', () => {
  test('registers, reads the user and logs out', async () => {
    const agent = await signUp();
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.data.email).toBe('a@example.com');
    expect(me.body.data.passwordHash).toBeUndefined();
    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/auth/me').expect(401);
  });

  test('rejects a duplicate email', async () => {
    await signUp();
    await request(app).post('/api/auth/register').send(account('A@example.com')).expect(409);
  });

  test('gives the same message for a wrong password and an unknown email', async () => {
    await signUp();
    const wrong = await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'nope' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'z@example.com', password: 'nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  test('limits repeated failed logins', async () => {
    const attempt = () => request(app).post('/api/auth/login').send({ email: 'z@example.com', password: 'x' });
    for (let i = 0; i < 10; i += 1) await attempt().expect(401);
    await attempt().expect(429);
  });

  test('protects private routes', async () => {
    await request(app).get('/api/products').expect(401);
  });
});

describe('products', () => {
  test('creates a product with an opening movement', async () => {
    const agent = await signUp();
    const product = await addProduct(agent, { openingStock: 4 });
    expect(product).toMatchObject({ sku: 'MILK-1', quantity: 4 });
    const history = await agent.get(`/api/products/${product._id}/movements`).expect(200);
    expect(history.body.data).toMatchObject([{ reason: 'opening', quantityAfter: 4 }]);
  });

  test('allows the same SKU only for different owners', async () => {
    const a = await signUp();
    const b = await signUp('b@example.com');
    await addProduct(a);
    await a.post('/api/products').send(item()).expect(409);
    await addProduct(b);
  });

  test('edits without resetting other fields, and rejects quantity', async () => {
    const agent = await signUp();
    const { _id } = await addProduct(agent, { category: 'dairy', reorderLevel: 9 });
    const res = await agent.patch(`/api/products/${_id}`).send({ name: 'Curd' }).expect(200);
    expect(res.body.data).toMatchObject({ name: 'Curd', category: 'dairy', reorderLevel: 9 });
    await agent.patch(`/api/products/${_id}`).send({ quantity: 99 }).expect(400);
  });

  test('hides an archived product', async () => {
    const agent = await signUp();
    const { _id } = await addProduct(agent);
    await agent.delete(`/api/products/${_id}`).expect(204);
    await agent.get(`/api/products/${_id}`).expect(404);
  });

  test('treats search text literally', async () => {
    const agent = await signUp();
    await addProduct(agent);
    for (const search of ['(', '.*']) {
      const res = await agent.get('/api/products').query({ search }).expect(200);
      expect(res.body.meta.total).toBe(0);
    }
  });

  test('keeps one owner away from another', async () => {
    const a = await signUp();
    const b = await signUp('b@example.com');
    const { _id } = await addProduct(a, { openingStock: 5 });
    await b.get(`/api/products/${_id}`).expect(404);
    await b.patch(`/api/products/${_id}`).send({ name: 'Mine' }).expect(404);
    await b.delete(`/api/products/${_id}`).expect(404);
    await b.get(`/api/products/${_id}/movements`).expect(404);
    await move(b, _id, 'OUT', 'sale', 1).expect(404);
  });
});

describe('movements', () => {
  test('records stock in and out and blocks overselling', async () => {
    const agent = await signUp();
    const { _id } = await addProduct(agent, { openingStock: 4 });
    const added = await move(agent, _id, 'IN', 'purchase', 3).expect(201);
    expect(added.body.data.product.quantity).toBe(7);
    await move(agent, _id, 'OUT', 'sale', 3).expect(201);
    const tooMany = await move(agent, _id, 'OUT', 'sale', 10).expect(409);
    expect(tooMany.body.error.message).toBe('Only 4 pcs in stock');
  });

  test.each([
    ['IN', 'sale', 1],
    ['OUT', 'sale', 0],
    ['OUT', 'sale', -1],
    ['OUT', 'sale', 1.5],
  ])('rejects %s %s %s', async (type, reason, quantity) => {
    const agent = await signUp();
    const { _id } = await addProduct(agent, { openingStock: 4 });
    await move(agent, _id, type, reason, quantity).expect(400);
  });
});

describe('dashboard', () => {
  test('returns zeros for an empty shop', async () => {
    const agent = await signUp();
    const res = await agent.get('/api/dashboard/summary').expect(200);
    expect(res.body.data).toEqual({ totalProducts: 0, stockValuePaise: 0, lowStock: 0, expired: 0, expiringSoon: 0, billsToday: 0, salesTodayPaise: 0 });
  });

  test('counts match the filtered lists', async () => {
    const agent = await signUp();
    const { today } = expiryWindow();
    const day = (n) => new Date(today.getTime() + n * 86_400_000).toISOString().slice(0, 10);
    await addProduct(agent, { sku: 'low', openingStock: 2 });
    await addProduct(agent, { sku: 'old', openingStock: 10, expiryDate: day(-1) });
    await addProduct(agent, { sku: 'today', openingStock: 10, expiryDate: day(0) });
    await addProduct(agent, { sku: 'later', openingStock: 10, expiryDate: day(31) });

    const res = await agent.get('/api/dashboard/summary').expect(200);
    expect(res.body.data).toEqual({
      totalProducts: 4,
      stockValuePaise: 32 * 4550,
      lowStock: 1,
      expired: 1,
      expiringSoon: 1,
      billsToday: 0,
      salesTodayPaise: 0,
    });
    for (const status of ['low', 'expired', 'expiring']) {
      const list = await agent.get('/api/products').query({ status }).expect(200);
      expect(list.body.meta.total).toBe(1);
    }
  });
});

describe('bills', () => {
  const sell = (agent, items, extra = {}) =>
    agent.post('/api/bills').send({
      requestId: crypto.randomUUID(),
      items: items.map(([product, quantity]) => ({ productId: product._id, quantity })),
      cashPaise: 100_000,
      expectedTotalPaise: items.reduce((sum, [product, quantity]) => sum + product.sellPaise * quantity, 0),
      ...extra,
    });
  const stockOf = async (product) => (await Product.findById(product._id)).quantity;

  test('saves the bill, reduces stock, writes history and counts today’s sales', async () => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 5 });
    const soap = await addProduct(agent, { sku: 'soap', name: 'Soap', sellPaise: 2000, openingStock: 8 });

    const res = await sell(agent, [[milk, 2], [soap, 3]], { cashPaise: 20_000 }).expect(201);
    expect(res.body.data).toMatchObject({ number: 1, totalPaise: 16_000, changePaise: 4000, paymentMethod: 'cash' });
    expect([await stockOf(milk), await stockOf(soap)]).toEqual([3, 5]);
    const history = await agent.get(`/api/products/${milk._id}/movements`).expect(200);
    expect(history.body.data[0]).toMatchObject({ reason: 'sale', note: 'Bill #1', quantityAfter: 3 });

    expect((await sell(agent, [[milk, 1]]).expect(201)).body.data.number).toBe(2);
    expect((await agent.get('/api/bills').expect(200)).body.meta.total).toBe(2);
    const summary = await agent.get('/api/dashboard/summary').expect(200);
    expect(summary.body.data).toMatchObject({ billsToday: 2, salesTodayPaise: 21_000 });
  });

  test.each([
    ['too little stock', { quantity: 9 }, 409, 'INSUFFICIENT_STOCK'],
    ['a changed price', { extra: { expectedTotalPaise: 1 } }, 409, 'PRICE_CHANGED'],
    ['too little cash', { extra: { cashPaise: 1 } }, 400, 'INSUFFICIENT_CASH'],
  ])('saves nothing with %s', async (_, { quantity = 1, extra }, status, code) => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 5 });
    const soap = await addProduct(agent, { sku: 'soap', openingStock: 5 });
    const res = await sell(agent, [[milk, 1], [soap, quantity]], extra).expect(status);
    expect(res.body.error.code).toBe(code);
    expect([await stockOf(milk), await stockOf(soap)]).toEqual([5, 5]);
    expect(await Bill.countDocuments()).toBe(0);
    expect(await StockMovement.countDocuments({ reason: 'sale' })).toBe(0);
  });

  test('reports sales by day, category and product, with profit from the cost at sale time', async () => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 20, category: 'dairy' });
    const soap = await addProduct(agent, { sku: 'soap', name: 'Soap', sellPaise: 2000, costPaise: 1500, openingStock: 20 });
    await sell(agent, [[milk, 2], [soap, 1]]).expect(201);
    const old = await sell(agent, [[milk, 1]]).expect(201);
    const before = await sell(agent, [[soap, 2]]).expect(201);
    const backdate = (res, days) =>
      Bill.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(res.body.data._id) },
        { $set: { createdAt: new Date(Date.now() - days * 86_400_000) } }
      );
    await backdate(old, 3);
    await backdate(before, 9);
    await agent.patch(`/api/products/${milk._id}`).send({ costPaise: 1 }).expect(200);

    const { data } = (await agent.get('/api/dashboard/sales').query({ days: 7, timezone: 'Asia/Kolkata' }).expect(200)).body;
    expect(data.allTime).toEqual({ earnedPaise: 21_000, profitPaise: 3 * 450 + 3 * 500, bills: 3 });
    expect(data.period).toEqual({ earnedPaise: 17_000, profitPaise: 3 * 450 + 500, bills: 2, previousEarnedPaise: 4000 });
    expect(data.byDay.map((d) => d.earnedPaise)).toEqual([0, 0, 0, 5000, 0, 0, 12_000]);
    expect(data.byCategory).toEqual([
      { category: 'dairy', earnedPaise: 15_000, quantity: 3 },
      { category: 'other', earnedPaise: 2000, quantity: 1 },
    ]);
    expect(data.topProducts.map((p) => p.name)).toEqual(['Milk', 'Soap']);
    expect(data.stockByCategory).toHaveLength(2);

    const b = await signUp('b@example.com');
    expect((await b.get('/api/dashboard/sales').expect(200)).body.data.allTime.earnedPaise).toBe(0);
    await agent.get('/api/dashboard/sales').query({ days: 8 }).expect(400);
    await agent.get('/api/dashboard/sales').query({ timezone: 'Nowhere/None' }).expect(400);
  });

  test('uses the current cost for bills saved before cost was recorded', async () => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 5 });
    await sell(agent, [[milk, 2]]).expect(201);
    await Bill.collection.updateMany({}, { $unset: { 'items.$[].costPaise': '' } });
    const res = await agent.get('/api/dashboard/sales').expect(200);
    expect(res.body.data.allTime.profitPaise).toBe(2 * 450);
  });

  test('does not sell an expired product', async () => {
    const agent = await signUp();
    const old = await addProduct(agent, { openingStock: 5, expiryDate: '2020-01-01' });
    expect((await sell(agent, [[old, 1]]).expect(409)).body.error.code).toBe('EXPIRED');
  });

  test('bills a repeated request only once', async () => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 5 });
    const requestId = crypto.randomUUID();
    const both = await Promise.all([sell(agent, [[milk, 2]], { requestId }), sell(agent, [[milk, 2]], { requestId })]);
    const again = await sell(agent, [[milk, 2]], { requestId }).expect(201);
    expect(new Set([...both, again].map((r) => r.body.data._id)).size).toBe(1);
    expect(await stockOf(milk)).toBe(3);
  });

  test('never oversells when bills arrive together', async () => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 3 });
    const results = await Promise.all(Array.from({ length: 6 }, () => sell(agent, [[milk, 1]])));
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    expect(await stockOf(milk)).toBe(0);
  });

  test('keeps one owner away from another', async () => {
    const a = await signUp();
    const b = await signUp('b@example.com');
    const milk = await addProduct(a, { openingStock: 5 });
    const { body } = await sell(a, [[milk, 1]]).expect(201);
    await b.get(`/api/bills/${body.data._id}`).expect(404);
    expect((await b.get('/api/bills').expect(200)).body.meta.total).toBe(0);
    await sell(b, [[milk, 1]]).expect(404);
    expect(await stockOf(milk)).toBe(4);
  });
});
