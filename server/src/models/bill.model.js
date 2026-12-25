import mongoose from 'mongoose';

// Name, unit and price are copied, so a saved bill never changes when the product does.
const itemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    unit: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    pricePaise: { type: Number, required: true, min: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
    // Cost per unit at the time of sale, for profit. Bills saved before this field existed lack it.
    costPaise: { type: Number, min: 0 },
  },
  { _id: false }
);

const billSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    number: { type: Number, required: true },
    // Sent by the client, so a repeated request cannot bill the same cart twice.
    requestId: { type: String, required: true },
    customerName: { type: String, trim: true, maxlength: 60 },
    items: { type: [itemSchema], required: true },
    totalPaise: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: ['cash'], default: 'cash' },
    cashPaise: { type: Number, required: true, min: 0 },
    changePaise: { type: Number, required: true, min: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

billSchema.index({ owner: 1, number: 1 }, { unique: true });
billSchema.index({ owner: 1, requestId: 1 }, { unique: true });
billSchema.index({ owner: 1, createdAt: -1 });

export const Bill = mongoose.model('Bill', billSchema);
