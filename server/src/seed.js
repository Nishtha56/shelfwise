import mongoose from 'mongoose';
import { connectDb } from './config/db.js';
import { env } from './config/env.js';
import { Bill } from './models/bill.model.js';
import { Draft } from './models/draft.model.js';
import { StockMovement } from './models/movement.model.js';
import { Product } from './models/product.model.js';
import { User } from './models/user.model.js';
import { register } from './services/auth.service.js';
import { createBill } from './services/bill.service.js';
import { createProduct } from './services/product.service.js';
import { expiryWindow } from './utils/dates.js';

const DEMO = { name: 'Demo Owner', shopName: 'Demo Store', email: 'demo@shelfwise.test', password: 'demo-pass-123' };

// name, sku, category, unit, cost, sell (rupees), stock, days until expiry
const ITEMS = [
  ['Toned milk 500ml', 'MILK-500', 'dairy', 'pack', 25, 28, 3, 2],
  ['Curd 400g', 'CURD-400', 'dairy', 'pack', 30, 35, 6, -1],
  ['Paneer 200g', 'PNR-200', 'dairy', 'pack', 70, 90, 8, 5],
  ['Butter 100g', 'BTR-100', 'dairy', 'pack', 52, 60, 20, 90],
  ['Bread', 'BRD-1', 'grocery', 'pack', 35, 45, 4, -2],
  ['Rice 5kg', 'RICE-5', 'grocery', 'pack', 320, 380, 12, 240],
  ['Wheat flour 5kg', 'ATTA-5', 'grocery', 'pack', 230, 275, 2, 120],
  ['Sugar 1kg', 'SUG-1', 'grocery', 'pack', 42, 48, 30, null],
  ['Potato chips', 'CHIP-1', 'snacks', 'pcs', 8, 10, 60, 25],
  ['Biscuits', 'BISC-1', 'snacks', 'pack', 18, 20, 45, 150],
  ['Cola 750ml', 'COLA-750', 'beverages', 'pcs', 32, 40, 24, 60],
  ['Tea 250g', 'TEA-250', 'beverages', 'pack', 110, 135, 5, 300],
  ['Dish soap', 'DISH-1', 'household', 'pcs', 45, 55, 15, null],
  ['Detergent 1kg', 'DET-1', 'household', 'pack', 95, 115, 0, null],
  ['Toothpaste', 'PASTE-1', 'personal-care', 'pcs', 48, 55, 18, 400],
];

await connectDb(env.MONGODB_URI);
await Promise.all([User.init(), Product.init(), StockMovement.init(), Bill.init()]);

// Only the demo account's data is replaced.
const old = await User.findOne({ email: DEMO.email });
if (old) {
  await Promise.all([
    Product.deleteMany({ owner: old._id }),
    StockMovement.deleteMany({ owner: old._id }),
    Bill.deleteMany({ owner: old._id }),
    Draft.deleteMany({ owner: old._id }),
    old.deleteOne(),
  ]);
}

const user = await register(DEMO);
const { today } = expiryWindow();
const DAY = 86_400_000;

// About two months of past sales, in a fixed pattern, so the dashboard charts have data.
const sellable = ITEMS.filter(([, , , , , , , days]) => days === null || days >= 0);
const sales = [];
for (let ago = 58; ago >= 1; ago -= 1) {
  for (let n = 0; n < (ago * 5) % 3; n += 1) {
    const lines = [0, 1, 2].slice(0, 1 + ((ago + n) % 3)).map((i) => ({
      item: sellable[(ago * 3 + n * 4 + i * 5) % sellable.length],
      quantity: 1 + ((ago + i) % 3),
    }));
    sales.push({ at: new Date(today.getTime() - ago * DAY + (5 + n * 4) * 3_600_000), lines });
  }
}
const sold = new Map();
for (const { item, quantity } of sales.flatMap((s) => s.lines)) sold.set(item[1], (sold.get(item[1]) ?? 0) + quantity);
const products = new Map();

for (const [name, sku, category, unit, cost, sell, stock, days] of ITEMS) {
  const product = await createProduct(user.id, {
    name,
    sku,
    category,
    unit,
    costPaise: cost * 100,
    sellPaise: sell * 100,
    reorderLevel: 5,
    expiryDate: days === null ? null : new Date(today.getTime() + days * DAY),
    // What was sold is added here, so the stock left matches the list above.
    openingStock: stock + (sold.get(sku) ?? 0),
  });
  products.set(sku, product);
}

const backdate = (filter, at) => ({ updateMany: { filter: { owner: products.get('RICE-5').owner, ...filter }, update: { $set: { createdAt: at } } } });
const billDates = [];
const movementDates = [backdate({ reason: 'opening' }, new Date(today.getTime() - 60 * DAY))];
for (const { at, lines } of sales) {
  const total = lines.reduce((sum, { item, quantity }) => sum + item[5] * 100 * quantity, 0);
  const bill = await createBill(user.id, {
    requestId: crypto.randomUUID(),
    items: lines.map(({ item, quantity }) => ({ productId: products.get(item[1]).id, quantity })),
    cashPaise: total,
    expectedTotalPaise: total,
  });
  billDates.push(backdate({ number: bill.number }, at));
  movementDates.push(backdate({ note: `Bill #${bill.number}` }, at));
}
// The driver is used directly because Mongoose does not allow createdAt to change.
await Bill.collection.bulkWrite(billDates);
await StockMovement.collection.bulkWrite(movementDates);

console.log(`Seeded ${ITEMS.length} products and ${sales.length} bills. Log in as ${DEMO.email} / ${DEMO.password}`);
await mongoose.disconnect();
