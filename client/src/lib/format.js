export const inr = (n) => (n == null ? 'Unknown' : '₹' + Math.round(n).toLocaleString('en-IN'));

export const stars = (r) => {
  const f = Math.max(0, Math.min(5, Math.round(r || 0)));
  return '★'.repeat(f) + '☆'.repeat(5 - f);
};

export const TI = { Apartment: '🏢', Villa: '🏡', PG: '🛏️', Building: '🏙️' };

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^[6-9]\d{9}$/;

export const PWD_RULES = {
  len: (s) => s.length >= 8,
  upper: (s) => /[A-Z]/.test(s),
  lower: (s) => /[a-z]/.test(s),
  digit: (s) => /\d/.test(s),
  spec: (s) => /[!@#$%^&*()\-_+=[\]{};':"\\|,.<>/?]/.test(s),
};
export const isPwdValid = (v) => Object.values(PWD_RULES).every((fn) => fn(v));

export const SP_COLORS = ['#1B3A2F', '#0047AB', '#7B2D8B', '#B45309', '#0E7C4A', '#C09B40', '#B42318', '#0369A1'];
export const SP_ICONS = { Rent: '🏠', Electricity: '⚡', Water: '💧', WiFi: '📶', Gas: '🔥', Groceries: '🛒', Cleaning: '🧹', Other: '📋' };

export const digits = (s) => String(s || '').replace(/\D/g, '');

/* ── Month keys (YYYY-MM) ── */
export const pad2 = (n) => String(n).padStart(2, '0');
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
export const isMonthKey = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || ''));
export const monthName = (key) => {
  if (!isMonthKey(key)) return '';
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
};
export const monthShort = (key) => {
  if (!isMonthKey(key)) return '';
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' });
};
export const shiftMonth = (key, delta) => {
  if (!isMonthKey(key)) return monthKey();
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
};
export const timeAgo = (iso) => {
  const t = new Date(iso).getTime();
  if (!t) return '';
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};
