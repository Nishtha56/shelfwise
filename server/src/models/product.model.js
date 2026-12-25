import mongoose from 'mongoose';

// What a new shop starts with. Each shop then keeps its own list on its user record.
export const DEFAULT_CATEGORIES = ['grocery', 'dairy', 'snacks', 'beverages', 'household', 'personal-care', 'other'];
export const FALLBACK_CATEGORY = 'other';
export const UNITS = ['pcs', 'kg', 'litre', 'pack', 'box'];

const productSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 30 },
    category: { type: String, maxlength: 30, default: FALLBACK_CATEGORY },
    unit: { type: String, enum: UNITS, default: 'pcs' },
    costPaise: { type: Number, required: true, min: 0 },
    sellPaise: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    quantity: { type: Number, default: 0, min: 0 },
    reorderLevel: { type: Number, default: 5, min: 0 },
    expiryDate: { type: Date, default: null },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

productSchema.index({ owner: 1, sku: 1 }, { unique: true });
productSchema.index({ owner: 1, isArchived: 1, name: 1 });

export const Product = mongoose.model('Product', productSchema);
