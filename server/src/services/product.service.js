import mongoose from 'mongoose';
import { StockMovement } from '../models/movement.model.js';
import { Product } from '../models/product.model.js';
import { ApiError } from '../utils/ApiError.js';
import { expiryWindow } from '../utils/dates.js';

const SORTS = { name: { name: 1 }, quantity: { quantity: 1 }, expiry: { expiryDate: 1 }, newest: { createdAt: -1 } };

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const notFound = () => new ApiError(404, 'NOT_FOUND', 'Product not found');
const ownActive = (ownerId, id) => ({ _id: id, owner: ownerId, isArchived: false });

// These match the dashboard counts in dashboard.service.js.
function statusFilter(status) {
  const { today, soon } = expiryWindow();
  if (status === 'low') return { $expr: { $lte: ['$quantity', '$reorderLevel'] } };
  if (status === 'expired') return { quantity: { $gt: 0 }, expiryDate: { $lt: today } };
  if (status === 'expiring') return { quantity: { $gt: 0 }, expiryDate: { $gte: today, $lte: soon } };
  return {};
}

export async function listProducts(ownerId, { search, category, status, sort, page, limit }) {
  const filter = { owner: ownerId, isArchived: false, ...statusFilter(status) };
  if (category) filter.category = category;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: pattern }, { sku: pattern }];
  }
  const [data, total] = await Promise.all([
    Product.find(filter)
      // Without a collation, "apple" would sort after "Zebra".
      .collation({ locale: 'en' })
      .sort({ ...SORTS[sort], _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Product.countDocuments(filter),
  ]);
  return { data, meta: { page, limit, total } };
}

export async function getProduct(ownerId, id) {
  const product = await Product.findOne(ownActive(ownerId, id));
  if (!product) throw notFound();
  return product;
}

export async function createProduct(ownerId, { openingStock, ...data }) {
  return mongoose.connection.transaction(async (session) => {
    const [product] = await Product.create([{ ...data, owner: ownerId, quantity: openingStock }], { session });
    if (openingStock > 0) {
      await StockMovement.create(
        [
          {
            owner: ownerId,
            product: product._id,
            type: 'IN',
            reason: 'opening',
            quantity: openingStock,
            quantityAfter: openingStock,
          },
        ],
        { session }
      );
    }
    return product;
  });
}

export async function updateProduct(ownerId, id, changes) {
  const product = await Product.findOneAndUpdate(ownActive(ownerId, id), changes, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!product) throw notFound();
  return product;
}

export async function archiveProduct(ownerId, id) {
  const { matchedCount } = await Product.updateOne(ownActive(ownerId, id), { isArchived: true });
  if (!matchedCount) throw notFound();
}

export async function listMovements(ownerId, productId, { page, limit }) {
  await getProduct(ownerId, productId);
  const filter = { owner: ownerId, product: productId };
  const [data, total] = await Promise.all([
    StockMovement.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    StockMovement.countDocuments(filter),
  ]);
  return { data, meta: { page, limit, total } };
}
