import mongoose from 'mongoose';
import { Bill } from '../models/bill.model.js';
import { StockMovement } from '../models/movement.model.js';
import { Product } from '../models/product.model.js';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';
import { expiryWindow } from '../utils/dates.js';

async function refusal(ownerId, { productId, quantity }, today, session) {
  const product = await Product.findOne({ _id: productId, owner: ownerId, isArchived: false }).session(session);
  if (!product) return new ApiError(404, 'NOT_FOUND', 'A product in the cart no longer exists');
  if (product.expiryDate && product.expiryDate < today) {
    return new ApiError(409, 'EXPIRED', `${product.name} has expired and cannot be sold`);
  }
  if (product.quantity >= quantity) return new ApiError(409, 'CONFLICT', 'Stock changed. Try again');
  return new ApiError(409, 'INSUFFICIENT_STOCK', `Only ${product.quantity} ${product.unit} of ${product.name} in stock`);
}

export async function createBill(ownerId, { requestId, customerName, items, cashPaise, expectedTotalPaise }) {
  const saved = () => Bill.findOne({ owner: ownerId, requestId });
  const existing = await saved();
  if (existing) return existing;

  const { today } = expiryWindow();
  try {
    // Stock, history and the bill are saved together, or not at all.
    return await mongoose.connection.transaction(async (session) => {
      const user = await User.findByIdAndUpdate(
        ownerId,
        { $inc: { lastBillNo: 1 } },
        { returnDocument: 'after', session }
      );
      if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in');
      const number = user.lastBillNo;
      const lines = [];
      const movements = [];

      // One at a time: a transaction cannot run operations in parallel.
      for (const item of items) {
        const product = await Product.findOneAndUpdate(
          {
            _id: item.productId,
            owner: ownerId,
            isArchived: false,
            quantity: { $gte: item.quantity },
            $or: [{ expiryDate: null }, { expiryDate: { $gte: today } }],
          },
          { $inc: { quantity: -item.quantity } },
          { returnDocument: 'after', session }
        );
        if (!product) throw await refusal(ownerId, item, today, session);

        lines.push({
          product: product._id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          quantity: item.quantity,
          pricePaise: product.sellPaise,
          totalPaise: product.sellPaise * item.quantity,
          costPaise: product.costPaise,
        });
        movements.push({
          owner: ownerId,
          product: product._id,
          type: 'OUT',
          reason: 'sale',
          quantity: item.quantity,
          quantityAfter: product.quantity,
          note: `Bill #${number}`,
        });
      }

      const totalPaise = lines.reduce((sum, line) => sum + line.totalPaise, 0);
      if (totalPaise !== expectedTotalPaise) {
        throw new ApiError(409, 'PRICE_CHANGED', 'A price has changed. Check the new total');
      }
      if (cashPaise < totalPaise) throw new ApiError(400, 'INSUFFICIENT_CASH', 'Cash received is less than the total');

      await StockMovement.create(movements, { session, ordered: true });
      const [bill] = await Bill.create(
        [
          {
            owner: ownerId,
            number,
            requestId,
            customerName,
            items: lines,
            totalPaise,
            cashPaise,
            changePaise: cashPaise - totalPaise,
          },
        ],
        { session }
      );
      return bill;
    });
  } catch (error) {
    // The same request arrived twice at once, and the other copy saved first.
    if (error.code === 11000 && error.keyPattern?.requestId) return saved();
    throw error;
  }
}

export async function listBills(ownerId, { page, limit }) {
  const filter = { owner: ownerId };
  const [data, total] = await Promise.all([
    Bill.find(filter)
      .sort({ number: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Bill.countDocuments(filter),
  ]);
  return { data, meta: { page, limit, total } };
}

export async function getBill(ownerId, id) {
  const bill = await Bill.findOne({ _id: id, owner: ownerId });
  if (!bill) throw new ApiError(404, 'NOT_FOUND', 'Bill not found');
  return bill;
}
