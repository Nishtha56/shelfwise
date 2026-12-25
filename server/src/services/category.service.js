import mongoose from 'mongoose';
import { FALLBACK_CATEGORY, Product } from '../models/product.model.js';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';

const MAX_CATEGORIES = 50;

async function load(ownerId, session = null) {
  const user = await User.findById(ownerId).select('categories').session(session);
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in');
  return user;
}

export async function listCategories(ownerId) {
  const [{ categories }, counts] = await Promise.all([
    load(ownerId),
    Product.aggregate([
      { $match: { owner: new mongoose.Types.ObjectId(ownerId), isArchived: false } },
      { $group: { _id: '$category', products: { $sum: 1 } } },
    ]),
  ]);
  const found = new Map(counts.map((c) => [c._id, c.products]));
  return categories.map((name) => ({ name, products: found.get(name) ?? 0 }));
}

export async function addCategory(ownerId, name) {
  return mongoose.connection.transaction(async (session) => {
    const user = await load(ownerId, session);
    const fail = (status, code, message) => new ApiError(status, code, message, [{ field: 'name', message }]);
    if (user.categories.includes(name)) throw fail(409, 'DUPLICATE', 'You already have this category');
    if (user.categories.length >= MAX_CATEGORIES) throw fail(400, 'LIMIT', `You can have up to ${MAX_CATEGORIES} categories`);
    // The fallback stays last in every list.
    user.categories = [...user.categories.filter((c) => c !== FALLBACK_CATEGORY), name, FALLBACK_CATEGORY];
    await user.save({ session });
    return user.categories;
  });
}

// Products in a deleted category, archived ones included, move to the fallback.
export async function deleteCategory(ownerId, name) {
  if (name === FALLBACK_CATEGORY) throw new ApiError(400, 'NOT_ALLOWED', 'This category cannot be deleted');
  return mongoose.connection.transaction(async (session) => {
    const user = await load(ownerId, session);
    if (!user.categories.includes(name)) throw new ApiError(404, 'NOT_FOUND', 'Category not found');
    user.categories = user.categories.filter((c) => c !== name);
    await user.save({ session });
    await Product.updateMany({ owner: ownerId, category: name }, { category: FALLBACK_CATEGORY }, { session });
    return user.categories;
  });
}

// Takes [field, category] pairs, so an upload can report every bad row at once.
export async function checkCategories(ownerId, entries) {
  const { categories } = await load(ownerId);
  const details = entries
    .filter(([, category]) => !categories.includes(category))
    .map(([field, category]) => ({ field, message: `"${category}" is not one of your categories` }));
  if (details.length) throw new ApiError(400, 'UNKNOWN_CATEGORY', 'Choose a category from your list in Settings', details);
}
