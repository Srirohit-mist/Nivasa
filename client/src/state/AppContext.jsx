import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { App as CapApp } from '@capacitor/app';
import { API_BASE, api, setTokenGetter } from '../lib/api.js';
import { sb } from '../lib/supabase.js';

const OAUTH_WEB_PATH = '/auth/google';
const OAUTH_NATIVE_REDIRECT = 'com.althon.nivasa://auth-callback';

function parseOAuthRedirect(url) {
  const out = {};
  try {
    const u = new URL(url);
    const params = new URLSearchParams(u.hash && u.hash.length > 1 ? u.hash.slice(1) : u.search);
    ['access_token', 'refresh_token', 'error', 'error_description', 'code'].forEach((k) => {
      const v = params.get(k);
      if (v) out[k] = v;
    });
  } catch { /* ignore */ }
  return out;
}

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

export const EMPTY_FILTERS = { q: '', loc: '', maxRent: '', bhk: '', type: '', furn: '', noBrok: false };

export function filterCount(f) {
  return [f?.loc, f?.maxRent, f?.bhk, f?.type, f?.furn, f?.noBrok].filter(Boolean).length;
}

const loadLS = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
};
const saveLS = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* ignore */ } };

function buildQuery(f) {
  const p = new URLSearchParams();
  if (f.q && f.q.trim()) p.set('q', f.q.trim());
  if (f.loc && f.loc.trim()) p.set('loc', f.loc.trim());
  if (f.maxRent) p.set('maxRent', f.maxRent);
  if (f.bhk) p.set('bhk', f.bhk);
  if (f.type) p.set('type', f.type);
  if (f.furn) p.set('furnishing', f.furn);
  if (f.noBrok) p.set('noBrokerage', '1');
  return p.toString();
}

const listingSig = (list) => JSON.stringify(list.map((l) => [
  l.id, l.rent, l.title, l.locality, l.address, l.society, l.description, l.rating, l.photoUrls, l.amenities,
  l.flags?.length, l.dealGuard?.monthly?.estimatedTotal, l.deposit, l.brokerage, l.maintenance,
  l.parking, l.utilitiesEst, l.commuteMins, l.ownerName, l.ownerPhone, l.verification, l.tags,
  l.floor, l.totalFloors, l.facing, l.ageYears, l.availableFrom,
  l.unitsTotal, l.unitsBooked, l.availableUnits, l.isBooked,
]));

async function fetchProfile(token) {
  try {
    const r = await fetch(API_BASE + '/api/profile', { headers: { Authorization: 'Bearer ' + token } });
    const j = await r.json().catch(() => ({}));
    if (r.status === 403 && j?.banned) return { _bannedError: j.error || 'Your account has been banned by the admin.' };
    if (!r.ok) return null;
    return j.user || null;
  } catch { return null; }
}

const LAST_MODE_KEY = 'niv_last_mode';
const PENDING_KEY = 'niv_pending_path';
const readPendingPath = () => { try { return sessionStorage.getItem(PENDING_KEY); } catch { return null; } };
const clearPendingPath = () => { try { sessionStorage.removeItem(PENDING_KEY); } catch { /* ignore */ } };
const loadLastMode = () => { try { return localStorage.getItem(LAST_MODE_KEY); } catch { return null; } };
const saveLastMode = (m) => { try { localStorage.setItem(LAST_MODE_KEY, m === 'landlord' ? 'landlord' : 'tenant'); } catch { /* ignore */ } };

function postLoginPath(role, startMode) {
  let here = '/';
  try { here = window.location.pathname || '/'; } catch { /* ignore */ }
  if (here === OAUTH_WEB_PATH) here = '/';
  /* Return to the page the user was on (for example an enquiry or landlord page). */
  if (here && here !== '/' && here !== '/discover') return here;
  if (here === '/discover') return '/discover';
  const last = startMode || loadLastMode() || role || 'tenant';
  return last === 'landlord' ? '/landlord' : '/discover';
}

export function AppProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState(() => (loadLastMode() === 'landlord' ? 'landlord' : 'tenant'));

  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [pendingProfile, setPendingProfile] = useState(null);

  const [known, setKnown] = useState(() => new Map());
  const [saved, setSaved] = useState(() => new Set(loadLS('niv_saved', [])));
  const [recent, setRecent] = useState(() => loadLS('niv_recent', []).slice(0, 10));
  const [picked, setPicked] = useState(() => new Set());
  const [prefs, setPrefsState] = useState(() => ({ priceAlerts: true, newAlerts: false, ...loadLS('niv_prefs', {}) }));

  const [listings, setListings] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [locationInfo, setLocationInfo] = useState(null);
  const [stats, setStats] = useState({ totalListings: 0, localities: 0, noBrokerage: 0, avgRent: 0, verified: 0 });

  const [enquiries, setEnquiries] = useState([]);
  const [llListings, setLlListings] = useState([]);
  const [llEnquiries, setLlEnquiries] = useState([]);
  const [llLoading, setLlLoading] = useState(true);

  const [lastEvent, setLastEvent] = useState(null);
  const [toast, setToast] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [workspaceTick, setWorkspaceTick] = useState(0);
  const [adminTick, setAdminTick] = useState(0);

  const pendingPathRef = useRef(null);
  const tokenRef = useRef(null);
  const userRef = useRef(null);
  const roleRef = useRef(null);
  const knownRef = useRef(known);
  const savedRef = useRef(saved);
  const pickedRef = useRef(picked);
  const appliedRef = useRef(applied);
  const listSigRef = useRef('');
  const statsSigRef = useRef('');
  const enqSigRef = useRef('');
  const llSigRef = useRef({ l: '', e: '' });
  const enqStatusRef = useRef(null); // enquiry id → last seen status (for in-app alerts)
  const llSeenIdsRef = useRef(null); // enquiry ids seen by landlord (for in-app alerts)
  const toastTimer = useRef(null);

  const switchMode = useCallback((next) => {
    const target = next === 'landlord' ? 'landlord' : 'tenant';
    setMode(target);
    saveLastMode(target);
    navigate(target === 'landlord' ? '/landlord' : '/discover');
  }, [navigate]);

  /* The URL sets the mode only on landlord-only routes. Shared pages such as
     Profile and property details keep the current mode instead of resetting it. */
  useEffect(() => {
    if (!user?.id) return;
    if (location.pathname.startsWith('/landlord')) {
      setMode('landlord');
    } else if (!/^\/(profile|property\/|admin)/.test(location.pathname)) {
      setMode('tenant');
    }
  }, [location.pathname, user?.id]);

  /* Remember the mode the user is in, so the next launch lands there. */
  useEffect(() => {
    if (user?.id) saveLastMode(mode);
  }, [mode, user?.id]);

  useEffect(() => {
    setTokenGetter(() => tokenRef.current);
    return () => setTokenGetter(null);
  }, []);

  const showToast = useCallback((msg) => {
    setToast(String(msg));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  }, []);

  /* Browsing is login-free. Open the login screen only when an action needs an account.
     `path` is where the user goes after a successful login. */
  const openAuth = useCallback((path = null) => {
    pendingPathRef.current = path || null;
    try {
      if (path) sessionStorage.setItem(PENDING_KEY, path);
      else sessionStorage.removeItem(PENDING_KEY);
    } catch { /* ignore */ }
    setAuthOpen(true);
  }, []);

  const closeAuth = useCallback(() => {
    pendingPathRef.current = null;
    clearPendingPath();
    setAuthOpen(false);
  }, []);

  const updateUserProfile = useCallback(async (patch) => {
    const res = await api('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res?.user) {
      userRef.current = res.user;
      setUser(res.user);
    }
    return res?.user || null;
  }, []);

  const remember = useCallback((items) => {
    const arr = Array.isArray(items) ? items : [items];
    const next = new Map(knownRef.current);
    let changed = false;
    for (const l of arr) {
      if (!l || l.id == null) continue;
      next.set(l.id, { ...(next.get(l.id) || {}), ...l });
      changed = true;
    }
    if (!changed) return;
    knownRef.current = next;
    setKnown(next);
  }, []);

  const clearSession = useCallback(() => {
    tokenRef.current = null;
    userRef.current = null;
    roleRef.current = null;
    setToken(null);
    setUser(null);
    setMode('tenant');
    /* Public listings and stats stay loaded so browsing still works after logout. */
    setEnquiries([]);
    setLlListings([]);
    setLlEnquiries([]);
    setLlLoading(true);
    setNeedsProfile(false);
    setPendingProfile(null);
    setAuthOpen(false);
    setPicked(new Set());
    pickedRef.current = new Set();
    setSaved(new Set());
    savedRef.current = new Set();
    setRecent([]);
    knownRef.current = new Map();
    setKnown(new Map());
    setWorkspaceTick(0);
    setLastEvent(null);
    listSigRef.current = '';
    statsSigRef.current = '';
    enqSigRef.current = '';
    llSigRef.current = { l: '', e: '' };
    enqStatusRef.current = null;
    llSeenIdsRef.current = null;
    ['niv_saved', 'niv_recent', 'niv_enq', 'niv_split', 'niv_token', 'niv_user', LAST_MODE_KEY].forEach((k) => {
      try { localStorage.removeItem(k); } catch { /* ignore */ }
    });
  }, []);

  /* Turn a Supabase session into an app session. A Google sign-in for a new
     user has no profile yet, so we keep the token and ask for role + phone. */
  const settleSession = useCallback(async (session) => {
    if (!session?.access_token) return null;
    const tok = session.access_token;
    if (userRef.current?.id && userRef.current.id === session.user?.id) {
      tokenRef.current = tok;
      setToken(tok);
      return userRef.current;
    }
    const profile = await fetchProfile(tok);
    if (profile?._bannedError) {
      try { await sb.auth.signOut(); } catch { /* ignore */ }
      clearSession();
      showToast('🚫 ' + profile._bannedError);
      return null;
    }
    if (userRef.current?.id && userRef.current.id === session.user?.id) {
      tokenRef.current = tok;
      setToken(tok);
      return userRef.current;
    }
    if (profile?.role) {
      tokenRef.current = tok;
      userRef.current = profile;
      roleRef.current = profile.role;
      setToken(tok);
      setUser(profile);
      setNeedsProfile(false);
      setPendingProfile(null);
      const pending = pendingPathRef.current || readPendingPath();
      if (pending) {
        pendingPathRef.current = null;
        clearPendingPath();
        setAuthOpen(false);
        navigate(pending, { replace: true });
      }
      return profile;
    }
    const meta = session.user?.user_metadata || {};
    const email = session.user?.email || '';
    const name = String(meta.full_name || meta.name || meta.display_name || email.split('@')[0] || '').trim();
    tokenRef.current = tok;
    setToken(tok);
    setPendingProfile({ name, email });
    setNeedsProfile(true);
    return null;
  }, [navigate]);

  /* ── Boot: restore the Supabase session ── */
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data: { session } } = await sb.auth.getSession();
        if (session && active) await settleSession(session);
      } catch { /* ignore */ }
      if (active) setAuthLoading(false);
    })();

    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' && session) {
        tokenRef.current = session.access_token;
        setToken(session.access_token);
      }
      if (event === 'SIGNED_IN' && session) {
        settleSession(session);
      }
      if (event === 'SIGNED_OUT') {
        if (userRef.current || tokenRef.current) clearSession();
      }
    });
    return () => { active = false; sub?.subscription?.unsubscribe?.(); };
  }, [clearSession, settleSession]);

  /* Android: Google sign-in returns to the app through a deep link.
     Read the tokens from the link and create the Supabase session. */
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let handle = null;
    let cancelled = false;
    const onUrl = async (url) => {
      if (!url || !url.startsWith(OAUTH_NATIVE_REDIRECT)) return;
      try { await Browser.close(); } catch { /* ignore */ }
      const p = parseOAuthRedirect(url);
      if (p.error) {
        showToast('Google sign-in failed: ' + (p.error_description || p.error));
        return;
      }
      if (!p.access_token || !p.refresh_token) {
        showToast('Google sign-in did not return a session. Try again.');
        return;
      }
      const { data, error } = await sb.auth.setSession({ access_token: p.access_token, refresh_token: p.refresh_token });
      if (error) {
        showToast('Google sign-in failed: ' + error.message);
        return;
      }
      if (data?.session) await settleSession(data.session);
    };
    const sub = CapApp.addListener('appUrlOpen', (ev) => { onUrl(ev?.url); });
    sub.then((h) => { if (cancelled) h.remove(); else handle = h; });
    CapApp.getLaunchUrl().then((res) => { if (res?.url) onUrl(res.url); }).catch(() => {});
    return () => { cancelled = true; if (handle) handle.remove(); };
  }, [settleSession, showToast]);

  const signInWithGoogle = useCallback(async () => {
    const isNative = Capacitor.isNativePlatform();
    const redirectTo = isNative ? OAUTH_NATIVE_REDIRECT : (window.location.origin + OAUTH_WEB_PATH);
    const { data, error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: isNative,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw new Error(error.message);
    if (isNative) {
      if (!data?.url) throw new Error('Could not start Google sign-in.');
      await Browser.open({ url: data.url });
    }
  }, []);

  const completeGoogleProfile = useCallback(async ({ name, phone, role }) => {
    const tok = tokenRef.current;
    if (!tok) throw new Error('Your Google session expired. Try signing in again.');
    const cleanName = String(name || '').trim();
    if (cleanName.length < 2) throw new Error('Name must be at least 2 characters.');
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) throw new Error('Enter a valid 10-digit Indian mobile number.');
    if (!['tenant', 'landlord'].includes(role)) throw new Error('Choose Tenant or Landlord.');
    let res;
    try {
      res = await fetch(API_BASE + '/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify({ name: cleanName, phone: cleanPhone, role, termsAccepted: true, privacyAccepted: true }),
      });
    } catch {
      throw new Error('Network error while saving your profile. Try again.');
    }
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || 'Could not save your profile.');
    }
    const { user: profile } = await res.json();
    tokenRef.current = tok;
    userRef.current = profile;
    roleRef.current = profile.role;
    setToken(tok);
    setUser(profile);
    setNeedsProfile(false);
    setPendingProfile(null);
    setAuthLoading(false);
    saveLastMode(profile.role);
    const next = pendingPathRef.current || readPendingPath() || postLoginPath(profile.role, profile.role);
    pendingPathRef.current = null;
    clearPendingPath();
    setAuthOpen(false);
    navigate(next, { replace: true });
  }, [navigate]);

  const cancelGoogleProfile = useCallback(async () => {
    try { await sb.auth.signOut(); } catch { /* ignore */ }
    clearSession();
  }, [clearSession]);

  const login = useCallback(async (email, password) => {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    const tok = data.session.access_token;
    const profile = await fetchProfile(tok);
    if (profile?._bannedError) {
      try { await sb.auth.signOut(); } catch { /* ignore */ }
      throw new Error(profile._bannedError);
    }
    if (!profile?.role) {
      try { await sb.auth.signOut(); } catch { /* ignore */ }
      throw new Error('Account found, but no profile. Please register first.');
    }
    tokenRef.current = tok;
    userRef.current = profile;
    roleRef.current = profile.role;
    setToken(tok);
    setUser(profile);
    setNeedsProfile(false);
    setPendingProfile(null);
    setAuthLoading(false);
    const next = pendingPathRef.current || readPendingPath() || postLoginPath(profile.role);
    pendingPathRef.current = null;
    clearPendingPath();
    setAuthOpen(false);
    navigate(next, { replace: true });
  }, [navigate]);

  const register = useCallback(async ({ name, email, phone, password, role }) => {
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name } } });
    if (error) throw new Error(error.message);
    if (!data.session) throw new Error('Check your email to confirm your account, then log in.');
    const tok = data.session.access_token;
    let res;
    try {
      res = await fetch(API_BASE + '/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify({ name, phone, role, termsAccepted: true, privacyAccepted: true }),
      });
    } catch {
      throw new Error('Network error while creating your profile. Try again.');
    }
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || 'Profile save failed');
    }
    const { user: profile } = await res.json();
    tokenRef.current = tok;
    userRef.current = profile;
    roleRef.current = profile.role;
    setToken(tok);
    setUser(profile);
    setNeedsProfile(false);
    setPendingProfile(null);
    setAuthLoading(false);
    saveLastMode(role);
    const next = pendingPathRef.current || readPendingPath() || postLoginPath(profile.role, role);
    pendingPathRef.current = null;
    clearPendingPath();
    setAuthOpen(false);
    navigate(next, { replace: true });
  }, [navigate]);

  const logout = useCallback(async () => {
    try { await sb.auth.signOut(); } catch { /* ignore */ }
    clearSession();
    pendingPathRef.current = null;
    clearPendingPath();
    showToast('Logged out successfully');
    navigate('/discover', { replace: true });
  }, [clearSession, navigate, showToast]);

  /* ── Listings, stats, enquiries, landlord data ── */
  const refreshListings = useCallback(async (silent = false, override = null) => {
    const f = override || appliedRef.current;
    const qs = buildQuery(f);
    if (!silent) setListLoading(true);
    try {
      const res = await api('/api/listings' + (qs ? '?' + qs : ''));
      const list = Array.isArray(res) ? res : (res?.items || []);
      setLocationInfo(Array.isArray(res) ? null : (res?.location || null));
      const sig = listingSig(list);
      if (sig !== listSigRef.current) {
        listSigRef.current = sig;
        remember(list);
        setListings(list);
      }
    } catch (e) {
      if (!silent) showToast('Failed to load listings. ' + e.message);
    } finally {
      if (!silent) setListLoading(false);
    }
  }, [remember, showToast]);

  const refreshStats = useCallback(async () => {
    try {
      const s = await api('/api/stats');
      const sig = JSON.stringify(s);
      if (sig !== statsSigRef.current) {
        statsSigRef.current = sig;
        setStats((prev) => ({ ...prev, ...s }));
      }
    } catch { /* ignore */ }
  }, []);

  const refreshMyEnquiries = useCallback(async () => {
    if (!tokenRef.current) return;
    try {
      const rows = await api('/api/tenant/enquiries');
      const mapped = (rows || []).map((r) => ({
        id: r.id,
        listingId: r.listingId,
        propTitle: r.listingTitle || 'Property',
        propLocality: r.listingLocality || '',
        date: new Date(r.sentAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        name: r.name,
        phone: r.phone,
        status: r.status,
      }));
      const sig = JSON.stringify(mapped);
      if (sig !== enqSigRef.current) {
        enqSigRef.current = sig;
        setEnquiries(mapped);
      }
      /* In-app alert: the landlord accepted or declined one of my enquiries. */
      const prevStatus = enqStatusRef.current;
      enqStatusRef.current = new Map(mapped.map((e) => [e.id, e.status]));
      if (prevStatus) {
        for (const e of mapped) {
          const before = prevStatus.get(e.id);
          if (before && before !== e.status && (e.status === 'accepted' || e.status === 'rejected')) {
            showToast(e.status === 'accepted'
              ? `✅ Your enquiry for ${e.propTitle} was accepted`
              : `❌ Your enquiry for ${e.propTitle} was declined`);
          }
        }
      }
    } catch { /* ignore */ }
  }, [showToast]);

  const refreshLL = useCallback(async (silent = true) => {
    if (!tokenRef.current) return;
    if (!silent) setLlLoading(true);
    try {
      const [r1, r2] = await Promise.allSettled([
        api('/api/landlord/listings'),
        api('/api/landlord/enquiries'),
      ]);
      if (r1.status === 'fulfilled') {
        const sig = JSON.stringify(r1.value);
        if (sig !== llSigRef.current.l) {
          llSigRef.current.l = sig;
          remember(r1.value);
          setLlListings(r1.value);
        }
      } else if (!silent) {
        showToast('Could not load your listings.');
      }
      if (r2.status === 'fulfilled') {
        const rows = r2.value || [];
        const sig = JSON.stringify(rows);
        if (sig !== llSigRef.current.e) {
          llSigRef.current.e = sig;
          setLlEnquiries(rows);
          /* In-app alert: a new enquiry arrived for one of my listings. */
          const prevIds = llSeenIdsRef.current;
          llSeenIdsRef.current = new Set(rows.map((e) => e.id));
          if (prevIds && userRef.current?.id) {
            const fresh = rows.filter((e) => !prevIds.has(e.id) && e.tenantId !== userRef.current.id);
            if (fresh.length) {
              showToast(fresh.length === 1 ? `📬 New enquiry from ${fresh[0].name}` : `📬 ${fresh.length} new enquiries`);
            }
          }
        }
      }
    } finally {
      if (!silent) setLlLoading(false);
    }
  }, [remember, showToast]);

  const patchLLEnquiry = useCallback((id, status) => {
    setLlEnquiries((prev) => prev.map((e) => (e.id === id ? { ...e, status } : e)));
  }, []);

  const applyFilters = useCallback((next) => {
    const merged = { ...EMPTY_FILTERS, ...next };
    appliedRef.current = merged;
    setApplied(merged);
    refreshListings(false, merged);
  }, [refreshListings]);

  const applyTenantSearch = useCallback((q, silent = false) => {
    const merged = { ...appliedRef.current, q };
    appliedRef.current = merged;
    setApplied(merged);
    refreshListings(silent, merged);
  }, [refreshListings]);

  const ensureListing = useCallback(async (id) => {
    const num = Number(id);
    const existing = knownRef.current.get(num);
    if (existing && existing.flags) return existing;
    try {
      const l = await api('/api/listings/' + num);
      if (l && l.id != null) remember([l]);
      return l;
    } catch {
      return existing || null;
    }
  }, [remember]);

  /* Public listings load for every visitor, signed in or not. */
  useEffect(() => {
    refreshListings(false);
    refreshStats();
  }, [refreshListings, refreshStats]);

  /* Load the signed-in user's data. Both modes are available for one account. */
  useEffect(() => {
    if (!user?.id) return;
    refreshListings(true);
    refreshMyEnquiries();
    refreshLL(false);
  }, [user?.id]);

  /* Instant realtime sync through Supabase Realtime Broadcast.
     No database schema change is needed. A 60s safety poll + focus refresh
     cover reconnects when the socket is asleep. */
  useEffect(() => {
    let timer = null;
    const pending = new Set();

    const refreshAll = () => {
      refreshListings(true);
      refreshStats();
      if (tokenRef.current) {
        refreshMyEnquiries();
        refreshLL(true);
        setWorkspaceTick((t) => t + 1);
      }
    };
    const flush = () => {
      timer = null;
      const kinds = new Set(pending);
      pending.clear();
      if (kinds.has('listing')) {
        refreshListings(true);
        refreshStats();
        if (tokenRef.current) refreshLL(true);
        setAdminTick((t) => t + 1);
      }
      if (kinds.has('enquiry')) {
        if (tokenRef.current) {
          refreshLL(true);
          refreshMyEnquiries();
        }
        setWorkspaceTick((t) => t + 1);
        setAdminTick((t) => t + 1);
      }
      if (kinds.has('workspace')) setWorkspaceTick((t) => t + 1);
      if (kinds.has('admin')) setAdminTick((t) => t + 1);
    };

    const channel = sb.channel('nivasa-live');
    channel.on('broadcast', { event: 'change' }, (msg) => {
      const payload = msg?.payload;
      if (!payload) return;
      if (payload.kind === 'split' || payload.kind === 'rent') {
        setLastEvent({ ...payload, _t: Date.now() });
        return;
      }
      if (payload.kind === 'admin' && payload.action === 'user_banned' && payload.userId && payload.userId === userRef.current?.id) {
        sb.auth.signOut().catch(() => {});
        clearSession();
        showToast(payload.reason ? `🚫 Account banned: ${payload.reason}` : '🚫 Your account has been banned by the admin.');
        return;
      }
      if (payload.kind === 'listing' || payload.kind === 'enquiry' || payload.kind === 'workspace' || payload.kind === 'admin') {
        pending.add(payload.kind);
        if (!timer) timer = setTimeout(flush, 120);
      }
    });
    channel.subscribe();

    const wake = () => { if (document.visibilityState === 'visible') refreshAll(); };
    const poll = setInterval(wake, 60000);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
      sb.removeChannel(channel);
    };
  }, [refreshLL, refreshListings, refreshStats, refreshMyEnquiries]);

  /* ── Saved / recent / compare ── */
  const addRecent = useCallback((id) => {
    setRecent((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 10);
      saveLS('niv_recent', next);
      return next;
    });
  }, []);

  const toggleSaved = useCallback((id) => {
    const next = new Set(savedRef.current);
    if (next.has(id)) { next.delete(id); showToast('Removed from saved'); }
    else { next.add(id); showToast('❤️ Saved!'); }
    savedRef.current = next;
    setSaved(next);
    saveLS('niv_saved', [...next]);
  }, [showToast]);

  const togglePicked = useCallback((id) => {
    const next = new Set(pickedRef.current);
    if (next.has(id)) {
      next.delete(id);
      showToast('Removed from compare');
    } else {
      if (next.size >= 4) { showToast('Max 4 homes'); return; }
      next.add(id);
      showToast('⚖️ Added to compare');
    }
    pickedRef.current = next;
    setPicked(next);
  }, [showToast]);

  const setPref = useCallback((key, val) => {
    setPrefsState((prev) => {
      const next = { ...prev, [key]: val };
      saveLS('niv_prefs', next);
      return next;
    });
  }, []);

  const value = useMemo(() => ({
    user, token, authLoading, login, register, logout, updateUserProfile,
    mode, switchMode,
    needsProfile, pendingProfile, signInWithGoogle, completeGoogleProfile, cancelGoogleProfile,
    authOpen, openAuth, closeAuth,
    known, remember, ensureListing,
    listings, listLoading, applied, locationInfo, stats, applyFilters, applyTenantSearch, refreshListings,
    enquiries, refreshMyEnquiries,
    llListings, llEnquiries, llLoading, refreshLL, patchLLEnquiry,
    saved, recent, picked, addRecent, toggleSaved, togglePicked,
    prefs, setPref,
    lastEvent, workspaceTick, adminTick, toast, showToast,
    API_BASE,
  }), [
    user, token, authLoading, login, register, logout, updateUserProfile,
    mode, switchMode,
    needsProfile, pendingProfile, signInWithGoogle, completeGoogleProfile, cancelGoogleProfile,
    authOpen, openAuth, closeAuth,
    known, remember, ensureListing,
    listings, listLoading, applied, locationInfo, stats, applyFilters, applyTenantSearch, refreshListings,
    enquiries, refreshMyEnquiries, llListings, llEnquiries, llLoading, refreshLL, patchLLEnquiry,
    saved, recent, picked, addRecent, toggleSaved, togglePicked, prefs, setPref,
    lastEvent, workspaceTick, adminTick, toast, showToast,
  ]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
