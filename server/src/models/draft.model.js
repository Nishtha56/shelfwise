import mongoose from 'mongoose';

// A cart put aside for later. It holds no stock and no prices: both are read from the product
// when the draft is shown, so an old draft never bills an old price.
const draftSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    customerName: { type: String },
    customerPhone: { type: String },
    customerEmail: { type: String },
    items: [
      {
        _id: false,
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        quantity: { type: Number, required: true, min: 1 },
      },
    ],
  },
  { timestamps: true }
);

draftSchema.index({ owner: 1, updatedAt: -1 });

export const Draft = mongoose.model('Draft', draftSchema);
