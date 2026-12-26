import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import nodemailer from 'nodemailer';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { Bill } from '../src/models/bill.model.js';
import { Draft } from '../src/models/draft.model.js';
import { StockMovement } from '../src/models/movement.model.js';
import { Product } from '../src/models/product.model.js';
import { User } from '../src/models/user.model.js';
import { billEmail } from '../src/services/mail.service.js';
import { expiryWindow } from '../src/utils/dates.js';

let replSet;
let app;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([User.init(), Product.init(), StockMovement.init(), Bill.init(), Draft.init()]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await replSet?.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany(), Product.deleteMany(), StockMovement.deleteMany(), Bill.deleteMany(), Draft.deleteMany()]);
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
    const wrong = await request(app).post('/api/auth/login').send({ identifier: 'a@example.com', password: 'nope' });
    const unknown = await request(app).post('/api/auth/login').send({ identifier: 'z@example.com', password: 'nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  test('limits repeated failed logins', async () => {
    const attempt = () => request(app).post('/api/auth/login').send({ identifier: 'z@example.com', password: 'x' });
    for (let i = 0; i < 10; i += 1) await attempt().expect(401);
    await attempt().expect(429);
  });

  test('protects private routes', async () => {
    await request(app).get('/api/products').expect(401);
  });
});

describe('profile', () => {
  const details = (extra) => ({ name: 'Asha', shopName: 'Corner Shop', email: 'a@example.com', username: '', phone: '', gstNumber: '', ...extra });
  const login = (identifier, password = 'password-123') => request(app).post('/api/auth/login').send({ identifier, password });

  test('saves details, allows login by username, and clears fields', async () => {
    const agent = await signUp();
    const res = await agent
      .patch('/api/profile')
      .send(details({ username: 'Asha.Shop', phone: '+91 98765-43210', gstNumber: '22aaaaa0000a1z5' }))
      .expect(200);
    expect(res.body.data).toMatchObject({ username: 'asha.shop', phone: '+919876543210', gstNumber: '22AAAAA0000A1Z5' });
    expect(res.body.data.passwordHash).toBeUndefined();
    await login('ASHA.shop').expect(200);

    const b = await signUp('b@example.com');
    const mine = { email: 'b@example.com' };
    await b.patch('/api/profile').send(details({ ...mine, username: 'asha.shop' })).expect(409);
    for (const bad of [{ username: 'a@b' }, { phone: '123' }, { gstNumber: 'ABC' }, { tokenVersion: 5 }]) {
      await b.patch('/api/profile').send(details({ ...mine, ...bad })).expect(400);
    }
    // Two people without a username do not clash.
    await agent.patch('/api/profile').send(details()).expect(200);
    await b.patch('/api/profile').send(details(mine)).expect(200);
    expect((await agent.get('/api/auth/me').expect(200)).body.data.username).toBeNull();
  });

  test('changes the email only with the current password', async () => {
    const agent = await signUp();
    const email = 'new@example.com';
    for (const extra of [{}, { currentPassword: 'wrong' }]) {
      const res = await agent.patch('/api/profile').send(details({ email, ...extra })).expect(400);
      expect(res.body.error.details[0].field).toBe('currentPassword');
    }
    await agent.patch('/api/profile').send(details({ email, currentPassword: 'password-123' })).expect(200);
    await login(email).expect(200);
    await login('a@example.com').expect(401);
  });

  test('changes the password and logs out other devices only', async () => {
    const agent = await signUp();
    const other = request.agent(app);
    await other.post('/api/auth/login').send({ identifier: 'a@example.com', password: 'password-123' }).expect(200);
    const change = (currentPassword) => agent.post('/api/profile/password').send({ currentPassword, newPassword: 'new-password-1' });
    await change('wrong').expect(400);
    await other.get('/api/auth/me').expect(200);
    await change('password-123').expect(204);
    await agent.get('/api/auth/me').expect(200);
    await other.get('/api/auth/me').expect(401);
    await login('a@example.com').expect(401);
    await login('a@example.com', 'new-password-1').expect(200);
  });

  test('saves a real picture, refuses anything else, and removes it', async () => {
    const agent = await signUp();
    const picture = `data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(60_000)]).toString('base64')}`;
    const put = (value) => agent.put('/api/profile/picture').send({ picture: value });
    expect((await put(picture).expect(200)).body.data.picture).toBe(picture);
    expect((await agent.get('/api/auth/me')).body.data.picture).toBe(picture);
    const svg = Buffer.from('<svg onload="alert(1)"/>').toString('base64');
    await put(`data:image/svg+xml;base64,${svg}`).expect(400);
    await put(`data:image/png;base64,${svg}`).expect(400);
    await put('https://example.com/a.png').expect(400);
    expect((await agent.delete('/api/profile/picture').expect(200)).body.data.picture).toBeNull();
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

  test('adds many products at once, or none', async () => {
    const agent = await signUp();
    const bulk = (products) => agent.post('/api/products/bulk').send({ products });
    const many = Array.from({ length: 500 }, (_, i) => item({ sku: `bulk-${i}`, name: 'N'.repeat(100), openingStock: i % 2 }));
    expect((await bulk(many).expect(201)).body.data.count).toBe(500);
    expect(await StockMovement.countDocuments({ reason: 'opening' })).toBe(250);

    const taken = await bulk([item({ sku: 'new-1' }), item({ sku: 'BULK-3' })]).expect(409);
    expect(taken.body.error.details).toEqual([{ field: 'products.1.sku', message: 'You already have a product with this SKU' }]);
    await bulk([item({ sku: 'same' }), item({ sku: 'SAME' })]).expect(409);
    const invalid = await bulk([item({ sku: 'new-1' }), item({ sku: 'new-2', costPaise: -1 })]).expect(400);
    expect(invalid.body.error.details[0].field).toBe('products.1.costPaise');
    await bulk([...many, item()]).expect(400);
    expect(await Product.countDocuments()).toBe(500);

    const other = await signUp('b@example.com');
    await other.post('/api/products/bulk').send({ products: [item({ sku: 'bulk-3' })] }).expect(201);
  });

  test('lets each shop add and delete its own categories', async () => {
    const agent = await signUp();
    const other = await signUp('b@example.com');
    const add = (name) => agent.post('/api/categories').send({ name });

    await agent.post('/api/products').send(item({ category: 'fruits & veg' })).expect(400);
    const added = await add('  Fruits &  Veg ').expect(201);
    expect(added.body.data.slice(-2)).toEqual(['fruits-&-veg', 'other']);
    await add('fruits-&-VEG').expect(409);
    await add('दूध').expect(201);
    for (const bad of ['', ' - ', '&', 'a,b', '<b>', 'x'.repeat(31)]) await add(bad).expect(400);

    const fruit = await addProduct(agent, { category: 'Fruits & Veg' });
    expect(fruit.category).toBe('fruits-&-veg');
    const list = await agent.get('/api/categories').expect(200);
    expect(list.body.data).toContainEqual({ name: 'fruits-&-veg', products: 1 });
    const mixed = [item({ sku: 'x1' }), item({ sku: 'x2', category: 'toys' })];
    const bulk = await agent.post('/api/products/bulk').send({ products: mixed }).expect(400);
    expect(bulk.body.error.details).toEqual([{ field: 'products.1.category', message: '"toys" is not one of your categories' }]);

    // Another shop has neither the category nor a way to change this one.
    await other.delete(`/api/categories/${encodeURIComponent('fruits-&-veg')}`).expect(404);
    await other.post('/api/products').send(item({ category: 'fruits-&-veg' })).expect(400);
    const theirs = await addProduct(other, { category: 'dairy' });

    await agent.delete(`/api/categories/${encodeURIComponent('fruits-&-veg')}`).expect(200);
    expect((await agent.get(`/api/products/${fruit._id}`)).body.data.category).toBe('other');
    await agent.delete('/api/categories/dairy').expect(200);
    expect((await other.get(`/api/products/${theirs._id}`)).body.data.category).toBe('dairy');
    await agent.delete('/api/categories/other').expect(400);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.data.categories).not.toContain('dairy');
    expect(me.body.data.categories).toContain('दूध');
  });

  test('gives accounts made before categories were editable the default list', async () => {
    const agent = await signUp();
    await User.collection.updateMany({}, { $unset: { categories: 1 } });
    const res = await agent.post('/api/categories').send({ name: 'toys' }).expect(201);
    expect(res.body.data).toHaveLength(8);
    expect((await agent.get('/api/auth/me')).body.data.categories).toEqual(res.body.data);
    await addProduct(agent, { category: 'dairy' });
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

  describe('by email', () => {
    const sendMail = vi.fn();
    beforeEach(() => {
      sendMail.mockReset().mockResolvedValue({});
      vi.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail });
      Object.assign(env, { SMTP_USER: 'shop@example.com', SMTP_PASS: 'secret' });
    });
    afterEach(() => {
      vi.restoreAllMocks();
      Object.assign(env, { SMTP_USER: '', SMTP_PASS: '' });
    });
    const billFor = async (agent) => {
      const item = await addProduct(agent, { name: '<b>Milk</b>', openingStock: 5 });
      return (await sell(agent, [[item, 2]])).body.data._id;
    };

    test('sends the bill, with product names escaped', async () => {
      const agent = await signUp();
      const id = await billFor(agent);
      await agent.post(`/api/bills/${id}/email`).send({ email: 'c@example.com', timezone: 'Asia/Kolkata' }).expect(204);
      const mail = sendMail.mock.calls[0][0];
      expect(mail).toMatchObject({ to: { address: 'c@example.com' }, replyTo: 'a@example.com', subject: 'Bill #1 from Corner Shop' });
      expect(mail.text).toContain('Total: ₹100.00');
      expect(mail.html).toContain('&lt;b&gt;Milk');
      expect(mail.html).not.toContain('<b>Milk');
    });

    test('refuses a bad address, another shop’s bill, and a missing mail account', async () => {
      const agent = await signUp();
      const id = await billFor(agent);
      const post = (who, email) => who.post(`/api/bills/${id}/email`).send({ email });
      await post(agent, 'a@x.com, b@x.com').expect(400);
      await post(await signUp('b@example.com'), 'c@example.com').expect(404);
      env.SMTP_PASS = '';
      expect((await post(agent, 'c@example.com').expect(503)).body.error.code).toBe('EMAIL_NOT_CONFIGURED');
      expect(sendMail).not.toHaveBeenCalled();
    });

    test('reports a failed send', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      sendMail.mockRejectedValue(Object.assign(new Error('no'), { code: 'EAUTH' }));
      const agent = await signUp();
      const res = await agent.post(`/api/bills/${await billFor(agent)}/email`).send({ email: 'c@example.com' }).expect(502);
      expect(res.body.error.code).toBe('EMAIL_LOGIN_FAILED');
    });
  });

  test('applies the product discount, rounds per unit, and keeps it on the saved bill', async () => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 9, sellPaise: 4999 });
    expect(milk.discountPercent).toBe(0);
    const set = (discountPercent) => agent.patch(`/api/products/${milk._id}`).send({ discountPercent });
    for (const bad of [-1, 101, 2.5]) await set(bad).expect(400);
    await set(15).expect(200);
    expect((await agent.get('/api/products').query({ status: 'discounted' }).expect(200)).body.meta.total).toBe(1);

    // The full price no longer matches, so an out-of-date cart is refused.
    expect((await sell(agent, [[milk, 2]]).expect(409)).body.error.code).toBe('PRICE_CHANGED');
    const { body } = await sell(agent, [[milk, 2]], { expectedTotalPaise: 8498 }).expect(201);
    await set(0).expect(200);
    const saved = (await agent.get(`/api/bills/${body.data._id}`).expect(200)).body.data;
    expect(saved.items[0]).toMatchObject({ listPaise: 4999, discountPercent: 15, pricePaise: 4249, totalPaise: 8498 });
    expect((await agent.get('/api/products').query({ status: 'discounted' }).expect(200)).body.meta.total).toBe(0);
  });

  test('saves optional customer details and refuses bad ones', async () => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 5 });
    const customer = { customerName: 'Ravi', customerPhone: '98765 43210', customerEmail: 'Ravi@Example.com' };
    const res = await sell(agent, [[milk, 1]], customer).expect(201);
    expect(res.body.data).toMatchObject({ customerName: 'Ravi', customerPhone: '9876543210', customerEmail: 'ravi@example.com' });
    for (const [key, value] of [['customerPhone', '12'], ['customerEmail', 'ravi']]) {
      const bad = await sell(agent, [[milk, 1]], { [key]: value }).expect(400);
      expect(bad.body.error.details[0].field).toBe(key);
    }
    expect(await stockOf(milk)).toBe(4);
  });

  test('takes UPI without cash, and says so on the bill', async () => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 5 });
    const upi = { paymentMethod: 'upi', cashPaise: undefined };
    const { data } = (await sell(agent, [[milk, 2]], upi).expect(201)).body;
    expect(data).toMatchObject({ paymentMethod: 'upi', totalPaise: 10_000, cashPaise: 0, changePaise: 0 });
    expect(await stockOf(milk)).toBe(3);
    const summary = await agent.get('/api/dashboard/summary').expect(200);
    expect(summary.body.data.salesTodayPaise).toBe(10_000);

    const bill = await Bill.findById(data._id);
    const mail = billEmail(bill, { shopName: 'Corner Shop', gstNumber: '22AAAAA0000A1Z5' }, 'Asia/Kolkata');
    const noGst = billEmail(bill, { shopName: 'Corner Shop' }, 'Asia/Kolkata');
    expect(noGst.text + noGst.html).not.toContain('GSTIN');
    for (const body of [mail.text, mail.html]) {
      expect(body).toContain('GSTIN: 22AAAAA0000A1Z5');
      expect(body).toContain('Paid by UPI. Thank you!');
      expect(body).not.toMatch(/cash|change/i);
    }
    await sell(agent, [[milk, 1]], { paymentMethod: 'card' }).expect(400);
    await sell(agent, [[milk, 1]], { cashPaise: undefined }).expect(400);
  });

  test('filters bills by date, price and payment method', async () => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 20 });
    // Totals of ₹50, ₹100 and ₹150, made 5, 2 and 0 days ago.
    const days = ['2026-03-01', '2026-03-04', '2026-03-06'].map((d) => new Date(`${d}T00:00:00.000Z`));
    for (const [i, at] of days.entries()) {
      const { body } = await sell(agent, [[milk, i + 1]], { paymentMethod: i === 1 ? 'upi' : 'cash' }).expect(201);
      await Bill.collection.updateOne({ _id: new mongoose.Types.ObjectId(body.data._id) }, { $set: { createdAt: at } });
    }
    const numbers = async (query) => {
      const { body } = await agent.get('/api/bills').query(query).expect(200);
      expect(body.meta.total).toBe(body.data.length);
      return body.data.map((b) => b.number);
    };
    const [first, second, third] = days.map((d) => d.toISOString());

    expect(await numbers({})).toEqual([3, 2, 1]);
    expect(await numbers({ paymentMethod: 'upi' })).toEqual([2]);
    const summary = async (query) => (await agent.get('/api/bills').query(query).expect(200)).body.summary;
    // Counts every matching bill, whatever the page or payment method.
    const all = { bills: 3, totalPaise: 30_000, cashPaise: 20_000, upiPaise: 10_000 };
    expect(await summary({ paymentMethod: 'upi' })).toEqual(all);
    expect(await summary({ limit: 1, page: 2 })).toEqual(all);
    expect(await summary({ minPaise: 15_000 })).toEqual({ bills: 1, totalPaise: 15_000, cashPaise: 15_000, upiPaise: 0 });
    expect(await numbers({ from: second })).toEqual([3, 2]);
    expect(await numbers({ from: first, before: third })).toEqual([2, 1]);
    expect(await numbers({ minPaise: 10_000 })).toEqual([3, 2]);
    expect(await numbers({ minPaise: 0, maxPaise: 10_000 })).toEqual([2, 1]);
    expect(await numbers({ minPaise: 5001, maxPaise: 9999 })).toEqual([]);
    expect(await numbers({ from: second, minPaise: 5000, paymentMethod: 'cash' })).toEqual([3]);
    for (const bad of [{ from: 'today' }, { minPaise: 'x' }, { maxPaise: -1 }, { paymentMethod: 'card' }]) {
      await agent.get('/api/bills').query(bad).expect(400);
    }
    const other = await signUp('b@example.com');
    expect((await other.get('/api/bills').query({ minPaise: 0 }).expect(200)).body.meta.total).toBe(0);
  });

  test('searches bills by customer name, phone, email and bill number', async () => {
    const agent = await signUp();
    const milk = await addProduct(agent, { openingStock: 20 });
    const ravi = { customerName: 'Ravi Kumar', customerPhone: '98765 43210', customerEmail: 'ravi.k@example.com' };
    await sell(agent, [[milk, 1]], ravi).expect(201);
    await sell(agent, [[milk, 1]], { customerName: 'Asha (VIP)', customerPhone: '9123456789' }).expect(201);
    await sell(agent, [[milk, 1]], { paymentMethod: 'upi' }).expect(201);
    const find = async (search, extra) => {
      const { body } = await agent.get('/api/bills').query({ search, ...extra }).expect(200);
      expect(body.meta.total).toBe(body.data.length);
      return body.data.map((b) => b.number);
    };

    expect(await find('')).toEqual([3, 2, 1]);
    expect(await find(' ravi k')).toEqual([1]);
    expect(await find('RAVI.K@')).toEqual([1]);
    for (const phone of ['98765 43210', '9876', '43210']) expect(await find(phone)).toEqual([1]);
    expect(await find('2')).toEqual([2]);
    expect(await find('#3')).toEqual([3]);
    expect(await find('#')).toEqual([]);
    expect(await find('(vip)')).toEqual([2]);
    expect(await find('.*')).toEqual([]);
    expect(await find('3', { paymentMethod: 'cash' })).toEqual([]);
    const other = await signUp('b@example.com');
    expect((await other.get('/api/bills').query({ search: 'ravi' }).expect(200)).body.meta.total).toBe(0);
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

  describe('drafts', () => {
    const save = (agent, lines, extra) =>
      agent.post('/api/drafts').send({ items: lines.map(([p, quantity]) => ({ productId: p._id, quantity })), ...extra });
    const list = async (agent) => (await agent.get('/api/drafts').expect(200)).body.data;

    test('saves without touching stock, replaces the opened draft, shows the current price and deletes', async () => {
      const agent = await signUp();
      const milk = await addProduct(agent, { openingStock: 5 });
      const first = (await save(agent, [[milk, 2]], { customerName: 'Ravi', customerPhone: '98' }).expect(201)).body.data;
      expect(await stockOf(milk)).toBe(5);
      expect((await agent.get('/api/bills')).body.meta.total).toBe(0);

      await save(agent, [[milk, 3]], { draftId: first._id, customerName: 'Asha' }).expect(201);
      await agent.patch(`/api/products/${milk._id}`).send({ sellPaise: 6000 }).expect(200);
      const drafts = await list(agent);
      expect(drafts).toHaveLength(1);
      expect(drafts[0]).toMatchObject({ _id: first._id, customerName: 'Asha', items: [{ quantity: 3, product: { name: 'Milk', sellPaise: 6000 } }] });
      expect(drafts[0].customerPhone).toBeUndefined();
      expect(drafts[0].updatedAt).toBeTruthy();

      await agent.delete(`/api/drafts/${first._id}`).expect(204);
      await agent.delete(`/api/drafts/${first._id}`).expect(404);
      // The opened draft was deleted elsewhere, so the cart is saved as a new one.
      await save(agent, [[milk, 1]], { draftId: first._id }).expect(201);
      expect(await list(agent)).toHaveLength(1);
    });

    test('goes away when its bill is saved, and stays when the sale is refused', async () => {
      const agent = await signUp();
      const milk = await addProduct(agent, { openingStock: 5 });
      const draftId = (await save(agent, [[milk, 2]]).expect(201)).body.data._id;
      await sell(agent, [[milk, 9]], { draftId }).expect(409);
      expect(await list(agent)).toHaveLength(1);
      await sell(agent, [[milk, 2]], { draftId }).expect(201);
      expect(await list(agent)).toHaveLength(0);
      expect(await stockOf(milk)).toBe(3);
    });

    test('refuses bad carts, other shops and more than 50', async () => {
      const a = await signUp();
      const b = await signUp('b@example.com');
      const milk = await addProduct(a, { openingStock: 5 });
      const bread = await addProduct(b, { openingStock: 5 });
      const draftId = (await save(a, [[milk, 2]]).expect(201)).body.data._id;
      await save(a, []).expect(400);
      await save(b, [[milk, 1]]).expect(404);
      await b.delete(`/api/drafts/${draftId}`).expect(404);
      expect(await list(b)).toHaveLength(0);
      // Another shop's draft id neither replaces nor removes that draft.
      await save(b, [[bread, 1]], { draftId }).expect(201);
      await sell(b, [[bread, 1]], { draftId }).expect(201);
      expect((await list(a))[0].items[0].quantity).toBe(2);
      await request(app).get('/api/drafts').expect(401);

      const { owner, items } = await Draft.findById(draftId);
      await Draft.insertMany(Array.from({ length: 49 }, () => ({ owner, items })));
      expect((await save(a, [[milk, 1]]).expect(400)).body.error.code).toBe('LIMIT');
      await save(a, [[milk, 1]], { draftId }).expect(201);
    });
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
