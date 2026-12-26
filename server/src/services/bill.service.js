import mongoose from 'mongoose';
import { Bill } from '../models/bill.model.js';
import { Draft } from '../models/draft.model.js';
import { StockMovement } from '../models/movement.model.js';
import { Product } from '../models/product.model.js';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';
import { expiryWindow } from '../utils/dates.js';
import { escapeRegex } from '../utils/escapeRegex.js';

async function refusal(ownerId, { productId, quantity }, today, session) {
  const product = await Product.findOne({ _id: productId, owner: ownerId, isArchived: false }).session(session);
  if (!product) return new ApiError(404, 'NOT_FOUND', 'A product in the cart no longer exists');
  if (product.expiryDate && product.expiryDate < today) {
    return new ApiError(409, 'EXPIRED', `${product.name} has expired and cannot be sold`);
  }
  if (product.quantity >= quantity) return new ApiError(409, 'CONFLICT', 'Stock changed. Try again');
  return new ApiError(409, 'INSUFFICIENT_STOCK', `Only ${product.quantity} ${product.unit} of ${product.name} in stock`);
}

export async function createBill(
  ownerId,
  { requestId, items, draftId, paymentMethod = 'cash', cashPaise, expectedTotalPaise, ...customer }
) {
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

        // Rounded per unit, the same way as the billing page.
        const pricePaise = Math.round((product.sellPaise * (100 - product.discountPercent)) / 100);
        lines.push({
          product: product._id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          quantity: item.quantity,
          pricePaise,
          listPaise: product.sellPaise,
          discountPercent: product.discountPercent,
          totalPaise: pricePaise * item.quantity,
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
        throw new ApiError(409, 'PRICE_CHANGED', 'A price or discount has changed. Check the new total');
      }
      const isCash = paymentMethod === 'cash';
      if (isCash && cashPaise < totalPaise) throw new ApiError(400, 'INSUFFICIENT_CASH', 'Cash received is less than the total');

      if (draftId) await Draft.deleteOne({ _id: draftId, owner: ownerId }, { session });
      await StockMovement.create(movements, { session, ordered: true });
      const [bill] = await Bill.create(
        [
          {
            owner: ownerId,
            number,
            requestId,
            ...customer,
            items: lines,
            totalPaise,
            paymentMethod,
            cashPaise: isCash ? cashPaise : 0,
            changePaise: isCash ? cashPaise - totalPaise : 0,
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

// Matches part of the customer's name, phone or email, or the whole bill number ("12" or "#12").
function searchFilter(search) {
  if (/^#\d+$/.test(search)) return { number: Number(search.slice(1)) };
  const text = new RegExp(escapeRegex(search), 'i');
  const matches = [{ customerName: text }, { customerEmail: text }];
  if (/^\d+$/.test(search)) matches.push({ number: Number(search) });
  // Phones are saved without spaces. One or two digits would match almost every phone.
  const phone = search.replace(/[\s()-]/g, '');
  if (/^\+?\d{3,}$/.test(phone)) matches.push({ customerPhone: new RegExp(escapeRegex(phone)) });
  return { $or: matches };
}

export async function listBills(ownerId, { search, from, before, minPaise, maxPaise, paymentMethod, page, limit }) {
  // aggregate() does not cast strings to ObjectId the way find() does.
  const filter = { owner: new mongoose.Types.ObjectId(ownerId) };
  if (search) Object.assign(filter, searchFilter(search));
  if (from || before) {
    filter.createdAt = { ...(from && { $gte: new Date(from) }), ...(before && { $lt: new Date(before) }) };
  }
  if (minPaise !== undefined || maxPaise !== undefined) {
    filter.totalPaise = {
      ...(minPaise !== undefined && { $gte: minPaise }),
      ...(maxPaise !== undefined && { $lte: maxPaise }),
    };
  }
  const [data, methods] = await Promise.all([
    Bill.find({ ...filter, ...(paymentMethod && { paymentMethod }) })
      .sort({ number: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Bill.aggregate([
      { $match: filter },
      { $group: { _id: '$paymentMethod', bills: { $sum: 1 }, paise: { $sum: '$totalPaise' } } },
    ]),
  ]);
  // Totals of every matching bill, not only this page. Both payment methods are always
  // counted, so the cards keep their numbers when one of them is chosen.
  const of = (method) => methods.find((m) => m._id === method) ?? { paise: 0, bills: 0 };
  const [cash, upi] = [of('cash'), of('upi')];
  const bills = cash.bills + upi.bills;
  const summary = { bills, totalPaise: cash.paise + upi.paise, cashPaise: cash.paise, upiPaise: upi.paise };
  const total = paymentMethod ? of(paymentMethod).bills : bills;
  return { data, meta: { page, limit, total }, summary };
}

export async function getBill(ownerId, id) {
  const bill = await Bill.findOne({ _id: id, owner: ownerId });
  if (!bill) throw new ApiError(404, 'NOT_FOUND', 'Bill not found');
  return bill;
}
