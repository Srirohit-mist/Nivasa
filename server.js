require('dotenv').config();
const express = require('express');
const compression = require('compression');
const path    = require('path');
const crypto  = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const notify = require('./notify');
const registerSplitRoutes = require('./splits');

const app = express();
app.disable('x-powered-by');
app.use(compression());
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
  // The Android app bundles the React build and calls this API from its own origin.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});
app.use(express.json({ limit: '40mb' }));
// React build (client → public). Hashed assets are cached forever.
app.use(express.static(path.join(__dirname, 'public'), {
  index: false,
  setHeaders: (res, filePath) => {
    if (filePath.includes(`${path.sep}assets${path.sep}`)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  },
}));
app.get('/mobile.html', (_req, res) => res.redirect(301, '/'));

/* ═══════════════════════════════════════
   SUPABASE — Admin client (service role)
═══════════════════════════════════════ */
let _supa = null;
function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return { url, serviceKey };
}
function getSupa() {
  if (_supa) return _supa;
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE environment variable.');
  }
  _supa = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  return _supa;
}
const supa = new Proxy({}, {
  get(_target, prop) {
    const client = getSupa();
    const val = client[prop];
    return typeof val === 'function' ? val.bind(client) : val;
  },
});

/* ═══════════════════════════════════════
   REALTIME PUSH — instant app ↔ web sync
   All writes go through this server. After a write we broadcast a tiny
   signal on a public Supabase Realtime channel; clients then re-fetch their
   own authorised data. No row data is sent in the signal, and no database
   RLS or publication changes are needed.
═══════════════════════════════════════ */
const LIVE_TOPIC = 'nivasa-live';
let _broadcastWarned = false;
async function broadcastChange(payload) {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) return;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1200);
    const r = await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: serviceKey, Authorization: 'Bearer ' + serviceKey },
      body: JSON.stringify({
        messages: [{ topic: LIVE_TOPIC, event: 'change', payload: { ...payload, at: Date.now() }, private: false }],
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!r.ok && !_broadcastWarned) {
      _broadcastWarned = true;
      console.warn('Realtime broadcast note:', r.status);
    }
  } catch (e) {
    if (!_broadcastWarned) {
      _broadcastWarned = true;
      console.warn('Realtime broadcast note:', e.message);
    }
  }
}

/* Storage buckets — created once on startup */
async function ensureStorage() {
  const { error } = await supa.storage.createBucket('nivasa-media', {
    public: true,
    fileSizeLimit: 10485760,
    allowedMimeTypes: ['image/jpeg','image/png','image/webp','image/gif','application/pdf'],
  });
  if (error && !error.message.toLowerCase().includes('already exists')) {
    console.warn('Storage note:', error.message);
  } else {
    console.log('📦 Storage bucket "nivasa-media" ready');
  }
  const { error: evidenceError } = await supa.storage.createBucket('nivasa-evidence', {
    public: false,
    fileSizeLimit: 26214400,
    allowedMimeTypes: ['image/jpeg','image/png','image/webp','image/gif','video/mp4','application/pdf'],
  });
  if (evidenceError && !evidenceError.message.toLowerCase().includes('already exists')) {
    console.warn('Private evidence storage note:', evidenceError.message);
  } else {
    console.log('🔒 Private evidence storage ready');
  }
}

let storageInitPromise = null;
function ensureStorageOnce() {
  if (!storageInitPromise) {
    storageInitPromise = ensureStorage().catch(err => {
      storageInitPromise = null;
      console.warn('Storage note:', err.message);
    });
  }
  return storageInitPromise;
}

app.get('/api/health', (_req, res) => {
  const { url, serviceKey } = getSupabaseConfig();
  const missing = [];
  if (!url) missing.push('SUPABASE_URL');
  if (!serviceKey) missing.push('SUPABASE_SERVICE_ROLE');
  res.json({ ok: true, service: 'nivasa', supabaseConfigured: missing.length === 0, missing, realtime: 'broadcast', notifications: notify.notificationConfig() });
});

// Public browser config (anon key is designed to be public; RLS protects data).
app.get('/api/config', (_req, res) => {
  res.json({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnon: process.env.SUPABASE_ANON || '',
  });
});

/* ═══════════════════════════════════════
   AUTH MIDDLEWARE — verify Supabase JWT
═══════════════════════════════════════ */
const ADMIN_EMAILS = String(process.env.ADMIN_EMAILS || 'srirohitadnose@gmail.com')
  .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

async function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '').trim();
  if (!token) return res.status(401).json({ error: 'Not authenticated.' });
  const { data: { user }, error } = await supa.auth.getUser(token);
  if (error || !user) return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  const meta = user.app_metadata || {};
  const banned = meta.banned === true || (user.banned_until && new Date(user.banned_until) > new Date());
  if (banned) {
    return res.status(403).json({ banned: true, error: meta.ban_reason ? `Your account is banned: ${meta.ban_reason}` : 'Your account has been banned by the admin.' });
  }
  const { data: profile } = await supa.from('profiles').select('*').eq('id', user.id).single();
  const isAdmin = meta.is_admin === true || ADMIN_EMAILS.includes(String(user.email || '').toLowerCase());
  const avatarUrl = user.user_metadata?.avatar_url || null;
  req.userMeta = user.user_metadata || {};
  req.user = { id: user.id, email: user.email, ...(profile || {}), avatarUrl, isAdmin, banned: false };
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user?.isAdmin) return res.status(403).json({ error: 'Admin access only.' });
  next();
}

/* Every account can use both modes (tenant and landlord). Data is always
   scoped to the signed-in user, so these guards only require a session.
   The profile role is the starting mode, not an access limit. */
function requireLandlord(_req, _res, next) {
  next();
}

function requireTenant(_req, _res, next) {
  next();
}

/* ═══════════════════════════════════════
   PROFILE ENDPOINTS
═══════════════════════════════════════ */

// GET /api/profile — get current user profile
app.get('/api/profile', auth, async (req, res) => {
  res.json({ user: req.user });
});

// POST /api/profile — create or update profile (called after signup/OAuth or PFP/details edit)
app.post('/api/profile', auth, async (req, res) => {
  try {
    const { name, phone, role, termsAccepted, privacyAccepted, avatarUrl } = req.body || {};
    if (role != null && role !== '' && !['tenant','landlord'].includes(role)) return res.status(400).json({ error: 'Role must be tenant or landlord.' });
    const startRole = role || req.user.role || 'tenant';
    const nextName = name !== undefined ? ((name || '').trim() || req.user.email.split('@')[0]) : (req.user.name || req.user.email.split('@')[0]);
    const nextPhone = phone !== undefined ? (phone || '').replace(/\D/g, '') : (req.user.phone || '');
    const { data, error } = await supa.from('profiles').upsert({
      id: req.user.id,
      name: nextName,
      phone: nextPhone,
      role: startRole,
      terms_accepted_at: termsAccepted ? new Date().toISOString() : req.user.terms_accepted_at || null,
      privacy_accepted_at: privacyAccepted ? new Date().toISOString() : req.user.privacy_accepted_at || null,
    }, { onConflict: 'id' }).select().single();
    if (error) throw error;

    let nextAvatarUrl = req.user.avatarUrl || null;
    if (avatarUrl !== undefined) {
      const cleanAvatar = avatarUrl ? String(avatarUrl).trim().slice(0, 1200) : null;
      const { error: metaErr } = await supa.auth.admin.updateUserById(req.user.id, {
        user_metadata: { ...(req.userMeta || {}), avatar_url: cleanAvatar },
      });
      if (metaErr) throw metaErr;
      nextAvatarUrl = cleanAvatar;
    }

    await broadcastChange({ kind: 'admin', action: 'profile_updated', userId: req.user.id });
    res.json({ user: { id: req.user.id, email: req.user.email, ...data, avatarUrl: nextAvatarUrl, isAdmin: !!req.user.isAdmin, banned: false } });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ═══════════════════════════════════════
   HELPERS — DealGuard & Enrichment
═══════════════════════════════════════ */
const DAY    = 86400000;
const inr    = n => '₹' + Math.round(n).toLocaleString('en-IN');
const median = a => { const s=[...a].sort((x,y)=>x-y),m=s.length>>1; return s.length%2?s[m]:(s[m-1]+s[m])/2; };

const LOCALITY_COORDS = {
  'Gachibowli':    { lat:17.4401,lng:78.3489 }, 'Kondapur':     { lat:17.4623,lng:78.3571 },
  'Madhapur':      { lat:17.4504,lng:78.3799 }, 'Miyapur':      { lat:17.4969,lng:78.3293 },
  'Banjara Hills': { lat:17.4108,lng:78.4321 }, 'Jubilee Hills':{ lat:17.4244,lng:78.4098 },
  'HITEC City':    { lat:17.4471,lng:78.3748 }, 'Kukatpally':   { lat:17.4849,lng:78.3972 },
  'Ameerpet':      { lat:17.4358,lng:78.4466 }, 'Manikonda':    { lat:17.4054,lng:78.3893 },
  'Nanakramguda':  { lat:17.4262,lng:78.3461 }, 'Begumpet':     { lat:17.4432,lng:78.4683 },
};

/* ── Location helpers: geocoding, exact map pin, nearest search ── */
const NOMINATIM_UA = 'NivasaRentalApp/1.0 (https://nivasa-tau.vercel.app)';
const geoCache = new Map();
let geoLastCallAt = 0;
const sleepMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const normKey = (s) => String(s || '').trim().toLowerCase();

async function nominatimSearch(query) {
  const q = String(query || '').trim();
  const key = normKey(q);
  if (!key || key.length < 3) return null;
  const cached = geoCache.get(key);
  if (cached && Date.now() - cached.at < 86400000) return cached.value;
  const wait = Math.max(0, 1150 - (Date.now() - geoLastCallAt));
  if (wait) await sleepMs(wait);
  geoLastCallAt = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '1');
    url.searchParams.set('countrycodes', 'in');
    url.searchParams.set('q', q);
    const r = await fetch(url, { headers: { 'User-Agent': NOMINATIM_UA, 'Accept-Language': 'en' }, signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) return null;
    const arr = await r.json();
    const x = Array.isArray(arr) ? arr[0] : null;
    const value = x && Number.isFinite(+x.lat) && Number.isFinite(+x.lon) ? {
      lat: +x.lat,
      lng: +x.lon,
      displayName: String(x.display_name || '').slice(0, 200),
      state: String(x.address?.state || x.address?.region || '').trim(),
      city: String(x.address?.city || x.address?.town || x.address?.state_district || x.address?.county || '').trim(),
      pincode: String(x.address?.postcode || '').trim(),
    } : null;
    if (geoCache.size > 500) geoCache.clear();
    geoCache.set(key, { at: Date.now(), value });
    return value;
  } catch { return null; }
}

/* Resolve a free-text place (locality, city or 6-digit PIN code) for search. */
async function geocodeQuery(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (/^[1-9]\d{5}$/.test(t)) {
    const pin = await nominatimSearch(`${t}, India`);
    if (pin) return { ...pin, pincode: t };
  }
  return (await nominatimSearch(`${t}, India`)) || (await nominatimSearch(t));
}

/* Resolve a landlord's address. Tries the street address first, then the
   locality + PIN code, so the result is as close to the home as possible. */
async function geocodeListing({ address = '', locality = '', city = '', state = '', pincode = '' } = {}) {
  const pin = String(pincode || '').trim();
  const loc = String(locality || '').trim();
  const cty = String(city || '').trim();
  const st = String(state || '').trim();
  const addr = String(address || '').trim();
  const queries = [];
  if (addr) queries.push([addr, loc, cty, st, pin].filter(Boolean).join(', '));
  if (loc || pin) queries.push([loc, cty, st, pin].filter(Boolean).join(', '));
  if (pin) queries.push([pin, cty || loc, st, 'India'].filter(Boolean).join(', '));
  if (loc) queries.push([loc, cty, st, 'India'].filter(Boolean).join(', '));
  const seen = new Set();
  for (const q of queries) {
    const k = normKey(q);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const g = await nominatimSearch(q);
    if (g) {
      return { ...g, pincode: pin || g.pincode || '', city: cty || g.city || '', state: st || g.state || '' };
    }
  }
  return null;
}

function localityCoord(name) {
  const want = normKey(name);
  if (!want) return null;
  const key = Object.keys(LOCALITY_COORDS).find((k) => normKey(k) === want);
  return key ? LOCALITY_COORDS[key] : null;
}
function listingCoords(l) {
  const hasLat = l.lat !== '' && l.lat != null && Number.isFinite(+l.lat);
  const hasLng = l.lng !== '' && l.lng != null && Number.isFinite(+l.lng);
  if (hasLat && hasLng) return { lat: +l.lat, lng: +l.lng, exact: true };
  const c = localityCoord(l.locality) || { lat: 17.4431, lng: 78.3756 };
  return {
    lat: c.lat + (((l.id * 7) % 19) - 9) * 0.003,
    lng: c.lng + (((l.id * 13) % 19) - 9) * 0.003,
    exact: false,
  };
}
function listingState(l) {
  if (l.state) return String(l.state).trim();
  if (localityCoord(l.locality)) return 'Telangana';
  return '';
}
function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const sameState = (a, b) => normKey(a) !== '' && normKey(a) === normKey(b);

/* Convert snake_case DB row → camelCase listing object.
   The JSONB column nearby_places also stores booking data (unitsTotal, unitsBooked)
   so no database migration is needed. Older rows hold a plain array of places. */
function cleanDeal(d) {
  if (!d || typeof d !== 'object') return null;
  const title = String(d.title || '').trim().slice(0, 80);
  const discountText = String(d.discountText || '').trim().slice(0, 48);
  const badge = String(d.badge || '').trim().slice(0, 32);
  const validUntil = d.validUntil ? String(d.validUntil).trim().slice(0, 20) : '';
  if (!title && !discountText && !badge) return null;
  return {
    title: title || discountText || 'Special Deal',
    discountText: discountText || title,
    badge: badge || 'DEAL',
    validUntil,
  };
}

function listingMeta(r) {
  const np = r?.nearby_places;
  return (np && !Array.isArray(np) && typeof np === 'object') ? np : {};
}
function fromDb(r) {
  const meta = listingMeta(r);
  const np = r.nearby_places;
  const nearbyPlaces = Array.isArray(np) ? np : (Array.isArray(meta.places) ? meta.places : []);
  const unitsTotal = Math.max(1, Number(meta.unitsTotal) || 1);
  const unitsBooked = Math.min(unitsTotal, Math.max(0, Number(meta.unitsBooked) || 0));
  const unitNumber = String(meta.unitNumber || '').trim();
  const unitLabels = Array.isArray(meta.unitLabels) ? meta.unitLabels : [];
  const deal = cleanDeal(meta.deal);
  return {
    id: r.id, title: r.title, locality: r.locality, address: r.address || r.locality,
    pincode: String(meta.pincode || '').trim(), city: String(meta.city || '').trim(), state: String(meta.state || '').trim(),
    lat: (meta.lat === '' || meta.lat == null || !Number.isFinite(+meta.lat)) ? null : +meta.lat,
    lng: (meta.lng === '' || meta.lng == null || !Number.isFinite(+meta.lng)) ? null : +meta.lng,
    locationLabel: String(meta.locationLabel || '').trim(),
    type: r.type || 'Apartment', bhk: r.bhk, furnishing: r.furnishing || 'Unfurnished',
    rent: r.rent, maintenance: r.maintenance || 0, parking: r.parking || 0,
    deposit: r.deposit, brokerage: r.brokerage || 0,
    oneTimeFees: r.one_time_fees || 0, utilitiesEst: r.utilities_est || 0,
    commuteMins: r.commute_mins, amenities: r.amenities || [],
    reconfirmedOn: r.reconfirmed_on, photoCount: r.photo_count || 0,
    photoUrls: r.photo_urls || [], verification: r.verification || 'Not yet verified',
    description: r.description || '', carpetArea: r.carpet_area,
    floor: r.floor_num, totalFloors: r.total_floors, facing: r.facing || '',
    ageYears: r.age_years == null ? null : r.age_years, society: r.society || r.title,
    availableFrom: r.available_from, ownerName: r.owner_name || 'Owner',
    ownerPhone: r.owner_phone || '', ownerId: r.owner_id,
    rating: r.rating || 0, reviewCount: r.review_count || 0,
    reviews: Array.isArray(r.reviews) ? r.reviews : [], nearbyPlaces,
    unitsTotal, unitsBooked, availableUnits: unitsTotal - unitsBooked,
    isBooked: unitsBooked >= unitsTotal,
    unitNumber, unitLabels,
    deal,
    priceTrend: r.price_trend || [], tags: r.tags || [],
  };
}

function mergeListingMeta(r, patch) {
  const meta = { ...listingMeta(r), ...patch };
  if (Array.isArray(r.nearby_places) && !meta.places) meta.places = r.nearby_places;
  if (!meta.places) meta.places = [];
  return meta;
}

/* Convert database enquiry fields to the client-facing shape. */
function enquiryFromDb(r) {
  return {
    id: r.id,
    listingId: r.listing_id,
    tenantId: r.tenant_id,
    name: r.name,
    phone: r.phone,
    message: r.message || '',
    status: (!r.status || r.status === 'New') ? 'pending' : r.status,
    sentAt: r.sent_at,
  };
}

function dealGuard(l) {
  const confirmed = l.rent + l.maintenance + l.parking;
  const estimatedTotal = confirmed + l.utilitiesEst;
  const upfront = l.deposit == null ? null : l.deposit + l.brokerage + l.oneTimeFees;
  return {
    monthly: { confirmed, utilitiesEstimate: l.utilitiesEst, estimatedTotal },
    upfront: { total: upfront, status: l.deposit == null ? 'Deposit not disclosed' : 'Disclosed by listing' },
    perPersonEstimate: Math.round(estimatedTotal / Math.max(1, l.bhk)),
  };
}

function computeFlags(l, allListings) {
  const f = [];
  if (l.deposit == null) f.push({ sev:'warn', msg:'Security deposit not disclosed. Ask before visiting.' });
  else if (l.deposit > l.rent * 10) f.push({ sev:'review', msg:`Deposit is ${(l.deposit/l.rent).toFixed(1)}x rent — unusually high. Verify.` });
  const peers = allListings.filter(x=>x.id!==l.id&&x.locality===l.locality&&x.bhk===l.bhk).map(x=>x.rent);
  if (peers.length) { const m=median(peers); if(l.rent>1.5*m) f.push({sev:'review',msg:`Rent is ${Math.round((l.rent/m-1)*100)}% above similar listings in ${l.locality}.`}); }
  const days = l.reconfirmedOn ? Math.floor((Date.now()-new Date(l.reconfirmedOn))/DAY) : 999;
  if (days > 30) f.push({ sev:'info', msg:`Availability last reconfirmed ${days} days ago.` });
  if (!l.photoCount && !l.photoUrls?.length) f.push({ sev:'info', msg:'No photos provided.' });
  return f;
}

function enrich(l, allListings) {
  const coords = listingCoords(l);
  return {
    ...l,
    lat: coords.lat,
    lng: coords.lng,
    exactLocation: coords.exact,
    state: l.state || listingState(l),
    city: l.city || (localityCoord(l.locality) ? 'Hyderabad' : ''),
    dealGuard: dealGuard(l),
    flags: computeFlags(l, allListings),
  };
}

async function fetchAll() {
  const { data, error } = await supa.from('listings').select('*').order('id');
  if (error) throw error;
  return (data || []).map(fromDb);
}

/* A listing is public only while at least one home is free. */
const isAvailable = (l) => (l.unitsBooked || 0) < (l.unitsTotal || 1);

/* ═══════════════════════════════════════
   LISTING ENDPOINTS
═══════════════════════════════════════ */

// GET /api/listings — search + filter (+ location filter with nearest fallback)
app.get('/api/listings', async (req, res) => {
  try {
    const { q='', loc='', maxRent, bhk, type, furnishing, noBrokerage } = req.query;
    let query = supa.from('listings').select('*').order('id');
    if (maxRent)              query = query.lte('rent', +maxRent);
    if (bhk)                  query = query.eq('bhk', +bhk);
    if (type)                 query = query.eq('type', type);
    if (furnishing)           query = query.eq('furnishing', furnishing);
    if (noBrokerage === '1')  query = query.eq('brokerage', 0);
    const { data, error } = await query;
    if (error) throw error;
    const term = String(q || '').trim().toLowerCase();
    let listings = (data||[]).map(fromDb).filter(isAvailable);
    if (term) {
      /* Match listing name (title), locality, or society cleanly:
         - For 1-character queries (e.g. "r"), require title/locality/society to start with that character.
         - For 2+ characters, match full prefix or word prefix on title, locality, or society. */
      const prefixOrWord = (f, exact, prefix, word) => {
        if (!f) return 0;
        if (f === term) return exact;
        if (f.startsWith(term)) return prefix;
        if (term.length >= 2 && f.split(/[\s,./-]+/).some(w => w.startsWith(term))) return word;
        return 0;
      };
      const scored = [];
      for (const l of listings) {
        const title = String(l.title || '').toLowerCase();
        const loc = String(l.locality || '').toLowerCase();
        const soc = String(l.society || '').toLowerCase();
        const score = Math.max(
          prefixOrWord(title, 140, 120, 90),
          prefixOrWord(loc, 110, 95, 75),
          prefixOrWord(soc, 80, 65, 50),
        );
        if (score) scored.push({ l, score });
      }
      scored.sort((a, b) => b.score - a.score || a.l.id - b.l.id);
      listings = scored.map(x => x.l);
    }

    /* Location filter: exact matches first; otherwise nearest homes in the
       same state. When the state has no available homes at all, say so. */
    const locTerm = String(loc || '').trim();
    let location = null;
    if (locTerm) {
      const tokens = locTerm.toLowerCase().split(/[\s,./-]+/).filter((t) => t.length >= 2);
      const fieldsOf = (l) => [l.title, l.locality, l.society, l.address, l.city, l.state, l.pincode].map((x) => String(x || '').toLowerCase());
      const exact = tokens.length
        ? listings.filter((l) => { const f = fieldsOf(l); return tokens.every((t) => f.some((x) => x.includes(t))); })
        : [];
      if (exact.length) {
        listings = exact;
        const states = [...new Set(exact.map(listingState).filter(Boolean))];
        location = { requested: locTerm, exact: true, state: states.length === 1 ? states[0] : '', count: exact.length };
      } else {
        const geo = await geocodeQuery(locTerm);
        if (!geo) {
          listings = [];
          location = { requested: locTerm, exact: false, notice: 'not_found' };
        } else {
          const reqState = geo.state || '';
          const pool = reqState ? listings.filter((l) => sameState(listingState(l), reqState)) : listings;
          if (!pool.length) {
            const allAvailable = (await fetchAll()).filter(isAvailable);
            const stateHasHomes = reqState ? allAvailable.some((l) => sameState(listingState(l), reqState)) : allAvailable.length > 0;
            listings = [];
            location = stateHasHomes
              ? { requested: locTerm, exact: false, notice: 'no_match', state: reqState, city: geo.city || '' }
              : { requested: locTerm, exact: false, notice: 'not_available_in_state', state: reqState, city: geo.city || '' };
          } else {
            const ranked = pool
              .map((l) => { const c = listingCoords(l); return { l, d: haversineKm(geo.lat, geo.lng, c.lat, c.lng) }; })
              .sort((a, b) => a.d - b.d);
            const nearest = ranked.slice(0, 12);
            const distances = {};
            nearest.forEach((x) => { distances[x.l.id] = Math.round(x.d * 10) / 10; });
            listings = nearest.map((x) => x.l);
            location = {
              requested: locTerm, exact: false, notice: 'nearest', state: reqState, city: geo.city || '',
              origin: { lat: geo.lat, lng: geo.lng },
              maxKm: nearest.length ? Math.ceil(Math.max(...nearest.map((x) => x.d))) : 0,
              distances,
            };
          }
        }
      }
    }

    const out = listings.map((l) => {
      const e = enrich(l, listings);
      if (location?.distances && location.distances[l.id] != null) e.distanceKm = location.distances[l.id];
      return e;
    });
    res.json(location ? { items: out, location } : out);
  } catch (e) { console.error(e); res.status(500).json({ error: e.message }); }
});

// GET /api/geocode — resolve a typed place or a landlord address to map coordinates
app.get('/api/geocode', async (req, res) => {
  try {
    const { q, address, locality, city, state, pincode } = req.query;
    const g = q
      ? await geocodeQuery(q)
      : await geocodeListing({ address, locality, city, state, pincode });
    if (!g) return res.json({ found: false });
    res.json({
      found: true,
      lat: g.lat, lng: g.lng, state: g.state || '', city: g.city || '', pincode: g.pincode || '',
      displayName: g.displayName || '',
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/listings/:id — single listing with full detail
app.get('/api/listings/:id', async (req, res) => {
  try {
    const { data, error } = await supa.from('listings').select('*').eq('id', +req.params.id).single();
    if (error || !data) return res.status(404).json({ error: 'Not found' });
    const all = await fetchAll();
    res.json(enrich(fromDb(data), all));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/listings — create listing (landlord, after DigiLocker)
app.post('/api/listings', auth, requireLandlord, async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.title || !b.locality || !(+b.rent > 0) || !(+b.bhk > 0))
      return res.status(400).json({ error: 'Missing: title, locality, rent, bhk' });
    const address = String(b.address || '').trim();
    const pincode = String(b.pincode || '').trim();
    const city = String(b.city || '').trim();
    const stateName = String(b.state || '').trim();
    if (!address) return res.status(400).json({ error: 'Add the full street address / landmark.' });
    if (!/^[1-9]\d{5}$/.test(pincode)) return res.status(400).json({ error: 'Enter a valid 6-digit PIN code.' });
    if (!city || !stateName) return res.status(400).json({ error: 'Add the city and state.' });
    let lat = (b.lat === '' || b.lat == null) ? NaN : +b.lat;
    let lng = (b.lng === '' || b.lng == null) ? NaN : +b.lng;
    let geo = null;
    /* Prefer the exact pin chosen by the landlord on the map. Otherwise
       geocode the address and refuse listings we cannot place on the map. */
    if (!(Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 38 && lng >= 68 && lng <= 98)) {
      lat = NaN; lng = NaN;
      geo = await geocodeListing({ address, locality: b.locality, city, state: stateName, pincode });
      if (!geo) return res.status(422).json({ error: 'We could not find this address on the map. Check the address or PIN code, or pick the exact spot on the map in the form.' });
      lat = geo.lat; lng = geo.lng;
    }
    const num = v => (v===''||v==null ? 0 : +v);
    const { data, error } = await supa.from('listings').insert({
      owner_id: req.user.id,
      title: b.title, locality: b.locality, address: address || b.locality,
      type: b.type || 'Apartment', bhk: +b.bhk, furnishing: b.furnishing || 'Unfurnished',
      rent: +b.rent, maintenance: num(b.maintenance), parking: num(b.parking),
      deposit: (b.deposit===''||b.deposit==null) ? null : +b.deposit,
      brokerage: num(b.brokerage), one_time_fees: num(b.oneTimeFees||b.one_time_fees),
      utilities_est: num(b.utilitiesEst||b.utilities_est),
      commute_mins: b.commuteMins ? +b.commuteMins : null,
      amenities: Array.isArray(b.amenities) ? b.amenities : [],
      reconfirmed_on: new Date().toISOString().slice(0,10),
      photo_count: Array.isArray(b.photoUrls) ? b.photoUrls.length : 0,
      photo_urls: Array.isArray(b.photoUrls) ? b.photoUrls : [], verification: 'Not yet verified',
      description: b.description || '',
      carpet_area: num(b.carpetArea), floor_num: (b.floor===''||b.floor==null) ? null : +b.floor,
      total_floors: (b.totalFloors===''||b.totalFloors==null) ? null : +b.totalFloors,
      facing: b.facing || '', age_years: (b.ageYears===''||b.ageYears==null) ? null : +b.ageYears,
      society: b.society || b.title,
      available_from: b.availableFrom || new Date().toISOString().slice(0,10),
      owner_name: b.ownerName || req.user.name || 'Owner',
      owner_phone: b.ownerPhone || req.user.phone || '',
      rating: 0, review_count: 0, reviews: [],
      nearby_places: {
        places: [],
        unitsTotal: Math.max(1, Math.trunc(+b.unitsTotal) || 1),
        unitsBooked: Math.min(Math.max(1, Math.trunc(+b.unitsTotal) || 1), Math.max(0, Math.trunc(+b.unitsBooked) || 0)),
        ...(b.unitNumber ? { unitNumber: String(b.unitNumber).trim().slice(0, 40) } : {}),
        ...(Array.isArray(b.unitLabels) && b.unitLabels.length
          ? { unitLabels: b.unitLabels.map((u) => String(u || '').trim()).filter(Boolean).slice(0, 500) }
          : {}),
        ...(cleanDeal(b.deal) ? { deal: cleanDeal(b.deal) } : {}),
        lat, lng, pincode, city, state: stateName,
        locationLabel: String(geo?.displayName || b.locationLabel || '').slice(0, 200),
      },
      price_trend: [+b.rent,+b.rent,+b.rent,+b.rent,+b.rent,+b.rent], tags: [],
    }).select().single();
    if (error) throw error;
    await broadcastChange({ kind: 'listing', action: 'created', id: data.id });
    const all = await fetchAll();
    res.status(201).json(enrich(fromDb(data), all));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// PATCH /api/listings/:id — landlord edits their own listing
app.patch('/api/listings/:id', auth, requireLandlord, async (req, res) => {
  try {
    const { data: row, error: findErr } = await supa.from('listings').select('*').eq('id', +req.params.id).maybeSingle();
    if (findErr) throw findErr;
    if (!row) return res.status(404).json({ error: 'Listing not found.' });
    if (row.owner_id !== req.user.id) return res.status(403).json({ error: 'Not your listing.' });
    const b = req.body || {};
    const numOr = (v, prev) => (v === undefined ? prev : (v === '' || v === null ? null : +v));
    const zeroOr = (v, prev) => (v === undefined ? prev : (v === '' || v === null ? 0 : +v));
    const meta = listingMeta(row);
    let geoPatch = {};
    if (b.pincode !== undefined && !/^[1-9]\d{5}$/.test(String(b.pincode || '').trim())) return res.status(400).json({ error: 'Enter a valid 6-digit PIN code.' });
    if (b.lat != null && b.lng != null && Number.isFinite(+b.lat) && Number.isFinite(+b.lng) && +b.lat >= 6 && +b.lat <= 38 && +b.lng >= 68 && +b.lng <= 98) {
      geoPatch = { lat: +b.lat, lng: +b.lng, ...(b.locationLabel !== undefined ? { locationLabel: String(b.locationLabel || '').slice(0, 200) } : {}) };
    } else if (b.address !== undefined || b.pincode !== undefined || b.locality !== undefined) {
      const g = await geocodeListing({
        address: b.address !== undefined ? b.address : row.address,
        locality: b.locality !== undefined ? b.locality : row.locality,
        city: b.city !== undefined ? b.city : meta.city,
        state: b.state !== undefined ? b.state : meta.state,
        pincode: b.pincode !== undefined ? b.pincode : meta.pincode,
      });
      if (g) geoPatch = {
        lat: g.lat, lng: g.lng,
        ...(b.pincode === undefined && g.pincode ? { pincode: g.pincode } : {}),
        ...(b.city === undefined && g.city ? { city: g.city } : {}),
        ...(b.state === undefined && g.state ? { state: g.state } : {}),
        ...(g.displayName ? { locationLabel: g.displayName } : {}),
      };
    }
    const unitsTotal = b.unitsTotal !== undefined ? Math.max(1, Math.min(500, Math.trunc(+b.unitsTotal) || 1)) : Math.max(1, Number(meta.unitsTotal) || 1);
    const unitsBooked = Math.min(unitsTotal, Math.max(0, b.unitsBooked !== undefined ? (Math.trunc(+b.unitsBooked) || 0) : (Number(meta.unitsBooked) || 0)));
    const patch = {
      title: b.title != null ? String(b.title).trim() || row.title : row.title,
      locality: b.locality != null ? String(b.locality).trim() || row.locality : row.locality,
      address: b.address !== undefined ? String(b.address || '').trim() || row.locality : row.address,
      type: b.type || row.type,
      bhk: b.bhk != null ? (+b.bhk || row.bhk) : row.bhk,
      furnishing: b.furnishing || row.furnishing,
      rent: b.rent != null ? (+b.rent || row.rent) : row.rent,
      maintenance: zeroOr(b.maintenance, row.maintenance),
      parking: zeroOr(b.parking, row.parking),
      deposit: numOr(b.deposit, row.deposit),
      brokerage: zeroOr(b.brokerage, row.brokerage),
      utilities_est: zeroOr(b.utilitiesEst, row.utilities_est),
      carpet_area: zeroOr(b.carpetArea, row.carpet_area),
      floor_num: numOr(b.floor, row.floor_num),
      total_floors: numOr(b.totalFloors, row.total_floors),
      facing: b.facing !== undefined ? String(b.facing || '') : row.facing,
      age_years: numOr(b.ageYears, row.age_years),
      society: b.society !== undefined ? String(b.society || '').trim() || row.title : row.society,
      available_from: b.availableFrom !== undefined ? (b.availableFrom || row.available_from) : row.available_from,
      description: b.description !== undefined ? String(b.description || '') : row.description,
      amenities: Array.isArray(b.amenities) ? b.amenities : row.amenities,
      photo_urls: Array.isArray(b.photoUrls) ? b.photoUrls : row.photo_urls,
      photo_count: Array.isArray(b.photoUrls) ? b.photoUrls.length : row.photo_count,
      nearby_places: mergeListingMeta(row, {
        unitsTotal,
        unitsBooked,
        ...(b.unitNumber !== undefined ? { unitNumber: String(b.unitNumber || '').trim().slice(0, 40) } : {}),
        ...(b.unitLabels !== undefined
          ? { unitLabels: Array.isArray(b.unitLabels) ? b.unitLabels.map((u) => String(u || '').trim()).filter(Boolean).slice(0, 500) : [] }
          : {}),
        ...(b.deal !== undefined ? { deal: cleanDeal(b.deal) } : {}),
        ...(b.pincode !== undefined ? { pincode: String(b.pincode || '').trim() } : {}),
        ...(b.city !== undefined ? { city: String(b.city || '').trim() } : {}),
        ...(b.state !== undefined ? { state: String(b.state || '').trim() } : {}),
        ...geoPatch,
      }),
    };
    const { data, error } = await supa.from('listings').update(patch).eq('id', row.id).select().single();
    if (error) throw error;
    await broadcastChange({ kind: 'listing', action: 'updated', id: row.id });
    const all = await fetchAll();
    res.json(enrich(fromDb(data), all));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// PATCH /api/listings/:id/deal — landlord adds, updates, or clears a property's promotional deal
app.patch('/api/listings/:id/deal', auth, requireLandlord, async (req, res) => {
  try {
    const { data: row, error: findErr } = await supa.from('listings').select('*').eq('id', +req.params.id).maybeSingle();
    if (findErr) throw findErr;
    if (!row) return res.status(404).json({ error: 'Listing not found.' });
    if (row.owner_id !== req.user.id) return res.status(403).json({ error: 'Not your listing.' });
    const nextDeal = req.body?.clear ? null : cleanDeal(req.body?.deal ?? req.body);
    const { data, error } = await supa.from('listings')
      .update({ nearby_places: mergeListingMeta(row, { deal: nextDeal }) })
      .eq('id', row.id).select().single();
    if (error) throw error;
    await broadcastChange({ kind: 'listing', action: 'deal-updated', id: row.id });
    const all = await fetchAll();
    res.json(enrich(fromDb(data), all));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// DELETE /api/listings/:id
app.delete('/api/listings/:id', auth, requireLandlord, async (req, res) => {
  try {
    const { data: deleted, error } = await supa.from('listings').delete()
      .eq('id', +req.params.id).eq('owner_id', req.user.id).select('id');
    if (error) throw error;
    if (!deleted || !deleted.length) return res.status(404).json({ error: 'Listing not found.' });

    await broadcastChange({ kind: 'listing', action: 'deleted', id: +req.params.id });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// PATCH /api/listings/:id/booking — landlord marks a home booked or free.
// When every home is booked the listing is hidden from tenants until one is freed.
app.patch('/api/listings/:id/booking', auth, requireLandlord, async (req, res) => {
  try {
    const { data: row, error: findErr } = await supa.from('listings').select('*').eq('id', +req.params.id).maybeSingle();
    if (findErr) throw findErr;
    if (!row) return res.status(404).json({ error: 'Listing not found.' });
    if (row.owner_id !== req.user.id) return res.status(403).json({ error: 'Not your listing.' });
    const meta = listingMeta(row);
    const currentTotal = Math.max(1, Number(meta.unitsTotal) || 1);
    const currentBooked = Math.min(currentTotal, Math.max(0, Number(meta.unitsBooked) || 0));
    const b = req.body || {};
    const unitsTotal = Math.max(1, Math.min(500, Math.trunc(+b.unitsTotal ?? currentTotal) || currentTotal));
    let unitsBooked;
    if (b.action === 'book') unitsBooked = currentBooked + 1;
    else if (b.action === 'release') unitsBooked = currentBooked - 1;
    else if (b.unitsBooked != null) unitsBooked = Math.trunc(+b.unitsBooked) || 0;
    else unitsBooked = currentBooked;
    unitsBooked = Math.min(unitsTotal, Math.max(0, unitsBooked));
    const nextMeta = mergeListingMeta(row, { unitsTotal, unitsBooked });
    const { data, error } = await supa.from('listings').update({ nearby_places: nextMeta }).eq('id', row.id).select().single();
    if (error) throw error;
    await broadcastChange({ kind: 'listing', action: 'booking', id: row.id });
    const all = await fetchAll();
    res.json(enrich(fromDb(data), all));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ═══════════════════════════════════════
   LANDLORD ENDPOINTS
═══════════════════════════════════════ */

// GET /api/landlord/listings
app.get('/api/landlord/listings', auth, requireLandlord, async (req, res) => {
  try {
    const { data, error } = await supa.from('listings').select('*').eq('owner_id', req.user.id).order('created_at', { ascending: false });
    if (error) throw error;
    const listings = (data||[]).map(fromDb);
    res.json(listings.map(l=>enrich(l,listings)));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/landlord/enquiries
app.get('/api/landlord/enquiries', auth, requireLandlord, async (req, res) => {
  try {
    const { data: myL } = await supa.from('listings').select('id').eq('owner_id', req.user.id);
    const ids = (myL||[]).map(l=>l.id);
    if (!ids.length) return res.json([]);
    const { data, error } = await supa.from('enquiries').select('*').in('listing_id', ids).order('sent_at', { ascending: false });
    if (error) throw error;
    res.json((data || []).map(enquiryFromDb));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ═══════════════════════════════════════
   ENQUIRY
═══════════════════════════════════════ */

// The account email lives in Supabase Auth, not in profiles.
async function authUserEmail(id) {
  if (!id) return '';
  try {
    const { data } = await supa.auth.admin.getUserById(id);
    return data?.user?.email || '';
  } catch { return ''; }
}

app.post('/api/enquiry', auth, async (req, res) => {
  try {
    const { listingId, name, phone, message } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanPhone = String(phone || '').trim();
    if (!listingId || cleanName.length < 2 || !cleanPhone) return res.status(400).json({ error: 'Missing fields.' });
    if (!/^\+?\d{10,15}$/.test(cleanPhone.replace(/[\s-]/g, ''))) return res.status(400).json({ error: 'Enter a valid phone number.' });
    const { data: listing, error: listingError } = await supa.from('listings')
      .select('id, title, locality, owner_id, owner_name, owner_phone')
      .eq('id', +listingId).maybeSingle();
    if (listingError) throw listingError;
    if (!listing) return res.status(404).json({ error: 'Listing not found.' });
    if (listing.owner_id && listing.owner_id === req.user.id)
      return res.status(403).json({ error: 'This is your own listing. You cannot enquire about it.' });
    const { data, error } = await supa.from('enquiries').insert({
      listing_id: +listingId, name: cleanName.slice(0, 120), phone: cleanPhone.slice(0, 20),
      message: String(message || '').trim().slice(0, 2000),
      tenant_id: req.user.id, status: 'pending',
    }).select().single();
    if (error) throw error;
    await broadcastChange({ kind: 'enquiry', action: 'created', id: data.id, listingId: +listingId });

    // Open a private workspace thread between this tenant and the owner.
    try {
      if (listing.owner_id && listing.owner_id !== req.user.id) {
        await ensureThread(listing.id, req.user.id, listing.owner_id);
      }
    } catch (threadErr) { console.warn('Thread note:', threadErr.message); }

    // Email + WhatsApp: enquiry confirmation to the tenant, new enquiry to the landlord.
    // Demo listings have no owner account, so only the tenant confirmation is sent.
    try {
      let ownerProf = null;
      let landlordEmail = '';
      if (listing.owner_id) {
        const [profRes, emailRes] = await Promise.all([
          supa.from('profiles').select('name, phone').eq('id', listing.owner_id).maybeSingle(),
          authUserEmail(listing.owner_id),
        ]);
        ownerProf = profRes.data;
        landlordEmail = emailRes;
      }
      await notify.notifyEnquiryCreated({
        tenant: { id: req.user.id, name: cleanName, email: req.user.email, phone: cleanPhone },
        landlord: {
          name: listing.owner_name || ownerProf?.name || 'Owner',
          email: landlordEmail,
          phone: listing.owner_phone || ownerProf?.phone || '',
        },
        listing: { title: listing.title, locality: listing.locality },
        enquiry: { name: cleanName, phone: cleanPhone, message: data.message || '' },
      });
    } catch (notifyErr) { console.warn('Enquiry notify note:', notifyErr.message); }

    res.json({ success: true, id: data.id });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/tenant/enquiries — enquiries sent by the logged-in tenant (synced across app & web)
app.get('/api/tenant/enquiries', auth, requireTenant, async (req, res) => {
  try {
    const { data, error } = await supa.from('enquiries').select('*')
      .eq('tenant_id', req.user.id).order('sent_at', { ascending: false });
    if (error) throw error;
    const rows = data || [];
    const ids = [...new Set(rows.map(r => r.listing_id).filter(Boolean))];
    const byId = new Map();
    if (ids.length) {
      const { data: listings } = await supa.from('listings').select('id, title, locality').in('id', ids);
      (listings || []).forEach(l => byId.set(l.id, l));
    }
    res.json(rows.map(r => {
      const l = byId.get(r.listing_id);
      return { ...enquiryFromDb(r), listingTitle: l ? l.title : 'Property', listingLocality: l ? l.locality : '' };
    }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* PATCH /api/enquiry/:id/status — landlord accepts or rejects an enquiry */
app.patch('/api/enquiry/:id/status', auth, requireLandlord, async (req, res) => {
  try {
    const { status, bookUnit } = req.body || {};
    if (!['accepted','rejected','pending'].includes(status))
      return res.status(400).json({ error: 'status must be accepted, rejected, or pending' });

    // Verify the enquiry belongs to a listing owned by this landlord
    const { data: enq, error: enqErr } = await supa
      .from('enquiries').select('id, listing_id, tenant_id, name, phone, status').eq('id', req.params.id).single();
    if (enqErr || !enq) return res.status(404).json({ error: 'Enquiry not found' });

    const { data: listing } = await supa
      .from('listings').select('*').eq('id', enq.listing_id).single();
    if (!listing || listing.owner_id !== req.user.id)
      return res.status(403).json({ error: 'Not your listing' });

    const previous = (!enq.status || enq.status === 'New') ? 'pending' : enq.status;

    const { error } = await supa.from('enquiries')
      .update({ status }).eq('id', req.params.id);
    if (error) throw error;
    await broadcastChange({ kind: 'enquiry', action: 'status', id: enq.id, listingId: enq.listing_id });

    let updatedListing = null;
    if (status === 'accepted' && bookUnit === true) {
      const meta = listingMeta(listing);
      const total = Math.max(1, Number(meta.unitsTotal) || 1);
      const booked = Math.min(total, (Math.max(0, Number(meta.unitsBooked) || 0)) + 1);
      const nextMeta = mergeListingMeta(listing, { unitsTotal: total, unitsBooked: booked });
      const { data: lRow } = await supa.from('listings').update({ nearby_places: nextMeta }).eq('id', listing.id).select().single();
      if (lRow) {
        updatedListing = fromDb(lRow);
        await broadcastChange({ kind: 'listing', action: 'booking', id: listing.id });
      }
    }

    // Tell the tenant (email + WhatsApp) when the decision changes. The landlord is not mailed again.
    if (status !== previous && (status === 'accepted' || status === 'rejected')) {
      try {
        const [{ data: tenantProf }, tenantEmail] = await Promise.all([
          enq.tenant_id ? supa.from('profiles').select('name, phone').eq('id', enq.tenant_id).maybeSingle() : Promise.resolve({ data: null }),
          authUserEmail(enq.tenant_id),
        ]);
        await notify.notifyEnquiryStatus({
          status,
          tenant: {
            name: enq.name || tenantProf?.name || 'there',
            email: tenantEmail,
            phone: enq.phone || tenantProf?.phone || '',
          },
          listing: { title: listing.title, locality: listing.locality },
        });
      } catch (notifyErr) { console.warn('Status notify note:', notifyErr.message); }
    }

    res.json({ success: true, status, listing: updatedListing });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ═══════════════════════════════════════
   PROPERTY WORKSPACE — chat, shared media,
   condition-report history and notice drafts
═══════════════════════════════════════ */
const NOTICE_KINDS = ['tenant_vacate','landlord_vacate','maintenance','rent_reminder','other'];

async function ensureThread(listingId, tenantId, landlordId) {
  const { data: existing } = await supa.from('property_threads').select('*')
    .eq('listing_id', +listingId).eq('tenant_id', tenantId).maybeSingle();
  if (existing) return existing;
  const { data, error } = await supa.from('property_threads').insert({
    listing_id: +listingId, tenant_id: tenantId, landlord_id: landlordId || null,
  }).select('*').single();
  if (error) {
    const { data: again } = await supa.from('property_threads').select('*')
      .eq('listing_id', +listingId).eq('tenant_id', tenantId).maybeSingle();
    if (again) return again;
    throw error;
  }
  return data;
}

/* Batch-sign private storage URLs in one Storage API call instead of N+1 loops. */
async function signEvidenceUrlMap(paths) {
  const unique = [...new Set((paths || []).filter(Boolean))];
  const map = new Map();
  if (!unique.length) return map;
  try {
    const { data } = await supa.storage.from('nivasa-evidence').createSignedUrls(unique, 3600);
    for (const row of (data || [])) {
      if (row?.path) map.set(row.path, row.signedUrl || row.signedURL || null);
    }
  } catch { /* ignore */ }
  return map;
}

async function signEvidenceMedia(media, urlMap = null) {
  const arr = Array.isArray(media) ? media : [];
  if (!arr.length) return [];
  if (urlMap) {
    return arr.map((item) => (!item || !item.path || item.url) ? item : { ...item, url: urlMap.get(item.path) || null });
  }
  const map = await signEvidenceUrlMap(arr.filter((item) => item?.path && !item.url).map((item) => item.path));
  return arr.map((item) => (!item || !item.path || item.url) ? item : { ...item, url: map.get(item.path) || null });
}

async function workspaceMessage(row, urlMap = null) {
  return {
    id: row.id,
    threadId: row.thread_id,
    senderId: row.sender_id,
    senderRole: row.sender_role,
    kind: row.kind,
    body: row.body || '',
    media: await signEvidenceMedia(row.media || [], urlMap),
    meta: row.meta || {},
    reportId: row.report_id || null,
    createdAt: row.created_at,
  };
}

async function lastMessagesByThread(threadIds) {
  const map = new Map();
  if (!threadIds.length) return map;
  const { data } = await supa.from('thread_messages')
    .select('thread_id, body, kind, created_at')
    .in('thread_id', threadIds)
    .order('created_at', { ascending: false })
    .limit(Math.max(50, threadIds.length * 4));
  for (const row of (data || [])) {
    if (!map.has(row.thread_id)) map.set(row.thread_id, row);
  }
  return map;
}

async function loadThreadForUser(threadId, userId) {
  const { data: thread, error } = await supa.from('property_threads').select('*').eq('id', threadId).maybeSingle();
  if (error) throw error;
  if (!thread) return null;
  const { data: listing } = await supa.from('listings')
    .select('id, title, locality, owner_id, owner_name, owner_phone').eq('id', thread.listing_id).maybeSingle();
  if (!listing) return null;
  const isLandlord = listing.owner_id === userId;
  const isTenant = thread.tenant_id === userId;
  if (!isLandlord && !isTenant) return null;
  return { thread, listing, role: isLandlord ? 'landlord' : 'tenant' };
}

async function counterpartDetails(role, listing, thread) {
  if (role === 'tenant') return { name: listing.owner_name || 'Owner', phone: listing.owner_phone || '' };
  try {
    const [{ data: enq }, { data: prof }] = await Promise.all([
      supa.from('enquiries').select('name, phone')
        .eq('listing_id', thread.listing_id).eq('tenant_id', thread.tenant_id)
        .order('sent_at', { ascending: false }).limit(1).maybeSingle(),
      supa.from('profiles').select('name, phone').eq('id', thread.tenant_id).maybeSingle(),
    ]);
    return {
      name: enq?.name || prof?.name || 'Tenant',
      phone: enq?.phone || prof?.phone || '',
    };
  } catch { return { name: 'Tenant', phone: '' }; }
}

/* GET /api/workspace?mode=tenant|landlord — my conversation list */
app.get('/api/workspace', auth, async (req, res) => {
  try {
    const mode = req.query.mode === 'landlord' ? 'landlord' : 'tenant';
    if (mode === 'tenant') {
      const [{ data: enqs }, { data: existingThreads, error: thErr }] = await Promise.all([
        supa.from('enquiries').select('listing_id').eq('tenant_id', req.user.id),
        supa.from('property_threads').select('*').eq('tenant_id', req.user.id).order('updated_at', { ascending: false }),
      ]);
      if (thErr) throw thErr;

      let list = existingThreads || [];
      const existingByListing = new Set(list.map((t) => t.listing_id));
      const enqListingIds = [...new Set((enqs || []).map((e) => e.listing_id).filter((id) => id && !existingByListing.has(id)))];
      if (enqListingIds.length) {
        const { data: ls } = await supa.from('listings').select('id, owner_id').in('id', enqListingIds);
        const missingRows = (ls || [])
          .filter((l) => l.owner_id && l.owner_id !== req.user.id)
          .map((l) => ({ listing_id: l.id, tenant_id: req.user.id, landlord_id: l.owner_id }));
        if (missingRows.length) {
          try {
            const { data: inserted } = await supa.from('property_threads').insert(missingRows).select('*');
            if (inserted?.length) list = [...inserted, ...list];
          } catch {
            const { data: reloaded } = await supa.from('property_threads').select('*')
              .eq('tenant_id', req.user.id).order('updated_at', { ascending: false });
            if (reloaded) list = reloaded;
          }
        }
      }

      const listingIds = [...new Set(list.map((t) => t.listing_id))];
      const threadIds = list.map((t) => t.id);
      const [lsRes, lastMap] = await Promise.all([
        listingIds.length ? supa.from('listings').select('id, title, locality, owner_name').in('id', listingIds) : Promise.resolve({ data: [] }),
        lastMessagesByThread(threadIds),
      ]);
      const lmap = new Map((lsRes.data || []).map((l) => [l.id, l]));
      const out = [];
      for (const t of list) {
        const l = lmap.get(t.listing_id);
        if (!l) continue;
        const last = lastMap.get(t.id);
        out.push({
          id: t.id, listingId: t.listing_id, listingTitle: l.title, listingLocality: l.locality,
          counterpartName: l.owner_name || 'Owner', role: 'tenant', updatedAt: t.updated_at,
          lastBody: last?.body || '', lastKind: last?.kind || '', lastAt: last?.created_at || null,
        });
      }
      return res.json({ mode, threads: out, listings: [] });
    }

    const { data: ls, error: lsErr } = await supa.from('listings')
      .select('id, title, locality, owner_name').eq('owner_id', req.user.id).order('created_at', { ascending: false });
    if (lsErr) throw lsErr;
    const listings = ls || [];
    const ids = listings.map((l) => l.id);
    if (!ids.length) return res.json({ mode, threads: [], listings: [] });

    const [threadsRes, enqsRes] = await Promise.all([
      supa.from('property_threads').select('*').in('listing_id', ids).order('updated_at', { ascending: false }),
      supa.from('enquiries').select('listing_id, tenant_id, name').in('listing_id', ids).order('sent_at', { ascending: true }),
    ]);
    if (threadsRes.error) throw threadsRes.error;
    const threads = threadsRes.data || [];
    const lmap = new Map(listings.map((l) => [l.id, l]));
    const enqNames = new Map();
    (enqsRes.data || []).forEach((e) => { if (e.tenant_id) enqNames.set(`${e.listing_id}:${e.tenant_id}`, e.name); });

    const threadIds = threads.map((t) => t.id);
    const tenantIds = [...new Set(threads.map((t) => t.tenant_id).filter(Boolean))];
    const [lastMap, profRes] = await Promise.all([
      lastMessagesByThread(threadIds),
      tenantIds.length ? supa.from('profiles').select('id, name').in('id', tenantIds) : Promise.resolve({ data: [] }),
    ]);
    const profNames = new Map((profRes.data || []).map((p) => [p.id, p.name]));

    const out = [];
    for (const t of threads) {
      const l = lmap.get(t.listing_id);
      if (!l) continue;
      const last = lastMap.get(t.id);
      out.push({
        id: t.id, listingId: t.listing_id, listingTitle: l.title, listingLocality: l.locality,
        counterpartName: enqNames.get(`${t.listing_id}:${t.tenant_id}`) || profNames.get(t.tenant_id) || 'Tenant',
        role: 'landlord', updatedAt: t.updated_at,
        lastBody: last?.body || '', lastKind: last?.kind || '', lastAt: last?.created_at || null,
      });
    }
    res.json({ mode, threads: out, listings: listings.map((l) => ({ id: l.id, title: l.title, locality: l.locality })) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* GET /api/workspace/:threadId — one conversation with media, reports and history */
app.get('/api/workspace/:threadId', auth, async (req, res) => {
  try {
    const access = await loadThreadForUser(req.params.threadId, req.user.id);
    if (!access) return res.status(404).json({ error: 'Workspace not found.' });
    const { thread, listing, role } = access;

    const [msgRes, sibRes, cp] = await Promise.all([
      supa.from('thread_messages').select('*').eq('thread_id', thread.id).order('created_at', { ascending: true }).limit(500),
      supa.from('listings').select('id').eq('locality', listing.locality).ilike('title', listing.title),
      counterpartDetails(role, listing, thread),
    ]);
    if (msgRes.error) throw msgRes.error;
    const msgs = msgRes.data || [];
    const allIds = [...new Set([listing.id, ...((sibRes.data || []).map((s) => s.id))])];

    const { data: reports, error: repErr } = await supa.from('condition_reports').select('*')
      .in('listing_id', allIds).order('created_at', { ascending: false });
    if (repErr) throw repErr;

    const allPaths = [];
    for (const m of msgs) {
      for (const item of (Array.isArray(m.media) ? m.media : [])) {
        if (item?.path && !item.url) allPaths.push(item.path);
      }
    }
    for (const r of (reports || [])) {
      for (const item of (Array.isArray(r.evidence) ? r.evidence : [])) {
        if (item?.path) allPaths.push(item.path);
      }
    }
    const urlMap = await signEvidenceUrlMap(allPaths);

    const messages = await Promise.all(msgs.map((m) => workspaceMessage(m, urlMap)));
    const safeReports = await Promise.all((reports || []).map(async (r) => ({
      id: r.id,
      reportType: r.report_type,
      area: r.area,
      description: r.description,
      createdAt: r.created_at,
      mine: r.submitted_by === req.user.id,
      submittedByOwner: r.submitted_by === listing.owner_id,
      earlierListing: r.listing_id !== listing.id,
      evidence: await signEvidenceMedia((r.evidence || []).map((x) => ({
        path: x.path, filename: x.filename || 'evidence', mime: x.mime || '',
      })), urlMap),
    })));

    res.json({
      role,
      counterpartName: cp.name,
      counterpartPhone: cp.phone,
      listing: { id: listing.id, title: listing.title, locality: listing.locality },
      thread: { id: thread.id, listingId: thread.listing_id, createdAt: thread.created_at },
      messages,
      reports: safeReports,
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* POST /api/workspace/:threadId/messages — chat text and/or photos & videos */
app.post('/api/workspace/:threadId/messages', auth, async (req, res) => {
  try {
    const access = await loadThreadForUser(req.params.threadId, req.user.id);
    if (!access) return res.status(404).json({ error: 'Workspace not found.' });
    const { thread, listing, role } = access;
    const text = String(req.body?.text || '').trim().slice(0, 4000);
    const media = Array.isArray(req.body?.media) ? req.body.media.slice(0, 6)
      .filter(item => item && typeof item.path === 'string' && item.path.startsWith(`evidence/${req.user.id}/`))
      .map(item => ({
        path: item.path, filename: String(item.filename || 'file').slice(0, 180),
        mime: item.mime || '', bytes: +item.bytes || 0, sha256: item.sha256,
      })) : [];
    if (!text && !media.length) return res.status(400).json({ error: 'Write a message or attach a photo or video.' });
    const { data, error } = await supa.from('thread_messages').insert({
      thread_id: thread.id, sender_id: req.user.id, sender_role: role,
      kind: media.length ? 'media' : 'text', body: text, media,
    }).select().single();
    if (error) throw error;
    await supa.from('property_threads').update({ updated_at: new Date().toISOString() }).eq('id', thread.id);
    await broadcastChange({ kind: 'workspace', threadId: thread.id, listingId: listing.id });
    res.status(201).json(await workspaceMessage(data));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* POST /api/workspace/:threadId/notices — draft and share a notice in the conversation */
app.post('/api/workspace/:threadId/notices', auth, async (req, res) => {
  try {
    const access = await loadThreadForUser(req.params.threadId, req.user.id);
    if (!access) return res.status(404).json({ error: 'Workspace not found.' });
    const { thread, listing, role } = access;
    const noticeType = NOTICE_KINDS.includes(req.body?.noticeType) ? req.body.noticeType : 'other';
    const noticeText = String(req.body?.noticeText || '').trim().slice(0, 8000);
    if (noticeText.length < 10) return res.status(400).json({ error: 'Write the notice text first.' });
    const { data, error } = await supa.from('thread_messages').insert({
      thread_id: thread.id, sender_id: req.user.id, sender_role: role,
      kind: 'notice', body: noticeText, media: [], meta: { noticeType },
    }).select().single();
    if (error) throw error;
    await supa.from('property_threads').update({ updated_at: new Date().toISOString() }).eq('id', thread.id);
    await broadcastChange({ kind: 'workspace', threadId: thread.id, listingId: listing.id });
    res.status(201).json(await workspaceMessage(data));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ═══════════════════════════════════════
   UTILITY ENDPOINTS
═══════════════════════════════════════ */

// GET /api/localities
app.get('/api/localities', async (req, res) => {
  try {
    const q = String(req.query.q||'').trim().toLowerCase();
    const { data } = await supa.from('listings').select('locality, nearby_places');
    const available = (data||[]).filter(r => isAvailable(fromDb({ nearby_places: r.nearby_places })));
    const all = [...new Set(available.map(r=>r.locality).filter(Boolean))].sort();
    if (!q) return res.json(all);
    const ranked = all
      .map((l) => {
        const s = l.toLowerCase();
        const score = s === q ? 100 : s.startsWith(q) ? 80 : (q.length >= 2 && s.split(/[\s,./-]+/).some((w) => w.startsWith(q))) ? 60 : 0;
        return { l, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.l.localeCompare(b.l));
    res.json(ranked.map((x) => x.l));
  } catch (e) { res.json([]); }
});

// GET /api/stats
app.get('/api/stats', async (req, res) => {
  try {
    const { data } = await supa.from('listings').select('*');
    const L = (data || []).map(fromDb).filter(isAvailable).map(l => ({ rent: l.rent, locality: l.locality, brokerage: l.brokerage, verification: l.verification }));
    res.json({
      totalListings: L.length,
      avgRent: L.length ? Math.round(L.reduce((s,l)=>s+l.rent,0)/L.length) : 0,
      localities: [...new Set(L.map(l=>l.locality))].length,
      noBrokerage: L.filter(l=>l.brokerage===0).length,
      verified: L.filter(l=>l.verification&&l.verification.includes('Verified on')).length,
    });
  } catch (e) { res.json({ totalListings:0, avgRent:0, localities:0, noBrokerage:0, verified:0 }); }
});

// GET /api/trending
app.get('/api/trending', async (req, res) => {
  try {
    const { data } = await supa.from('listings').select('locality, rent, nearby_places');
    const available = (data||[]).filter(r => isAvailable(fromDb({ nearby_places: r.nearby_places })));
    const counts={};
    available.forEach(l=>{ counts[l.locality]=(counts[l.locality]||0)+1; });
    res.json(Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,count])=>({
      name, count,
      avgRent: Math.round(available.filter(l=>l.locality===name).reduce((s,l)=>s+l.rent,0)/count),
    })));
  } catch (e) { res.json([]); }
});

// POST /api/recommend
app.post('/api/recommend', async (req, res) => {
  try {
    const { budget, bhk, type, mustAmenities=[], weights={} } = req.body || {};
    const w = { affordability:3, commute:2, amenities:2, ...weights };
    const listings = (await fetchAll()).filter(isAvailable);
    const pool = listings.map(l => {
      const total = dealGuard(l).monthly.estimatedTotal;
      const miss = mustAmenities.filter(a=>!l.amenities.includes(a));
      const fails = [];
      if (budget&&total>+budget)        fails.push(`Est. total ${inr(total)} exceeds budget of ${inr(+budget)}`);
      if (bhk&&l.bhk!==+bhk)           fails.push(`${l.bhk} BHK ≠ ${bhk} BHK`);
      if (type&&type!=='Any'&&l.type!==type) fails.push(`Type is ${l.type}, not ${type}`);
      if (miss.length)                  fails.push(`Missing: ${miss.join(', ')}`);
      return { l, total, fails };
    });
    const ok = pool.filter(c=>!c.fails.length);
    const scale=(x,a,b,inv)=>x==null?0.5:b===a?1:inv?(b-x)/(b-a):(x-a)/(b-a);
    const tLo=Math.min(...ok.map(c=>c.total)), tHi=Math.max(...ok.map(c=>c.total));
    const cs=ok.map(c=>c.l.commuteMins).filter(x=>x!=null);
    const cLo=cs.length?Math.min(...cs):0, cHi=cs.length?Math.max(...cs):0;
    const maxAm=Math.max(1,...ok.map(c=>c.l.amenities.length));
    const W=(w.affordability+w.commute+w.amenities)||1;
    const eligible = ok.map(c=>{
      const s1=scale(c.total,tLo,tHi,true), s2=scale(c.l.commuteMins,cLo,cHi,true), s3=c.l.amenities.length/maxAm;
      const score=Math.round(100*(w.affordability*s1+w.commute*s2+w.amenities*s3)/W);
      const reasons=[`Est. monthly total ${inr(c.total)}${c.total===tLo?' (lowest among matches)':''}`];
      if(c.l.commuteMins!=null) reasons.push(`~${c.l.commuteMins} min commute (estimate)`);
      if(mustAmenities.length) reasons.push(`Has all ${mustAmenities.length} must-have amenities`);
      const tradeoffs=[];
      const up=dealGuard(c.l).upfront.total;
      if(up==null) tradeoffs.push('Deposit not disclosed');
      else if(up>c.total*3) tradeoffs.push(`High upfront: ${inr(up)}`);
      if(c.l.commuteMins>45) tradeoffs.push(`Longer commute (~${c.l.commuteMins} min)`);
      if(c.l.brokerage>0) tradeoffs.push(`Brokerage: ${inr(c.l.brokerage)}`);
      return { ...enrich(c.l,listings), score, reasons, tradeoffs };
    }).sort((a,b)=>b.score-a.score);
    const ineligible = pool.filter(c=>c.fails.length).map(c=>({...enrich(c.l,listings), reasons:c.fails}));
    res.json({ eligible, ineligible });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ═══════════════════════════════════════
   RENT SPLITTER — shared groups, invites,
   month history, activity and rent marks
═══════════════════════════════════════ */
registerSplitRoutes(app, { supa, auth, broadcastChange });

/* Legacy single-ledger API — kept so older installed apps keep working.
   It reads and writes the first owned split group in the shared store. */
app.get('/api/tenant/split', auth, requireTenant, async (req, res) => {
  try {
    const data = await app.locals.splitLegacy.legacyGet(req.user);
    res.json({ data, updatedAt: null });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/tenant/split', auth, requireTenant, async (req, res) => {
  try {
    await app.locals.splitLegacy.legacyPut(req.user, req.body?.data);
    await broadcastChange({ kind: 'split', action: 'update', actorId: req.user.id });
    res.json({ success: true });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

/* ═══════════════════════════════════════
   PRIVATE CONDITION EVIDENCE & UPLOAD HELPERS
═══════════════════════════════════════ */
const UPLOAD_MIMES = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf',
};
const EVIDENCE_MIMES = { ...UPLOAD_MIMES, mp4: 'video/mp4' };

function validateUploadMeta(filename, bytes, maxBytes, allowVideo = false) {
  if (!filename || typeof filename !== 'string') throw new Error('Missing filename.');
  const ext = (filename.split('.').pop() || '').toLowerCase();
  const mime = (allowVideo ? EVIDENCE_MIMES : UPLOAD_MIMES)[ext];
  if (!mime) {
    throw new Error(allowVideo
      ? 'Only JPG, PNG, WebP, GIF, MP4 and PDF files are supported.'
      : 'Only JPG, PNG, WebP, GIF and PDF files are supported.');
  }
  if (bytes != null) {
    const size = Number(bytes);
    if (!Number.isFinite(size) || size <= 0 || size > maxBytes) {
      throw new Error(`Files must be no larger than ${Math.floor(maxBytes / 1048576)} MB.`);
    }
  }
  return { ext, mime, safeName: filename.replace(/[^a-zA-Z0-9._-]/g, '_') };
}

function decodeUpload(file, filename, maxBytes) {
  if (!file || !filename) throw new Error('Missing file or filename.');
  const base64 = file.replace(/^data:[^;]+;base64,/, '');
  const buffer = Buffer.from(base64, 'base64');
  const { ext, mime, safeName } = validateUploadMeta(filename, buffer.length, maxBytes, true);
  return { buffer, ext, mime, safeName };
}

app.post('/api/evidence/upload-url', auth, async (req, res) => {
  try {
    await ensureStorageOnce();
    const { ext, mime, safeName } = validateUploadMeta(req.body?.filename, req.body?.bytes, 26214400, true);
    const storagePath = `evidence/${req.user.id}/${Date.now()}_${crypto.randomUUID()}.${ext}`;
    const { data, error } = await supa.storage.from('nivasa-evidence').createSignedUploadUrl(storagePath);
    if (error) throw error;
    res.status(201).json({
      bucket: 'nivasa-evidence',
      path: storagePath,
      token: data.token,
      signedUrl: data.signedUrl,
      mime,
      filename: safeName,
    });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/evidence/upload', auth, async (req, res) => {
  try {
    await ensureStorageOnce();
    const { buffer, ext, mime, safeName } = decodeUpload(req.body?.file, req.body?.filename, 26214400);
    const storagePath = `evidence/${req.user.id}/${Date.now()}_${crypto.randomUUID()}.${ext}`;
    const { error } = await supa.storage.from('nivasa-evidence').upload(storagePath, buffer, { contentType: mime, upsert: false });
    if (error) throw error;
    res.status(201).json({
      path: storagePath, filename: safeName, mime, bytes: buffer.length,
      sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/condition-reports', auth, async (req, res) => {
  try {
    const { listingId, reportType, area='', description='', evidence=[], consent } = req.body || {};
    if (!consent) return res.status(400).json({ error: 'You must confirm that this report is accurate to the best of your knowledge.' });
    if (!['move_in','maintenance','move_out'].includes(reportType)) return res.status(400).json({ error: 'Invalid report type.' });
    if (!listingId || !String(area).trim() || !String(description).trim()) return res.status(400).json({ error: 'Choose a listing and describe the location and condition.' });
    const { data: listing, error: listingError } = await supa.from('listings').select('id, owner_id').eq('id', +listingId).single();
    if (listingError || !listing) return res.status(404).json({ error: 'Listing not found.' });
    /* A condition report can be added only by a tenant whose enquiry for this home was accepted. */
    const { data: rental, error: rentalError } = await supa.from('enquiries').select('id')
      .eq('listing_id', +listingId).eq('tenant_id', req.user.id).eq('status', 'accepted').limit(1);
    if (rentalError) throw rentalError;
    if (!rental || !rental.length) {
      return res.status(403).json({ error: 'You can add a condition report only for a property you rent. Your enquiry for this property must be accepted by the landlord first.' });
    }
    const safeEvidence = Array.isArray(evidence) ? evidence.slice(0, 10).filter(item => item && typeof item.path === 'string' && item.path.startsWith(`evidence/${req.user.id}/`)).map(item => ({
      path: item.path, filename: String(item.filename || 'evidence').slice(0, 180), mime: item.mime, bytes: +item.bytes || 0, sha256: item.sha256,
    })) : [];
    const { data, error } = await supa.from('condition_reports').insert({
      listing_id: +listingId, submitted_by: req.user.id, report_type: reportType,
      area: String(area).trim().slice(0, 160), description: String(description).trim().slice(0, 5000),
      evidence: safeEvidence, consented_at: new Date().toISOString(),
        }).select().single();
    if (error) throw error;

    // Link the report to the tenant's workspace chat for this property.
    try {
      const { data: thread } = await supa.from('property_threads').select('id')
        .eq('listing_id', +listingId).eq('tenant_id', req.user.id).maybeSingle();
      if (thread) {
        const label = reportType === 'move_in' ? 'Move-in condition report' : reportType === 'move_out' ? 'Move-out condition report' : 'Maintenance report';
        await supa.from('thread_messages').insert({
          thread_id: thread.id, sender_id: req.user.id, sender_role: 'tenant', kind: 'condition',
          body: `${label} · ${String(area).trim().slice(0, 160)}`, report_id: data.id,
        });
        await supa.from('property_threads').update({ updated_at: new Date().toISOString() }).eq('id', thread.id);
        await broadcastChange({ kind: 'workspace', threadId: thread.id, listingId: +listingId });
      }
    } catch (linkErr) { console.warn('Condition link note:', linkErr.message); }

    res.status(201).json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/condition-reports', auth, async (req, res) => {
  try {
    const listingId = req.query.listingId ? +req.query.listingId : null;
    let reports = [];
    if (listingId) {
      /* Any signed-in user can read a property's previous condition history. */
      const { data, error } = await supa.from('condition_reports').select('*').eq('listing_id', listingId).order('created_at', { ascending: false });
      if (error) throw error;
      reports = data || [];
    } else {
      const { data: own, error: ownError } = await supa.from('condition_reports').select('*').eq('submitted_by', req.user.id).order('created_at', { ascending: false });
      if (ownError) throw ownError;
      reports = own || [];
      const { data: listings, error: listingsError } = await supa.from('listings').select('id').eq('owner_id', req.user.id);
      if (listingsError) throw listingsError;
      const ids = (listings || []).map(l => l.id);
      if (ids.length) {
        const { data: related, error: relatedError } = await supa.from('condition_reports').select('*').in('listing_id', ids).order('created_at', { ascending: false });
        if (relatedError) throw relatedError;
        reports = [...reports, ...(related || []).filter(r => !reports.some(x => x.id === r.id))].sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
      }
    }
    const withUrls = await Promise.all(reports.map(async report => ({
      ...report,
      evidence: await Promise.all((report.evidence || []).map(async item => {
        const { data } = await supa.storage.from('nivasa-evidence').createSignedUrl(item.path, 3600);
        return { ...item, url: data?.signedUrl || null };
      })),
    })));
    res.json(withUrls);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/condition-reports/:id', auth, async (req, res) => {
  try {
    const { data: report, error: findError } = await supa.from('condition_reports').select('*').eq('id', req.params.id).eq('submitted_by', req.user.id).single();
    if (findError || !report) return res.status(404).json({ error: 'Report not found.' });
    const paths = (report.evidence || []).map(item => item.path).filter(Boolean);
    if (paths.length) { const { error } = await supa.storage.from('nivasa-evidence').remove(paths); if (error) throw error; }
    const { error } = await supa.from('condition_reports').delete().eq('id', report.id);
    if (error) throw error;
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ═══════════════════════════════════════
   AGREEMENT DRAFTS
═══════════════════════════════════════ */
app.post('/api/agreements', auth, async (req, res) => {
  try {
    const { details, disclaimerAccepted } = req.body || {};
    if (!disclaimerAccepted) return res.status(400).json({ error: 'Acknowledge that this is a draft and not legal advice before saving.' });
    if (!details || typeof details !== 'object') return res.status(400).json({ error: 'Agreement details are required.' });
    const { data, error } = await supa.from('agreement_drafts').insert({ created_by: req.user.id, details, disclaimer_accepted_at: new Date().toISOString() }).select('id, created_at').single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ═══════════════════════════════════════
   PHOTO UPLOAD → Supabase Storage
═══════════════════════════════════════ */
app.post('/api/upload/sign', auth, async (req, res) => {
  try {
    await ensureStorageOnce();
    const { mime, safeName } = validateUploadMeta(req.body?.filename, req.body?.bytes, 10485760, false);
    const safeFolder = String(req.body?.folder || 'misc').replace(/[^a-zA-Z0-9_-]/g, '') || 'misc';
    const storagePath = `${safeFolder}/${req.user.id}/${Date.now()}_${safeName}`;
    const { data, error } = await supa.storage.from('nivasa-media').createSignedUploadUrl(storagePath);
    if (error) throw error;
    const { data: { publicUrl } } = supa.storage.from('nivasa-media').getPublicUrl(storagePath);
    res.status(201).json({
      bucket: 'nivasa-media',
      path: storagePath,
      token: data.token,
      signedUrl: data.signedUrl,
      url: publicUrl,
      mime,
      filename: safeName,
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/upload', auth, async (req, res) => {
  try {
    await ensureStorageOnce();
    const { file, filename, folder } = req.body || {};
    if (!file || !filename) return res.status(400).json({ error: 'Missing file or filename' });
    const base64 = file.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64, 'base64');
    const { mime, safeName } = validateUploadMeta(filename, buffer.length, 10485760, false);
    const safeFolder = String(folder || 'misc').replace(/[^a-zA-Z0-9_-]/g, '') || 'misc';
    const storagePath = `${safeFolder}/${req.user.id}/${Date.now()}_${safeName}`;
    const { error: upErr } = await supa.storage.from('nivasa-media').upload(storagePath, buffer, { contentType: mime, upsert: false });
    if (upErr) throw upErr;
    const { data: { publicUrl } } = supa.storage.from('nivasa-media').getPublicUrl(storagePath);
    res.json({ url: publicUrl, path: storagePath });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ═══════════════════════════════════════
   ADMIN PANEL API
═══════════════════════════════════════ */
async function listAllAuthUsers() {
  const users = [];
  let page = 1;
  while (page <= 10) {
    const { data, error } = await supa.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const batch = data?.users || [];
    users.push(...batch);
    if (batch.length < 200) break;
    page += 1;
  }
  return users;
}

app.get('/api/admin/overview', auth, requireAdmin, async (_req, res) => {
  try {
    const [authUsers, profRes, listingsRows, enqRes, repRes] = await Promise.all([
      listAllAuthUsers(),
      supa.from('profiles').select('*'),
      fetchAll(),
      supa.from('enquiries').select('*').order('sent_at', { ascending: false }).limit(200),
      supa.from('condition_reports').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    if (profRes.error) throw profRes.error;
    if (enqRes.error) throw enqRes.error;
    if (repRes.error) throw repRes.error;

    const profMap = new Map((profRes.data || []).map((p) => [p.id, p]));
    const listingCountByOwner = new Map();
    for (const l of listingsRows) {
      if (l.ownerId) listingCountByOwner.set(l.ownerId, (listingCountByOwner.get(l.ownerId) || 0) + 1);
    }
    const enqCountByTenant = new Map();
    for (const e of (enqRes.data || [])) {
      if (e.tenant_id) enqCountByTenant.set(e.tenant_id, (enqCountByTenant.get(e.tenant_id) || 0) + 1);
    }

    const users = authUsers.map((u) => {
      const p = profMap.get(u.id);
      const meta = u.app_metadata || {};
      const banned = meta.banned === true || (u.banned_until && new Date(u.banned_until) > new Date());
      const isAdmin = meta.is_admin === true || ADMIN_EMAILS.includes(String(u.email || '').toLowerCase());
      return {
        id: u.id,
        email: u.email || '',
        name: p?.name || u.user_metadata?.full_name || u.user_metadata?.name || (u.email || '').split('@')[0] || 'User',
        phone: p?.phone || '',
        role: p?.role || 'tenant',
        isAdmin,
        banned,
        banReason: meta.ban_reason || '',
        bannedAt: meta.banned_at || null,
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at || null,
        listingsCount: listingCountByOwner.get(u.id) || 0,
        enquiriesCount: enqCountByTenant.get(u.id) || 0,
      };
    }).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    const userMap = new Map(users.map((u) => [u.id, u]));
    const listings = listingsRows.map((l) => ({
      ...enrich(l, listingsRows),
      ownerEmail: userMap.get(l.ownerId)?.email || '',
    })).sort((a, b) => b.id - a.id);

    const listingTitleMap = new Map(listings.map((l) => [l.id, l.title]));
    const enquiries = (enqRes.data || []).map((e) => ({
      ...enquiryFromDb(e),
      listingTitle: listingTitleMap.get(e.listing_id) || 'Property',
    }));

    const repPaths = [];
    for (const r of (repRes.data || [])) {
      for (const item of (Array.isArray(r.evidence) ? r.evidence : [])) {
        if (item?.path) repPaths.push(item.path);
      }
    }
    const urlMap = await signEvidenceUrlMap(repPaths);
    const reports = await Promise.all((repRes.data || []).map(async (r) => ({
      id: r.id,
      listingId: r.listing_id,
      listingTitle: listingTitleMap.get(r.listing_id) || 'Property',
      submittedBy: r.submitted_by,
      submitterName: userMap.get(r.submitted_by)?.name || userMap.get(r.submitted_by)?.email || 'User',
      reportType: r.report_type,
      area: r.area,
      description: r.description,
      createdAt: r.created_at,
      evidence: await signEvidenceMedia((r.evidence || []).map((x) => ({
        path: x.path, filename: x.filename || 'evidence', mime: x.mime || '',
      })), urlMap),
    })));

    res.json({
      stats: {
        totalUsers: users.length,
        bannedUsers: users.filter((u) => u.banned).length,
        totalListings: listings.length,
        activeListings: listings.filter(isAvailable).length,
        bookedListings: listings.filter((l) => !isAvailable(l)).length,
        totalEnquiries: enquiries.length,
        totalReports: reports.length,
      },
      users,
      listings,
      enquiries,
      reports,
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admin/users/:id/ban', auth, requireAdmin, async (req, res) => {
  try {
    const targetId = req.params.id;
    if (targetId === req.user.id) return res.status(400).json({ error: 'You cannot ban your own admin account.' });
    const reason = String(req.body?.reason || '').trim().slice(0, 300) || 'Violated platform guidelines';
    const { data: existing, error: getErr } = await supa.auth.admin.getUserById(targetId);
    if (getErr || !existing?.user) return res.status(404).json({ error: 'User not found.' });
    const nextMeta = {
      ...(existing.user.app_metadata || {}),
      banned: true,
      ban_reason: reason,
      banned_at: new Date().toISOString(),
      banned_by: req.user.email,
    };
    const { error } = await supa.auth.admin.updateUserById(targetId, {
      ban_duration: '876000h',
      app_metadata: nextMeta,
    });
    if (error) throw error;
    await broadcastChange({ kind: 'admin', action: 'user_banned', userId: targetId, reason });
    res.json({ success: true, banned: true, reason });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admin/users/:id/unban', auth, requireAdmin, async (req, res) => {
  try {
    const targetId = req.params.id;
    const { data: existing, error: getErr } = await supa.auth.admin.getUserById(targetId);
    if (getErr || !existing?.user) return res.status(404).json({ error: 'User not found.' });
    const nextMeta = {
      ...(existing.user.app_metadata || {}),
      banned: false,
      ban_reason: null,
      banned_at: null,
      banned_by: null,
    };
    const { error } = await supa.auth.admin.updateUserById(targetId, {
      ban_duration: 'none',
      app_metadata: nextMeta,
    });
    if (error) throw error;
    await broadcastChange({ kind: 'admin', action: 'user_unbanned', userId: targetId });
    res.json({ success: true, banned: false });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/admin/users/:id', auth, requireAdmin, async (req, res) => {
  try {
    const targetId = req.params.id;
    const { role, isAdmin } = req.body || {};
    if (role !== undefined && !['tenant', 'landlord'].includes(role)) {
      return res.status(400).json({ error: 'Role must be tenant or landlord.' });
    }
    if (isAdmin === false && targetId === req.user.id) {
      return res.status(400).json({ error: 'You cannot remove your own admin access.' });
    }
    if (role) {
      const { error: profErr } = await supa.from('profiles').update({ role }).eq('id', targetId);
      if (profErr) throw profErr;
    }
    if (typeof isAdmin === 'boolean') {
      const { data: existing, error: getErr } = await supa.auth.admin.getUserById(targetId);
      if (getErr || !existing?.user) return res.status(404).json({ error: 'User not found.' });
      const { error } = await supa.auth.admin.updateUserById(targetId, {
        app_metadata: { ...(existing.user.app_metadata || {}), is_admin: isAdmin },
      });
      if (error) throw error;
    }
    await broadcastChange({ kind: 'admin', action: 'user_updated', userId: targetId });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/admin/listings/:id', auth, requireAdmin, async (req, res) => {
  try {
    const { data: row, error: findErr } = await supa.from('listings').select('*').eq('id', +req.params.id).maybeSingle();
    if (findErr) throw findErr;
    if (!row) return res.status(404).json({ error: 'Listing not found.' });
    const b = req.body || {};
    const meta = listingMeta(row);
    const unitsTotal = b.unitsTotal !== undefined ? Math.max(1, Math.min(500, Math.trunc(+b.unitsTotal) || 1)) : Math.max(1, Number(meta.unitsTotal) || 1);
    const unitsBooked = Math.min(unitsTotal, Math.max(0, b.unitsBooked !== undefined ? (Math.trunc(+b.unitsBooked) || 0) : (Number(meta.unitsBooked) || 0)));
    const patch = {
      title: b.title != null ? String(b.title).trim() || row.title : row.title,
      rent: b.rent != null ? (+b.rent || row.rent) : row.rent,
      verification: b.verification !== undefined ? String(b.verification) : row.verification,
      nearby_places: mergeListingMeta(row, { unitsTotal, unitsBooked }),
    };
    const { data, error } = await supa.from('listings').update(patch).eq('id', row.id).select().single();
    if (error) throw error;
    await Promise.all([
      broadcastChange({ kind: 'listing', action: 'updated', id: row.id }),
      broadcastChange({ kind: 'admin', action: 'listing_updated', id: row.id }),
    ]);
    const all = await fetchAll();
    res.json(enrich(fromDb(data), all));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/admin/listings/:id', auth, requireAdmin, async (req, res) => {
  try {
    const id = +req.params.id;
    const { data: deleted, error } = await supa.from('listings').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!deleted || !deleted.length) return res.status(404).json({ error: 'Listing not found.' });
    await Promise.all([
      broadcastChange({ kind: 'listing', action: 'deleted', id }),
      broadcastChange({ kind: 'admin', action: 'listing_deleted', id }),
    ]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/admin/reports/:id', auth, requireAdmin, async (req, res) => {
  try {
    const { data: report, error: findErr } = await supa.from('condition_reports').select('*').eq('id', req.params.id).maybeSingle();
    if (findErr) throw findErr;
    if (!report) return res.status(404).json({ error: 'Report not found.' });
    const paths = (report.evidence || []).map((item) => item.path).filter(Boolean);
    if (paths.length) {
      const { error: rmErr } = await supa.storage.from('nivasa-evidence').remove(paths);
      if (rmErr) throw rmErr;
    }
    const { error } = await supa.from('condition_reports').delete().eq('id', report.id);
    if (error) throw error;
    await broadcastChange({ kind: 'admin', action: 'report_deleted', id: report.id });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* Unknown API routes return JSON; every other GET path serves the React app. */
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
app.get('*', (_req, res, next) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'), (err) => {
    if (err) next(err);
  });
});
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

/* Explicit JSON error handler (recommended for Vercel Functions) */
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
async function start() {
  await ensureStorageOnce();
  app.listen(PORT, () => console.log(`\n🏠 Nivasa + Supabase running at http://localhost:${PORT}\n`));
}
if (!process.env.VERCEL && require.main === module) {
  start();
}

module.exports = app;
