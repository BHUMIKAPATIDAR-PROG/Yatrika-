export const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const moneyRound = (n) => `₹${Math.round(Number(n || 0)).toLocaleString('en-IN')}`;

const TZ = 'Asia/Kolkata';
export const fmtTime = (d) => new Date(d).toLocaleTimeString('en-IN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: true });
export const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
export const fmtDateLong = (d) => new Date(d).toLocaleDateString('en-IN', { timeZone: TZ, weekday: 'short', day: '2-digit', month: 'short' });
export const fmtDateTime = (d) => `${fmtDate(d)}, ${fmtTime(d)}`;

export const duration = (min) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}h${m ? ` ${String(m).padStart(2, '0')}m` : ''}`;
};

const pad = (n) => String(n).padStart(2, '0');
/** 'YYYY-MM-DD' in IST for a Date (default now) */
export const istDate = (date = new Date()) => {
  const d = new Date(new Date(date).getTime() + 330 * 60000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
export const addDays = (s, n) => {
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
};
export const dateLabel = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short' });
};

/** Mirrors backend/utils/fare.js so the checkout page can preview totals. The server stays authoritative. */
export function computeFare(baseFare, discount = 0) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const disc = Math.min(r2(discount), baseFare);
  const taxes = r2((baseFare - disc) * 0.05);
  const convenienceFee = baseFare > 0 ? Math.min(60, Math.max(15, Math.round(baseFare * 0.02))) : 0;
  return { baseFare, discount: disc, taxes, convenienceFee, total: r2(baseFare - disc + taxes + convenienceFee) };
}

export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
export const statusLabel = (s) => ({ pending_payment: 'Pending payment', confirmed: 'Confirmed', cancelled: 'Cancelled', failed: 'Failed', expired: 'Expired', confirming: 'Confirming' }[s] || cap(s));
