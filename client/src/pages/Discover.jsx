import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp, filterCount } from '../state/AppContext.jsx';
import { api } from '../lib/api.js';
import { inr, stars, TI } from '../lib/format.js';
import { Photo, Avatar } from '../components/ui.jsx';

const SORTS = [
  { key: '', label: '✨ Recommended' },
  { key: 'rent', label: '💸 Cheapest' },
  { key: 'total', label: '📊 Best value' },
  { key: 'rating', label: '⭐ Rating' },
];

export default function Discover() {
  const {
    user, listings, listLoading, applied, stats,
    saved, picked, applyTenantSearch, toggleSaved, togglePicked, addRecent, logout, showToast, switchMode, openAuth,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [q, setQ] = useState(applied.q || '');
  const [sortKey, setSortKey] = useState('');
  const [page, setPage] = useState(0);
  const [ac, setAc] = useState([]);
  const [acOpen, setAcOpen] = useState(false);
  const acTimer = useRef(null);
  const searchTimer = useRef(null);
  const wrapRef = useRef(null);
  const perPage = 6;

  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => () => { clearTimeout(acTimer.current); clearTimeout(searchTimer.current); }, []);
  useEffect(() => { setPage(0); }, [applied, sortKey]);
  useEffect(() => { setQ(applied.q || ''); }, [applied.q]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setAcOpen(false);
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const sorted = useMemo(() => {
    const term = q.trim().toLowerCase();
    let pool = listings;
    if (term) {
      const prefixOrWord = (f, exact, prefix, word) => {
        if (!f) return 0;
        if (f === term) return exact;
        if (f.startsWith(term)) return prefix;
        if (term.length >= 2 && f.split(/[\s,./-]+/).some((w) => w.startsWith(term))) return word;
        return 0;
      };
      pool = listings
        .map((l) => {
          const score = Math.max(
            prefixOrWord(String(l.title || '').toLowerCase(), 140, 120, 90),
            prefixOrWord(String(l.locality || '').toLowerCase(), 110, 95, 75),
            prefixOrWord(String(l.society || '').toLowerCase(), 80, 65, 50),
          );
          return { l, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || a.l.id - b.l.id)
        .map((x) => x.l);
    }
    const keyFn = {
      rent: (l) => l.rent,
      total: (l) => l.dealGuard?.monthly?.estimatedTotal ?? Infinity,
      rating: (l) => -(l.rating || 0),
    }[sortKey];
    return keyFn ? [...pool].sort((a, b) => keyFn(a) - keyFn(b)) : [...pool];
  }, [listings, sortKey, q]);

  const shown = sorted.slice(0, (page + 1) * perPage);
  const filtersActive = filterCount(applied);

  const runSearch = (term, silent = false) => {
    clearTimeout(searchTimer.current);
    setAcOpen(false);
    applyTenantSearch(term, silent);
  };

  const onSearchInput = (v) => {
    setQ(v);
    clearTimeout(acTimer.current);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      applyTenantSearch(v, true);
    }, 220);
    if (!v.trim()) { setAc([]); setAcOpen(false); return; }
    acTimer.current = setTimeout(async () => {
      try {
        const locs = await api('/api/localities?q=' + encodeURIComponent(v));
        setAc(locs || []);
        setAcOpen((locs || []).length > 0);
      } catch { setAcOpen(false); }
    }, 200);
  };

  const goHome = () => {
    if (q || applied.q || filtersActive) {
      setQ('');
      setSortKey('');
      applyTenantSearch('', true);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openDetail = (id) => {
    addRecent(id);
    navigate(`/property/${id}`, { state: { from: '/discover' } });
  };

  const onLogout = () => {
    if (window.confirm('Log out of Nivasa?')) logout();
    else showToast('Logout cancelled');
  };

  return (
    <div id="view-home" className="view active">
      <div className="home-hdr">
        <div className="hdr-inner">
          <div className="hdr-top">
            <button type="button" className="logo-row logo-home-btn" onClick={goHome} aria-label="Nivasa Home">
              <div className="logo-icon">
                <svg width="18" height="18" viewBox="0 0 36 36" fill="none"><path d="M8 17.5 18 9l10 8.5V28h-6v-6h-8v6H8z" fill="#F5EFE6" /></svg>
              </div>
              <span className="logo-text">nivasa.</span>
            </button>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
              {user ? (
                <button type="button" className="hdr-capsule" onClick={onLogout}>
                  <span>Log out</span>
                </button>
              ) : (
                <button type="button" id="loginBtnTop" className="hdr-capsule solid" onClick={() => openAuth()}>
                  <span>Log in</span>
                </button>
              )}
              <button
                type="button"
                className="hdr-avatar-btn"
                onClick={() => (user ? navigate('/profile') : openAuth('/profile'))}
                aria-label="Open profile"
                title={user ? `${user.name || 'Profile'} — View profile` : 'Sign in & Profile'}
              >
                <Avatar user={user} className="avatar-circle hdr-avatar-img" />
              </button>
            </div>
          </div>
          <div className="hero-ey">A smarter way to find home</div>
          <h1 className="hero-h1">Find a place<br />that feels like <em>yours.</em></h1>
          <p className="hero-sub">Good homes. Clear costs. No awkward surprises.</p>
          <div className="stats-row">
            <span className="stat-pill" id="stat-homes">🏠 {stats.totalListings} homes</span>
            <span className="stat-pill" id="stat-areas">📍 {stats.localities} localities</span>
            <span className="stat-pill" id="stat-nobrok">✓ {stats.noBrokerage} no brokerage</span>
          </div>
        </div>
      </div>

      <div className="search-wrap" style={{ position: 'relative' }} ref={wrapRef}>
        <div className="search-bar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7A7A7A" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>
          <input
            id="search-q" type="text" name="search" placeholder="Search property name or locality…" autoComplete="on" autoCorrect="on" spellCheck enterKeyHint="search"
            value={q}
            onChange={(e) => onSearchInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { setAcOpen(false); runSearch(q, true); } }}
          />
          {q ? (
            <button
              type="button"
              className="search-clear"
              onClick={() => { setQ(''); setAc([]); setAcOpen(false); runSearch('', true); }}
              aria-label="Clear search"
            >✕</button>
          ) : null}
        </div>
        <div className={'autocomplete-list' + (acOpen ? ' open' : '')} id="acList">
          {ac.map((loc) => (
            <div className="ac-item" key={loc} onClick={() => { setQ(loc); runSearch(loc, true); }}>{loc}</div>
          ))}
        </div>
      </div>

      <div className="filter-row" id="sortChips">
        {SORTS.map((s) => (
          <button type="button" key={s.key} className={'fchip' + (sortKey === s.key ? ' active' : '')} onClick={() => setSortKey(s.key)}>{s.label}</button>
        ))}
        <button type="button" className="fchip" id="filterBtn" onClick={() => navigate('/discover/filters', { state: { backgroundLocation: location } })}>
          ⚙️ Filters<span className={'badge' + (filtersActive ? ' show' : '')} id="filterBadge">{filtersActive}</span>
        </button>
      </div>

      <div className="sec-hdr">
        <span className="sec-title" id="listCount">{sorted.length} home{sorted.length !== 1 ? 's' : ''} found</span>
        <span className="sec-link" onClick={() => navigate('/map')}>View on map ↗</span>
      </div>

      <div className="list-grid" id="listGrid">
        {listLoading ? (
          <><div className="skel skel-card" /><div className="skel skel-card" /><div className="skel skel-card" /></>
        ) : !sorted.length ? (
          <div className="empty" style={{ gridColumn: '1 / -1' }}>
            <div className="empty-ico">🔍</div>
            <div className="empty-ttl">{q.trim() ? 'No listing available' : 'No homes found'}</div>
            <p className="empty-sub">
              {q.trim()
                ? `No listing available matching "${q.trim()}". Try another property name or locality.`
                : 'Try adjusting your filters.'}
            </p>
            {(q.trim() || filtersActive > 0) && (
              <button
                type="button"
                className="btn-ghost"
                style={{ width: 'auto', margin: '12px auto 0', padding: '9px 18px' }}
                onClick={() => { setQ(''); runSearch('', true); }}
              >
                Show all homes
              </button>
            )}
          </div>
        ) : shown.map((l) => {
          const n = l.flags?.length || 0;
          const pk = picked.has(l.id);
          const sv = saved.has(l.id);
          const photo = l.photoUrls && l.photoUrls[0];
          return (
            <div className={'lcard' + (pk ? ' selected' : '')} key={l.id} onClick={() => openDetail(l.id)}>
              <div className="lcard-img">
                {TI[l.type] || '🏠'}
                <Photo src={photo} alt={l.title} />
                <button
                  type="button" className="lcard-save" aria-label={sv ? 'Remove from saved' : 'Save home'}
                  onClick={(e) => { e.stopPropagation(); toggleSaved(l.id); }}
                >{sv ? '❤️' : '🤍'}</button>
                {(l.tags || []).length > 0 && (
                  <div className="lcard-tags">
                    {(l.tags || []).slice(0, 2).map((t) => <div className="lcard-tag" key={t}>{t}</div>)}
                  </div>
                )}
              </div>
              <div className="lcard-body">
                <div className="lcard-meta">{l.type} · {l.bhk} BHK · {l.furnishing}</div>
                <div className="lcard-name">{l.title}</div>
                <div className="lcard-loc">📍 {l.locality}</div>
                <div className="lcard-specs">
                  {l.carpetArea ? <span className="spec">📐 {l.carpetArea} sqft</span> : null}
                  {l.floor ? <span className="spec">🏢 Fl.{l.floor}/{l.totalFloors || '?'}</span> : null}
                  <span className="spec">📅 {l.availableFrom || 'Soon'}</span>
                </div>
                <div className="lcard-foot">
                  <div>
                    <div className="lcard-price">{inr(l.rent)}<span>/mo</span></div>
                    <div className="lcard-total">~{inr(l.dealGuard?.monthly?.estimatedTotal)} total</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}>
                    <span className={n ? 'fwarn' : 'fok'}>{n ? n + ' ⚑' : '✓ Clear'}</span>
                    {l.rating ? <div className="stars">{stars(l.rating)} {l.rating}</div> : null}
                    <div className={'ccheck' + (pk ? ' on' : '')} onClick={(e) => { e.stopPropagation(); togglePicked(l.id); }}>{pk ? '✓' : ''}</div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {!listLoading && shown.length < sorted.length && (
        <button type="button" className="load-more-btn" id="loadMoreBtn" onClick={() => setPage((p) => p + 1)}>Load more homes ↓</button>
      )}
    </div>
  );
}
