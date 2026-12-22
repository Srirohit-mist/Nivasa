import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp, filterCount, EMPTY_FILTERS } from '../state/AppContext.jsx';
import { api } from '../lib/api.js';
import { inr, stars, TI } from '../lib/format.js';
import { Photo, Avatar } from '../components/ui.jsx';
import desiVillaImg from '../assets/deals/desi-villa.jpg';
import desiApartmentImg from '../assets/deals/desi-apartment.jpg';
import desiFestiveImg from '../assets/deals/desi-festive.jpg';
import doorwayImg from '../assets/doorway.webp';

const DESI_PROMO_SLIDES = [
  {
    id: 'utsav',
    img: desiVillaImg,
    eyebrow: 'APNA GHAR UTSAV · LIVE DEALS',
    title: 'Naye ghar ki shuruwat,',
    em: 'bilkul set hai.',
    sub: 'Direct landlord deals, zero hidden brokerage & flexible move-ins across Hyderabad.',
    cta: 'Explore Deals',
    action: 'deals',
  },
  {
    id: 'savings',
    img: desiApartmentImg,
    eyebrow: 'SHANDAAR SAVINGS · ZERO CHHUPA KHARCHA',
    title: 'Zyada ghar dekho,',
    em: 'kharcha bachao.',
    sub: 'Unlock 1st-month rent drops, half-deposit homes & DealGuard transparency on every flat.',
    cta: 'See Top Offers',
    action: 'cheapest',
  },
  {
    id: 'griha',
    img: desiFestiveImg,
    eyebrow: 'GRIHA PRAVESH SPECIAL · VERIFIED HOMES',
    title: 'Pakka hisab,',
    em: 'bilkul apna ghar.',
    sub: 'Curated villas, gated flats & roommate-friendly homes with instant visit scheduling.',
    cta: 'View Villas & Flats',
    action: 'all',
  },
];

const CURATED_DESI_TILES = [
  { id: 'tile-deals', badge: 'LIVE OFFERS', title: 'Owner Deals', off: 'Rent Drops & Perks', img: desiFestiveImg, filter: 'deals' },
  { id: 'tile-nobrok', badge: 'ZERO FEE', title: 'No Brokerage', off: 'Save 100% Fee', img: desiApartmentImg, filter: 'best' },
  { id: 'tile-villa', badge: 'APNA VILLA', title: 'Curated Villas', off: 'Garden & Courtyard', img: desiVillaImg, filter: 'villas' },
];

const SORTS = [
  { key: '', label: '✨ Recommended' },
  { key: 'deals', label: '🎁 Hot Deals' },
  { key: 'rent', label: '💸 Cheapest' },
  { key: 'total', label: '📊 Best value' },
  { key: 'rating', label: '⭐ Rating' },
];

let hasPlayedDealsEntrance = false;

export default function Discover({ splashBusy = false }) {
  const {
    user, listings, listLoading, applied, locationInfo, stats,
    saved, picked, applyTenantSearch, applyFilters, toggleSaved, togglePicked, addRecent, logout, showToast, switchMode, openAuth,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [q, setQ] = useState(applied.q || '');
  const [sortKey, setSortKey] = useState('');
  const [page, setPage] = useState(0);
  const [ac, setAc] = useState([]);
  const [acOpen, setAcOpen] = useState(false);
  const [dealsRevealed, setDealsRevealed] = useState(() => hasPlayedDealsEntrance && !splashBusy);
  const [dealsExpanded, setDealsExpanded] = useState(true);
  const [slideIdx, setSlideIdx] = useState(0);
  const acTimer = useRef(null);
  const searchTimer = useRef(null);
  const wrapRef = useRef(null);
  const listHdrRef = useRef(null);
  const dealTouchX = useRef(null);
  const perPage = 6;

  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => () => { clearTimeout(acTimer.current); clearTimeout(searchTimer.current); }, []);
  useEffect(() => { setPage(0); }, [applied, sortKey]);
  useEffect(() => { setQ(applied.q || ''); }, [applied.q]);

  // Smoothly slide deals up & push listings down right after opening animation finishes
  useEffect(() => {
    if (splashBusy) { setDealsRevealed(false); return undefined; }
    if (hasPlayedDealsEntrance) { setDealsRevealed(true); return undefined; }
    const t = setTimeout(() => {
      hasPlayedDealsEntrance = true;
      setDealsRevealed(true);
    }, 110);
    return () => clearTimeout(t);
  }, [splashBusy]);

  // Auto-rotate Desi promo carousel
  useEffect(() => {
    if (!dealsRevealed || !dealsExpanded) return undefined;
    const iv = setInterval(() => setSlideIdx((i) => (i + 1) % DESI_PROMO_SLIDES.length), 5000);
    return () => clearInterval(iv);
  }, [dealsRevealed, dealsExpanded]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setAcOpen(false);
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const dealListings = useMemo(() => listings.filter((l) => !!l.deal), [listings]);

  const sorted = useMemo(() => {
    const term = q.trim().toLowerCase();
    let pool = listings;
    if (sortKey === 'deals') {
      pool = pool.filter((l) => !!l.deal);
    }
    if (term) {
      const prefixOrWord = (f, exact, prefix, word) => {
        if (!f) return 0;
        if (f === term) return exact;
        if (f.startsWith(term)) return prefix;
        if (term.length >= 2 && f.split(/[\s,./-]+/).some((w) => w.startsWith(term))) return word;
        return 0;
      };
      pool = pool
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

  const handlePromoAction = (action) => {
    if (action === 'deals') {
      if (dealListings.length) {
        setSortKey('deals');
      } else {
        setSortKey('total');
        showToast('Showing best-value homes & zero-brokerage picks');
      }
    } else if (action === 'cheapest') {
      setSortKey('rent');
    } else if (action === 'villas') {
      setQ('Villa');
      runSearch('Villa', true);
    } else {
      setSortKey('');
    }
    setTimeout(() => {
      listHdrRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  return (
    <div id="view-home" className="view active">
      <div className="home-hdr">
        <img src={doorwayImg} alt="" className="hero-doorway" aria-hidden="true" />
        <div className="hdr-inner">
          <div className="hdr-top">
            <button type="button" className="logo-row logo-home-btn" onClick={goHome} aria-label="Nivasa Home">
              <div className="logo-icon">
                <img src={doorwayImg} alt="" className="brand-mark" />
              </div>
              <span className="logo-text">nivasa<span className="brand-dot">.</span></span>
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
          <button type="button" key={s.key} className={'fchip' + (sortKey === s.key ? ' active' : '')} onClick={() => setSortKey(s.key)}>
            {s.label}
            {s.key === 'deals' && dealListings.length > 0 ? <span className="badge show">{dealListings.length}</span> : null}
          </button>
        ))}
        <button type="button" className="fchip" id="filterBtn" onClick={() => navigate('/discover/filters', { state: { backgroundLocation: location } })}>
          ⚙️ Filters<span className={'badge' + (filtersActive ? ' show' : '')} id="filterBadge">{filtersActive}</span>
        </button>
        <button
          type="button"
          className={'fchip' + (dealsExpanded ? ' active' : '')}
          onClick={() => setDealsExpanded((v) => !v)}
        >
          {dealsExpanded ? '✨ Hide Deals' : '🎁 Show Deals'}
        </button>
      </div>

      {/* Ixigo-inspired Desi Deals & Multi-Image Carousel (slides up smoothly, pushing listings down) */}
      <div className={'deals-stage' + (dealsRevealed && dealsExpanded ? ' open' : '')} aria-hidden={!(dealsRevealed && dealsExpanded)}>
        <div className="deals-stage-clip">
          <div className="deals-inner">
            <div
              className="deals-hero"
              onTouchStart={(e) => { dealTouchX.current = e.touches[0].clientX; }}
              onTouchEnd={(e) => {
                if (dealTouchX.current == null) return;
                const dx = dealTouchX.current - e.changedTouches[0].clientX;
                if (Math.abs(dx) > 36) {
                  setSlideIdx((i) => (i + (dx > 0 ? 1 : -1) + DESI_PROMO_SLIDES.length) % DESI_PROMO_SLIDES.length);
                }
                dealTouchX.current = null;
              }}
            >
              <div className="deals-track" style={{ transform: `translate3d(-${slideIdx * 100}%, 0, 0)` }}>
                {DESI_PROMO_SLIDES.map((sl) => (
                  <div className="deals-slide" key={sl.id}>
                    <img src={sl.img} alt={sl.eyebrow} className="deals-hero-bg" />
                    <div className="deals-hero-scrim" />
                    <div className="deals-hero-content">
                      <span className="deals-eyebrow">{sl.eyebrow}</span>
                      <h2 className="deals-hero-ttl">
                        {sl.title} <em>{sl.em}</em>
                      </h2>
                      <p className="deals-hero-sub">{sl.sub}</p>
                      <button
                        type="button"
                        className="deals-cta-btn"
                        onClick={() => handlePromoAction(sl.action)}
                      >
                        {sl.cta} →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="deals-controls">
                <div className="deals-dots" role="tablist" aria-label="Deal highlights">
                  {DESI_PROMO_SLIDES.map((sl, i) => (
                    <button
                      type="button"
                      key={sl.id}
                      className={'deals-dot' + (i === slideIdx ? ' active' : '')}
                      onClick={() => setSlideIdx(i)}
                      aria-label={`Slide ${i + 1}`}
                    />
                  ))}
                </div>
                <div className="deals-thumbs">
                  {DESI_PROMO_SLIDES.map((sl, i) => (
                    <button
                      type="button"
                      key={sl.id}
                      className={'deals-thumb' + (i === slideIdx ? ' active' : '')}
                      onClick={() => setSlideIdx(i)}
                      aria-label={sl.cta}
                    >
                      <img src={sl.img} alt="" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="deals-strip">
              {dealListings.map((dl) => (
                <button
                  type="button"
                  key={`deal-${dl.id}`}
                  className="deal-tile live"
                  onClick={() => openDetail(dl.id)}
                >
                  <div className="deal-tile-left">
                    <span className="deal-tile-badge">{dl.deal.badge || 'OFFER'}</span>
                    <div className="deal-tile-ttl">{dl.title}</div>
                    <div className="deal-tile-off">{dl.deal.discountText || dl.deal.title}</div>
                    <div className="deal-tile-loc">📍 {dl.locality} · {inr(dl.rent)}/mo</div>
                  </div>
                  <div className="deal-tile-media">
                    {dl.photoUrls?.[0] ? <Photo src={dl.photoUrls[0]} alt={dl.title} /> : <img src={desiFestiveImg} alt={dl.title} />}
                  </div>
                </button>
              ))}
              {CURATED_DESI_TILES.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  className="deal-tile"
                  onClick={() => handlePromoAction(t.filter === 'best' ? 'cheapest' : t.filter)}
                >
                  <div className="deal-tile-left">
                    <span className="deal-tile-badge subtle">{t.badge}</span>
                    <div className="deal-tile-ttl">{t.title}</div>
                    <div className="deal-tile-off">{t.off}</div>
                    <div className="deal-tile-loc">Explore →</div>
                  </div>
                  <div className="deal-tile-media">
                    <img src={t.img} alt={t.title} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="sec-hdr" ref={listHdrRef}>
        <span className="sec-title" id="listCount">{sorted.length} home{sorted.length !== 1 ? 's' : ''} found</span>
        <span className="sec-link" onClick={() => navigate('/map')}>View on map ↗</span>
      </div>

      {locationInfo && locationInfo.requested && (
        <div className={'loc-note' + (locationInfo.exact ? '' : ' nearest')}>
          <span>
            {locationInfo.notice === 'nearest'
              ? `📍 No homes in “${locationInfo.requested}”. Showing nearest homes${locationInfo.state ? ` in ${locationInfo.state}` : ''} — closest first${locationInfo.maxKm ? ` (up to ${locationInfo.maxKm} km away)` : ''}.`
              : locationInfo.notice === 'not_available_in_state'
                ? `📍 Not available in ${locationInfo.state || 'your state'} for “${locationInfo.requested}”.`
                : locationInfo.notice === 'no_match'
                  ? `📍 No homes in ${locationInfo.state || 'that state'} match these filters for “${locationInfo.requested}”.`
                  : locationInfo.notice === 'not_found'
                    ? `📍 We could not find “${locationInfo.requested}”.`
                    : `📍 Showing homes in “${locationInfo.requested}”`}
          </span>
          <button type="button" className="loc-clear" onClick={() => applyFilters({ ...applied, loc: '' })}>Clear location ✕</button>
        </div>
      )}

      <div className="list-grid" id="listGrid">
        {listLoading ? (
          <><div className="skel skel-card" /><div className="skel skel-card" /><div className="skel skel-card" /></>
        ) : !sorted.length ? (
          <div className="empty" style={{ gridColumn: '1 / -1' }}>
            <div className="empty-ico">{locationInfo?.notice === 'not_available_in_state' ? '📍' : '🔍'}</div>
            <div className="empty-ttl">
              {locationInfo?.notice === 'not_available_in_state'
                ? 'Not available in your state'
                : locationInfo?.notice === 'no_match'
                  ? 'No matching homes'
                  : locationInfo?.notice === 'not_found'
                    ? 'Location not found'
                    : q.trim() ? 'No listing available' : 'No homes found'}
            </div>
            <p className="empty-sub">
              {locationInfo?.notice === 'not_available_in_state'
                ? `No rooms are available in ${locationInfo.state || 'your state'} right now. Try another city, or clear the location filter.`
                : locationInfo?.notice === 'no_match'
                  ? `No homes in ${locationInfo.state || 'that state'} match these filters. Remove a filter or try a nearby city.`
                  : locationInfo?.notice === 'not_found'
                    ? 'Check the spelling, or search by locality, city or a 6-digit PIN code.'
                    : q.trim()
                      ? `No listing available matching "${q.trim()}". Try another property name or locality.`
                      : 'Try adjusting your filters.'}
            </p>
            {(locationInfo?.requested || q.trim() || filtersActive > 0) && (
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                {locationInfo?.requested && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ width: 'auto', margin: '12px 0 0', padding: '9px 18px' }}
                    onClick={() => applyFilters({ ...applied, loc: '' })}
                  >
                    Clear location
                  </button>
                )}
                {(q.trim() || filtersActive > 0) && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ width: 'auto', margin: '12px 0 0', padding: '9px 18px' }}
                    onClick={() => {
                      setQ('');
                      if (locationInfo?.requested) applyFilters({ ...EMPTY_FILTERS });
                      else runSearch('', true);
                    }}
                  >
                    Show all homes
                  </button>
                )}
              </div>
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
                {l.deal && (
                  <div className="lcard-deal-ribbon">🎁 {l.deal.discountText || l.deal.badge || 'DEAL'}</div>
                )}
                {(l.tags || []).length > 0 && (
                  <div className="lcard-tags">
                    {(l.tags || []).slice(0, 2).map((t) => <div className="lcard-tag" key={t}>{t}</div>)}
                  </div>
                )}
              </div>
              <div className="lcard-body">
                <div className="lcard-meta">
                  {l.type}
                  {l.unitNumber ? ` · ${l.unitNumber}` : ''}
                  {` · ${l.bhk} BHK · ${l.furnishing}`}
                  {l.type === 'Building' && l.unitsTotal > 1 ? ` · ${l.availableUnits ?? l.unitsTotal} flats free` : ''}
                </div>
                <div className="lcard-name">{l.title}</div>
                <div className="lcard-loc">📍 {l.locality}{l.distanceKm != null ? ` · ${l.distanceKm} km away` : ''}</div>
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
