import { Draft } from '../models/draft.model.js';
import { Product } from '../models/product.model.js';
import { ApiError } from '../utils/ApiError.js';

const MAX_DRAFTS = 50;

export function listDrafts(ownerId) {
  return Draft.find({ owner: ownerId })
    .sort({ updatedAt: -1 })
    .populate('items.product', 'name unit sellPaise discountPercent quantity expiryDate isArchived');
}

// Replaces the draft it was opened from, or adds a new one if that is gone.
export async function saveDraft(ownerId, { draftId, items, ...customer }) {
  const owned = await Product.countDocuments({ _id: { $in: items.map((i) => i.productId) }, owner: ownerId });
  if (owned !== items.length) throw new ApiError(404, 'NOT_FOUND', 'A product in the cart no longer exists');

  const content = { owner: ownerId, ...customer, items: items.map((i) => ({ product: i.productId, quantity: i.quantity })) };
  if (draftId) {
    const replaced = await Draft.findOneAndReplace({ _id: draftId, owner: ownerId }, content, { returnDocument: 'after' });
    if (replaced) return replaced;
  }
  if ((await Draft.countDocuments({ owner: ownerId })) >= MAX_DRAFTS) {
    throw new ApiError(400, 'LIMIT', `You can have up to ${MAX_DRAFTS} drafts. Bill or delete one first`);
  }
  return Draft.create(content);
}

export async function deleteDraft(ownerId, id) {
  const { deletedCount } = await Draft.deleteOne({ _id: id, owner: ownerId });
  if (!deletedCount) throw new ApiError(404, 'NOT_FOUND', 'Draft not found');
}
