import { createContext, useContext, useEffect, useState } from 'react';
import { discountedPrice } from '../../utils/format.js';

export const CartContext = createContext(null);
export const useCart = () => useContext(CartContext);

// The server compares expiry dates in UTC, so this does too.
export const isExpired = (p) => Boolean(p.expiryDate) && p.expiryDate.slice(0, 10) < new Date().toISOString().slice(0, 10);

// Lines saved before discounts existed have no listPaise.
export const savedOn = (lines) => lines.reduce((sum, l) => sum + ((l.listPaise ?? l.pricePaise) - l.pricePaise) * l.quantity, 0);

export const isUpi = (bill) => bill.paymentMethod === 'upi';
export const thanks = (bill) => `Paid ${isUpi(bill) ? 'by UPI' : 'in cash'}. Thank you!`;

const toLine = (p, quantity) => ({
  id: p._id,
  name: p.name,
  unit: p.unit,
  pricePaise: discountedPrice(p.sellPaise, p.discountPercent),
  listPaise: p.sellPaise,
  discountPercent: p.discountPercent ?? 0,
  stock: p.quantity,
  quantity: Math.min(Math.max(1, quantity), p.quantity),
});

export const cartTotal = (lines) => lines.reduce((sum, l) => sum + l.pricePaise * l.quantity, 0);

// Cart lines for a draft at today's prices and stock, with a note for everything that had to change.
export function openDraft(draft) {
  const lines = [];
  const notes = [];
  for (const { product: p, quantity } of draft.items) {
    if (!p || p.isArchived) notes.push(`${p?.name ?? 'A product'} is no longer sold, so it was left out`);
    else if (isExpired(p)) notes.push(`${p.name} has expired, so it was left out`);
    else if (p.quantity <= 0) notes.push(`${p.name} is out of stock, so it was left out`);
    else {
      if (p.quantity < quantity) notes.push(`Only ${p.quantity} ${p.unit} of ${p.name} left`);
      lines.push(toLine(p, quantity));
    }
  }
  return { lines, notes };
}

const NO_CUSTOMER = { customerName: '', customerPhone: '', customerEmail: '' };
const EMPTY = { lines: [], customer: NO_CUSTOMER, draftId: null };

// Kept per user in this tab, so a refresh does not empty the cart.
export function useCartState(userId) {
  const key = `cart:${userId}`;
  const [cart, setCart] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key));
      // Carts saved before drafts existed are only a list of lines.
      return Array.isArray(saved) ? { ...EMPTY, lines: saved } : (saved ?? EMPTY);
    } catch {
      return EMPTY;
    }
  });
  useEffect(() => sessionStorage.setItem(key, JSON.stringify(cart)), [key, cart]);

  // An emptied cart lets go of its draft, so the next sale does not remove it.
  const setLines = (change) =>
    setCart((c) => {
      const lines = change(c.lines);
      return { ...c, lines, draftId: lines.length > 0 ? c.draftId : null };
    });

  return {
    ...cart,
    totalPaise: cartTotal(cart.lines),
    savedPaise: savedOn(cart.lines),
    setCustomer: (field, value) => setCart((c) => ({ ...c, customer: { ...c.customer, [field]: value } })),
    load: (draft, lines) =>
      setCart({
        lines,
        draftId: draft._id,
        customer: Object.fromEntries(Object.keys(NO_CUSTOMER).map((field) => [field, draft[field] ?? ''])),
      }),
    add: (product) =>
      setLines((all) =>
        all.some((l) => l.id === product._id)
          ? all.map((l) => (l.id === product._id ? toLine(product, l.quantity + 1) : l))
          : [...all, toLine(product, 1)],
      ),
    setQuantity: (id, quantity) =>
      setLines((all) => all.map((l) => (l.id === id ? { ...l, quantity: Math.min(Math.max(1, quantity), l.stock) } : l))),
    remove: (id) => setLines((all) => all.filter((l) => l.id !== id)),
    // Takes the latest price and stock, and drops what can no longer be sold.
    refresh: (products) =>
      setLines((all) =>
        all.flatMap((l) => {
          const p = products.get(l.id);
          if (p === undefined) return [l];
          return p && p.quantity > 0 && !isExpired(p) ? [toLine(p, l.quantity)] : [];
        }),
      ),
    clear: () => setCart(EMPTY),
  };
}
