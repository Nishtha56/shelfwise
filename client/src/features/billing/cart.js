import { createContext, useContext, useEffect, useState } from 'react';

export const CartContext = createContext(null);
export const useCart = () => useContext(CartContext);

// The server compares expiry dates in UTC, so this does too.
export const isExpired = (p) => Boolean(p.expiryDate) && p.expiryDate.slice(0, 10) < new Date().toISOString().slice(0, 10);

const toLine = (p, quantity) => ({
  id: p._id,
  name: p.name,
  unit: p.unit,
  pricePaise: p.sellPaise,
  stock: p.quantity,
  quantity: Math.min(Math.max(1, quantity), p.quantity),
});

// Kept per user in this tab, so a refresh does not empty the cart.
export function useCartState(userId) {
  const key = `cart:${userId}`;
  const [lines, setLines] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key)) ?? [];
    } catch {
      return [];
    }
  });
  useEffect(() => sessionStorage.setItem(key, JSON.stringify(lines)), [key, lines]);

  return {
    lines,
    totalPaise: lines.reduce((sum, l) => sum + l.pricePaise * l.quantity, 0),
    add: (product) =>
      setLines((all) =>
        all.some((l) => l.id === product._id)
          ? all.map((l) => (l.id === product._id ? toLine(product, l.quantity + 1) : l))
          : [...all, toLine(product, 1)]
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
        })
      ),
    clear: () => setLines([]),
  };
}
