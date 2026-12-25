import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { StockMovement } from '../src/models/movement.model.js';
import { Product } from '../src/models/product.model.js';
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
    owner,
    name: 'Milk',
    sku: 'MILK-1',
    costPaise: 5000,
    sellPaise: 6000,
    quantity: 5,
  });

  const sale = { productId: product.id, type: 'OUT', reason: 'sale', quantity: 1 };
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => recordMovement(owner, sale)));

  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
  expect((await Product.findById(product.id)).quantity).toBe(0);
  expect(await StockMovement.countDocuments({ product: product.id })).toBe(5);
});
