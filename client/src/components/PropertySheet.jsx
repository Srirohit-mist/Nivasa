import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { inr, stars, TI } from '../lib/format.js';
import { Photo, Sparkline } from './ui.jsx';
import PhotoViewer from './PhotoViewer.jsx';
import doorwayImg from '../assets/doorway.webp';

export default function PropertySheet() {
  const { id } = useParams();
  const numId = Number(id);
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user, known, ensureListing, listings, saved, picked,
    toggleSaved, togglePicked, addRecent, showToast, openAuth,
  } = useApp();

  const listing = known.get(numId);
  const [loading, setLoading] = useState(!listing || !listing.flags);
  const [galIdx, setGalIdx] = useState(0);
  const [viewerIdx, setViewerIdx] = useState(null);
  const touchX = useRef(null);
  const swipedRef = useRef(false);

  useEffect(() => {
    let active = true;
    if (!listing || !listing.flags) {
      setLoading(true);
      ensureListing(numId).finally(() => { if (active) setLoading(false); });
    } else {
      setLoading(false);
    }
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numId, ensureListing]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setGalIdx(0);
    setViewerIdx(null);
  }, [numId]);

  const close = () => {
    if (location.state?.from) navigate(-1);
    else navigate(location.pathname.startsWith('/landlord') ? '/landlord' : '/discover', { replace: true });
  };
  const goHome = () => navigate('/discover');

  if (!listing && loading) {
    return (
      <div className="prop-page" id="dSheet">
        <div className="gallery-wrap">
          <div className="skel" style={{ width: '100%', height: '100%' }} />
          <button type="button" className="gallery-home" onClick={goHome} aria-label="Home">🏠</button>
          <button type="button" className="gallery-close" onClick={close} aria-label="Close">✕</button>
        </div>
        <div className="d-body"><div className="skel" style={{ height: 120, marginTop: 12 }} /></div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="prop-page" id="dSheet">
        <div className="empty" style={{ paddingTop: 96 }}>
          <div className="empty-ico">🏚️</div>
          <div className="empty-ttl">Listing not found</div>
          <p className="empty-sub">This home may have been removed by the owner.</p>
          <button type="button" className="btn-primary" style={{ marginTop: 18, maxWidth: 260, marginInline: 'auto' }} onClick={goHome}>Go to Home</button>
        </div>
      </div>
    );
  }

  const photos = (listing.photoUrls || []).filter(Boolean);
  const slides = photos.length ? photos : [null];
  const idx = Math.min(galIdx, slides.length - 1);
  const goTo = (i) => setGalIdx(Math.max(0, Math.min(slides.length - 1, i)));

  const g = listing.dealGuard || {
    monthly: { confirmed: listing.rent, utilitiesEstimate: listing.utilitiesEst || 0, estimatedTotal: listing.rent + (listing.maintenance || 0) + (listing.parking || 0) + (listing.utilitiesEst || 0) },
    upfront: { total: listing.deposit == null ? null : listing.deposit + (listing.brokerage || 0) + (listing.oneTimeFees || 0) },
  };

  const parts = [
    ['Rent', listing.rent || 0, '#1B3A2F'],
    ['Maint+Park', (listing.maintenance || 0) + (listing.parking || 0), '#4A7B65'],
    ['Utilities', listing.utilitiesEst || 0, '#7FB99A'],
  ];
  const totalParts = parts.reduce((s, p) => s + p[1], 0) || 1;

  const flags = listing.flags || [];
  const sv = saved.has(listing.id);
  const pk = picked.has(listing.id);

  const similar = listings
    .filter((x) => x.id !== listing.id && (x.locality === listing.locality || x.bhk === listing.bhk))
    .slice(0, 6);
  const simItems = similar.length ? similar : listings.filter((x) => x.id !== listing.id).slice(0, 6);

  const share = async () => {
    const url = window.location.href;
    const text = `Check out ${listing.title} in ${listing.locality} at ${inr(listing.rent)}/mo`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Nivasa', text, url }); } catch { /* cancelled */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); } catch { /* ignore */ }
    showToast('📋 Link copied!');
  };

  const callOwner = () => {
    if (listing.ownerPhone) window.location.href = 'tel:' + listing.ownerPhone;
    else showToast('Phone not listed');
  };

  const waOwner = () => {
    if (!listing.ownerPhone) { showToast('Phone not listed'); return; }
    const msg = encodeURIComponent(`Hi, I'm interested in "${listing.title}" on Nivasa at ${inr(listing.rent)}/mo.`);
    window.open('https://wa.me/' + listing.ownerPhone.replace(/\D/g, '') + '?text=' + msg, '_blank');
  };

  const isOwnListing = !!user && listing.ownerId != null && String(listing.ownerId) === String(user.id);

  const openEnquiry = () => {
    /* Login is needed only at this step. After login the enquiry form opens. */
    if (!user) { openAuth(`/property/${listing.id}/enquire`); return; }
    if (isOwnListing) { showToast('This is your own listing. You cannot enquire about it.'); return; }
    navigate(`/property/${listing.id}/enquire`, {
      state: { backgroundLocation: location.state?.backgroundLocation, from: location.state?.from },
    });
  };

  const openOther = (sid) => {
    addRecent(sid);
    navigate(`/property/${sid}`, { replace: true, state: location.state });
  };

  return (
    <>
      <div className="prop-page" id="dSheet">
        <div
          className="gallery-wrap"
          onTouchStart={(e) => {
            e.stopPropagation();
            swipedRef.current = false;
            touchX.current = e.touches[0].clientX;
          }}
          onTouchMove={(e) => { e.stopPropagation(); }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            if (touchX.current == null) return;
            const dx = touchX.current - e.changedTouches[0].clientX;
            if (Math.abs(dx) > 36) {
              swipedRef.current = true;
              goTo(idx + (dx > 0 ? 1 : -1));
            }
            touchX.current = null;
          }}
        >
          <div className="gallery-inner" style={{ transform: `translateX(-${idx * 100}%)` }}>
            {slides.map((u, i) => (
              <div
                className="gallery-slide"
                key={i}
                style={u ? { cursor: 'zoom-in' } : undefined}
                onClick={() => { if (u && !swipedRef.current) setViewerIdx(i); }}
              >
                {TI[listing.type] || '🏠'}
                {u ? <Photo src={u} alt={`${listing.title} photo ${i + 1}`} /> : null}
              </div>
            ))}
          </div>
          <button type="button" className="gallery-home" onClick={goHome} aria-label="Go to Home" title="Home">
            <img src={doorwayImg} alt="" className="brand-mark" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </button>
          <button type="button" className="gallery-close" onClick={close} aria-label="Back">✕</button>
          <button type="button" className="gallery-share" onClick={share} aria-label="Share">↑</button>
          {photos.length > 0 && (
            <button
              type="button"
              className="gallery-expand"
              onClick={() => setViewerIdx(idx)}
              aria-label="Open fullscreen photos"
              title="Open fullscreen"
            >⛶</button>
          )}
          <div className="gallery-counter">{idx + 1} / {slides.length}</div>
          {slides.length > 1 && (
            <>
              <div className="gallery-dots">
                {slides.map((_, i) => <div key={i} className={'gdot' + (i === idx ? ' active' : '')} onClick={() => goTo(i)} />)}
              </div>
              <button type="button" className="gallery-prev" onClick={() => goTo(idx - 1)} aria-label="Previous photo">‹</button>
              <button type="button" className="gallery-next" onClick={() => goTo(idx + 1)} aria-label="Next photo">›</button>
            </>
          )}
        </div>

        <div className="d-body prop-layout" id="dBody">
          <div className="prop-main">
            <div className="d-type">
              {listing.type}
              {listing.unitNumber ? ` · ${listing.unitNumber}` : ''}
              {` · ${listing.bhk} BHK · ${listing.furnishing}`}
              {listing.isBooked ? ' · Booked out' : (listing.unitsTotal > 1 ? ` · ${listing.availableUnits} of ${listing.unitsTotal} ${listing.type === 'Building' ? 'flats' : 'homes'} free` : '')}
            </div>
            <div className="d-title">{listing.title}</div>
            <div className="d-loc">📍 {listing.address}{listing.society && listing.society !== listing.title ? ` · ${listing.society}` : ''}<span className="verify-badge">🛡 {listing.verification}</span></div>
            {listing.deal && (
              <div className="prop-deal-banner">
                <span className="prop-deal-tag">{listing.deal.badge || 'DEAL'}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="prop-deal-ttl">{listing.deal.discountText || listing.deal.title}</div>
                  {listing.deal.title && listing.deal.title !== listing.deal.discountText && (
                    <div className="prop-deal-sub">{listing.deal.title}</div>
                  )}
                </div>
                {listing.deal.validUntil ? <span className="prop-deal-exp">Till {listing.deal.validUntil}</span> : null}
              </div>
            )}
            <div className="d-specs">
              <div className="d-spec"><div className="d-spec-val">{listing.carpetArea || '—'}</div><div className="d-spec-lbl">sqft</div></div>
              <div className="d-spec"><div className="d-spec-val">{listing.floor != null && listing.floor !== '' ? `${listing.floor}${listing.totalFloors ? '/' + listing.totalFloors : ''}` : '—'}</div><div className="d-spec-lbl">Floor</div></div>
              <div className="d-spec"><div className="d-spec-val">{listing.facing || '—'}</div><div className="d-spec-lbl">Facing</div></div>
              <div className="d-spec"><div className="d-spec-val">{listing.ageYears != null ? (Number(listing.ageYears) === 0 ? 'New' : listing.ageYears + 'yr') : '—'}</div><div className="d-spec-lbl">Age</div></div>
            </div>

            {listing.rating ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <span style={{ color: '#F59E0B', fontSize: 15 }}>{stars(listing.rating)}</span>
                <span style={{ font: "700 15px var(--font-display)" }}>{listing.rating}</span>
                <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>({listing.reviewCount || 0})</span>
              </div>
            ) : null}

            {listing.description ? (
              <div className="section-box">
                <div className="sb-title">📝 About this home</div>
                <p style={{ fontSize: 13, color: 'var(--ink2)', lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{listing.description}</p>
              </div>
            ) : null}

            <div className="section-box">
              <div className="sb-title">⚑ Review flags</div>
              {flags.length ? flags.map((f, i) => (
                <div className={'flag-card' + (f.sev === 'warn' ? '' : ' ok')} key={i}>⚑ {f.msg}</div>
              )) : <div className="flag-card ok">✓ No review flags. Always verify with the landlord.</div>}
            </div>

            {(listing.unitLabels || []).length > 0 && (
              <div className="section-box">
                <div className="sb-title">🏢 Flats / Units in this {listing.type} ({listing.availableUnits ?? listing.unitsTotal} of {listing.unitsTotal} available)</div>
                <div className="amen-grid">
                  {listing.unitLabels.slice(0, 40).map((u, i) => (
                    <div className={'amen-tag' + (i >= (listing.availableUnits ?? listing.unitsTotal) ? ' unit-booked' : '')} key={u + i}>{u}</div>
                  ))}
                  {listing.unitLabels.length > 40 && (
                    <div className="amen-tag">+{listing.unitLabels.length - 40} more</div>
                  )}
                </div>
              </div>
            )}

            <div className="section-box">
              <div className="sb-title">✨ Amenities</div>
              <div className="amen-grid">
                {(listing.amenities || []).length ? listing.amenities.map((a) => <div className="amen-tag" key={a}>{a}</div>)
                  : <span style={{ color: 'var(--muted)', fontSize: 12 }}>None listed</span>}
              </div>
            </div>

            {(listing.nearbyPlaces || []).length > 0 && (
              <div className="section-box">
                <div className="sb-title">🗺️ Nearby places</div>
                {listing.nearbyPlaces.map((p) => (
                  <div className="nearby-item" key={p.name}>
                    <div className="nearby-ico">{p.icon || '📍'}</div>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>{p.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>{p.dist} km</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(listing.reviews || []).length > 0 && (
              <div className="section-box">
                <div className="sb-title">★ Reviews ({listing.reviewCount || listing.reviews.length})</div>
                {listing.reviews.map((r, i) => (
                  <div className="review-card" key={i}>
                    <div className="rev-hdr">
                      <div className="rev-ava">👤</div>
                      <div>
                        <div className="rev-name">{r.name}</div>
                        <div className="rev-date">{r.date} · <span style={{ color: '#F59E0B' }}>{stars(r.rating)}</span></div>
                      </div>
                    </div>
                    <div className="rev-text">{r.text}</div>
                  </div>
                ))}
              </div>
            )}

            {simItems.length > 0 && (
              <div className="section-box">
                <div className="sb-title">🏠 Similar homes</div>
                <div className="similar-scroll">
                  {simItems.map((s) => (
                    <div className="sim-card" key={s.id} onClick={() => openOther(s.id)}>
                      <div className="sim-img">{TI[s.type] || '🏠'}<Photo src={s.photoUrls && s.photoUrls[0]} alt={s.title} /></div>
                      <div className="sim-body">
                        <div className="sim-name">{s.title}</div>
                        <div className="sim-price">{inr(s.rent)}/mo</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="prop-aside">
            <div className="d-owner-row">
              <div className="d-owner-ava">👤</div>
              <div className="d-owner-info">
                <div className="d-owner-name">{listing.ownerName || 'Owner'}</div>
                <div className="d-owner-role">Property owner</div>
              </div>
              <div className="d-owner-actions">
                <button type="button" className="d-owner-btn" onClick={waOwner} aria-label="Message owner on WhatsApp">💬</button>
                <button type="button" className="d-owner-btn" onClick={callOwner} aria-label="Call owner">📞</button>
              </div>
            </div>

            <div className="section-box">
              <div className="sb-title">🛡️ DealGuard™ Cost Breakdown</div>
              <div className="cost-bar-wrap">
                {parts.map((p) => (
                  <div className="cost-bar-seg" key={p[0]} style={{ width: ((p[1] / totalParts) * 100).toFixed(1) + '%', background: p[2] }} />
                ))}
              </div>
              <div className="cost-legend">
                {parts.map((p) => (
                  <div className="cl-item" key={p[0]}><div className="cl-dot" style={{ background: p[2] }} />{p[0]}: {inr(p[1])}</div>
                ))}
              </div>
              <div className="cost-row"><span>Rent</span><span>{inr(listing.rent)}/mo</span></div>
              <div className="cost-row"><span>Maintenance + Parking</span><span>{inr((listing.maintenance || 0) + (listing.parking || 0))}/mo</span></div>
              <div className="cost-row"><span>Utilities (estimate)</span><span>~{inr(listing.utilitiesEst || 0)}/mo</span></div>
              <div className="cost-row total"><span>Est. monthly total</span><span>{inr(g.monthly.estimatedTotal)}/mo</span></div>
              <div style={{ marginTop: 12, borderTop: '1px dashed var(--cream2)', paddingTop: 10 }}>
                <div className="cost-row"><span>Deposit</span><span>{inr(listing.deposit)}</span></div>
                <div className="cost-row"><span>Brokerage</span><span>{listing.brokerage === 0 ? <span style={{ color: 'var(--ok)', fontWeight: 700 }}>✓ Zero</span> : inr(listing.brokerage)}</span></div>
                <div className="cost-row total"><span>Total upfront</span><span>{g.upfront.total == null ? 'Deposit unknown' : inr(g.upfront.total)}</span></div>
              </div>
              <Sparkline data={listing.priceTrend} />
            </div>

            <div className="prop-aside-actions">
              <button type="button" className="btn-primary" style={{ flex: 1, marginTop: 0, padding: '13px 0' }} onClick={openEnquiry} disabled={isOwnListing}>{isOwnListing ? 'Your listing' : 'Enquire now'}</button>
              <button type="button" className={'btn-icon' + (sv ? ' active' : '')} onClick={() => toggleSaved(listing.id)} aria-label="Save home">{sv ? '❤️' : '🤍'}</button>
              <button type="button" className={'btn-icon' + (pk ? ' active' : '')} onClick={() => togglePicked(listing.id)} aria-label="Add to compare">⚖️</button>
            </div>

            <p style={{ fontSize: 10.5, color: 'var(--muted2)', padding: '6px 2px 4px', lineHeight: 1.6 }}>All costs are estimates. Verify before committing.</p>
          </div>
        </div>

        <div className="d-sheet-actions" id="dActions">
          <button type="button" className="btn-primary" style={{ flex: 1, marginTop: 0, padding: '13px 0' }} onClick={openEnquiry} disabled={isOwnListing}>{isOwnListing ? 'Your listing' : 'Enquire now'}</button>
          <button type="button" className={'btn-icon' + (sv ? ' active' : '')} onClick={() => toggleSaved(listing.id)} aria-label="Save home">{sv ? '❤️' : '🤍'}</button>
          <button type="button" className={'btn-icon' + (pk ? ' active' : '')} onClick={() => togglePicked(listing.id)} aria-label="Add to compare">⚖️</button>
        </div>
      </div>
      <PhotoViewer photos={photos} index={viewerIdx} title={listing.title} onClose={() => setViewerIdx(null)} />
    </>
  );
}
