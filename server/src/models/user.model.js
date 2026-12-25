import mongoose from 'mongoose';
import { DEFAULT_CATEGORIES } from './product.model.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    shopName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    username: { type: String, trim: true, lowercase: true },
    phone: { type: String },
    gstNumber: { type: String },
    // A small image as a data URL. Left out of queries unless asked for.
    picture: { type: String, select: false },
    // Accounts made before this field existed read as the defaults.
    categories: { type: [String], default: () => [...DEFAULT_CATEGORIES] },
    tokenVersion: { type: Number, default: 0 },
    lastBillNo: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Unique only among people who have set one.
userSchema.index({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: 'string' } } });

export const User = mongoose.model('User', userSchema);
