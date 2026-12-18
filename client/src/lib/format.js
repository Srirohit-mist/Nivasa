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
