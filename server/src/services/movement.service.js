import mongoose from 'mongoose';
import { StockMovement } from '../models/movement.model.js';
import { Product } from '../models/product.model.js';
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
