import mongoose from 'mongoose';

export const REASONS = {
  IN: ['opening', 'purchase', 'customer-return', 'correction'],
  OUT: ['sale', 'damaged', 'expired', 'correction'],
};

const movementSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    type: { type: String, enum: ['IN', 'OUT'], required: true },
    reason: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    quantityAfter: { type: Number, required: true, min: 0 },
    note: { type: String, trim: true, maxlength: 200 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

movementSchema.index({ owner: 1, createdAt: -1 });
movementSchema.index({ product: 1, createdAt: -1 });

export const StockMovement = mongoose.model('StockMovement', movementSchema);
