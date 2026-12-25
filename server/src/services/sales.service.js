import mongoose from 'mongoose';
import { Bill } from '../models/bill.model.js';
import { Product } from '../models/product.model.js';

const DAY = 24 * 60 * 60 * 1000;

// The last `count` calendar days in the shop's time zone, oldest first, as YYYY-MM-DD.
function lastDays(count, timezone, now) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, dateStyle: 'short' }).format(now);
  const end = new Date(`${today}T00:00:00Z`).getTime();
  return Array.from({ length: count }, (_, i) => new Date(end - (count - 1 - i) * DAY).toISOString().slice(0, 10));
}

const onDays = (from, to, timezone) => [
  { $set: { day: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone } } } },
  { $match: { day: { $gte: from, $lte: to } } },
];

// One row per product sold. Bills saved before cost was recorded use the product's current cost.
const salesByProduct = (owner, stages = []) =>
  Bill.aggregate([
    { $match: { owner } },
    ...stages,
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.product',
        name: { $last: '$items.name' },
        quantity: { $sum: '$items.quantity' },
        earnedPaise: { $sum: '$items.totalPaise' },
        costPaise: { $sum: { $multiply: ['$items.quantity', { $ifNull: ['$items.costPaise', 0] }] } },
        uncosted: { $sum: { $cond: [{ $eq: [{ $type: '$items.costPaise' }, 'missing'] }, '$items.quantity', 0] } },
      },
    },
    { $lookup: { from: Product.collection.name, localField: '_id', foreignField: '_id', as: 'product' } },
    { $set: { product: { $first: '$product' } } },
    {
      $project: {
        name: 1,
        quantity: 1,
        earnedPaise: 1,
        category: { $ifNull: ['$product.category', 'other'] },
        profitPaise: {
          $subtract: [
            '$earnedPaise',
            { $add: ['$costPaise', { $multiply: ['$uncosted', { $ifNull: ['$product.costPaise', 0] }] }] },
          ],
        },
      },
    },
    { $sort: { earnedPaise: -1, name: 1 } },
  ]);

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

function byCategory(rows) {
  const groups = new Map();
  for (const { category, earnedPaise, quantity } of rows) {
    const group = groups.get(category) ?? { category, earnedPaise: 0, quantity: 0 };
    group.earnedPaise += earnedPaise;
    group.quantity += quantity;
    groups.set(category, group);
  }
  return [...groups.values()].sort((a, b) => b.earnedPaise - a.earnedPaise);
}

export async function getSales(ownerId, { days, timezone }, now = new Date()) {
  const owner = new mongoose.Types.ObjectId(ownerId);
  // Twice the range, so the period before it can be compared.
  const dates = lastDays(days * 2, timezone, now);
  const current = dates.slice(days);

  const [allTime, period, daily, billCount, stockByCategory] = await Promise.all([
    salesByProduct(owner),
    salesByProduct(owner, onDays(current[0], current.at(-1), timezone)),
    Bill.aggregate([
      { $match: { owner } },
      ...onDays(dates[0], dates.at(-1), timezone),
      { $group: { _id: '$day', earnedPaise: { $sum: '$totalPaise' }, bills: { $sum: 1 } } },
    ]),
    Bill.countDocuments({ owner }),
    Product.aggregate([
      { $match: { owner, isArchived: false } },
      {
        $group: {
          _id: '$category',
          stockValuePaise: { $sum: { $multiply: ['$quantity', '$costPaise'] } },
          products: { $sum: 1 },
        },
      },
      { $project: { _id: 0, category: '$_id', stockValuePaise: 1, products: 1 } },
      { $sort: { stockValuePaise: -1, category: 1 } },
    ]),
  ]);

  const found = new Map(daily.map((d) => [d._id, d]));
  const fill = (date) => ({ date, earnedPaise: found.get(date)?.earnedPaise ?? 0, bills: found.get(date)?.bills ?? 0 });
  const byDay = current.map(fill);

  return {
    allTime: { earnedPaise: sum(allTime, 'earnedPaise'), profitPaise: sum(allTime, 'profitPaise'), bills: billCount },
    period: {
      earnedPaise: sum(byDay, 'earnedPaise'),
      profitPaise: sum(period, 'profitPaise'),
      bills: sum(byDay, 'bills'),
      previousEarnedPaise: sum(dates.slice(0, days).map(fill), 'earnedPaise'),
    },
    byDay,
    byCategory: byCategory(period),
    topProducts: period.slice(0, 5).map(({ _id, name, quantity, earnedPaise }) => ({ id: _id, name, quantity, earnedPaise })),
    stockByCategory,
  };
}
