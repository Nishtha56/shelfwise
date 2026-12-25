const DAY = 24 * 60 * 60 * 1000;

// An item is usable through its expiry date, so compare against the start of today (UTC).
export function expiryWindow(now = new Date()) {
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  return { today, soon: new Date(today.getTime() + 30 * DAY) };
}
