import mongoose from 'mongoose';
import { Bill } from '../models/bill.model.js';
import { Product } from '../models/product.model.js';
import { expiryWindow } from '../utils/dates.js';

async function salesSince(owner, since) {
  const [sales] = await Bill.aggregate([
    { $match: { owner, createdAt: { $gte: since } } },
    { $group: { _id: null, billsToday: { $sum: 1 }, salesTodayPaise: { $sum: '$totalPaise' } } },
    { $project: { _id: 0 } },
  ]);
  return sales ?? { billsToday: 0, salesTodayPaise: 0 };
}

export async function getSummary(ownerId, { since } = {}, now = new Date()) {
  const { today, soon } = expiryWindow(now);
  const countIf = (cond) => ({ $sum: { $cond: [cond, 1, 0] } });

  const owner = new mongoose.Types.ObjectId(ownerId);
  const sales = await salesSince(owner, since ? new Date(since) : today);

  const [summary] = await Product.aggregate([
    // aggregate() does not cast strings to ObjectId the way find() does.
    { $match: { owner, isArchived: false } },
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

  return { ...(summary ?? { totalProducts: 0, stockValuePaise: 0, lowStock: 0, expired: 0, expiringSoon: 0 }), ...sales };
}
