import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { inr, TI } from '../lib/format.js';
import { DigiLocker, Photo } from '../components/ui.jsx';

function MiniCard({ l, onOpen }) {
  return (
    <div className="mini-card" onClick={() => onOpen(l.id)}>
      <div className="mini-thumb">{TI[l.type] || '🏠'}<Photo src={l.photoUrls && l.photoUrls[0]} alt={l.title} /></div>
      <div className="mini-info">
        <div className="mini-name">{l.title}</div>
        <div className="mini-loc">{l.locality}</div>
        <div className="mini-price">{inr(l.rent)}/mo</div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const s = status === 'accepted'
    ? { text: '✅ Accepted', bg: '#d1fae5', color: '#065f46' }
    : status === 'rejected'
      ? { text: '❌ Declined', bg: '#fee2e2', color: '#991b1b' }
      : { text: '⏳ Pending', bg: '#fef3c7', color: '#92400e' };
  return <span style={{ background: s.bg, color: s.color, borderRadius: 20, padding: '2px 9px', fontSize: 10.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{s.text}</span>;
}

export default function Profile() {
  const {
    user, known, saved, recent, enquiries, prefs, setPref,
    addRecent, refreshMyEnquiries, logout, showToast, mode, switchMode, llListings,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [digi, setDigi] = useState(false);

  useEffect(() => { window.scrollTo(0, 0); refreshMyEnquiries(); }, [refreshMyEnquiries]);

  const openProperty = (id) => {
    addRecent(id);
    navigate(`/property/${id}`, { state: { from: location.pathname } });
  };

  const confirmLogout = () => {
    if (window.confirm('Log out of Nivasa?')) logout();
    else showToast('Logout cancelled');
  };

  const savedItems = [...saved].map((id) => known.get(id)).filter(Boolean);
  const recentItems = recent.map((id) => known.get(id)).filter(Boolean);

  return (
    <div id="view-profile" className="view active">
      <div className="prof-hdr">
        <div className="hdr-inner">
          <div className="prof-hdr-top" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <button type="button" className="hdr-home-btn" onClick={() => navigate('/discover')} aria-label="Go to Home" title="Home">
              <svg width="16" height="16" viewBox="0 0 36 36" fill="none"><path d="M8 17.5 18 9l10 8.5V28h-6v-6h-8v6H8z" fill="#F5EFE6" /></svg>
            </button>
            <button type="button" className="hdr-capsule" onClick={confirmLogout}>
              <span>Log out</span>
            </button>
          </div>
          <div className="prof-avatar">👤</div>
          <div className="prof-name" id="profName">{user?.name || '—'}</div>
          <div className="prof-sub" id="profEmail">{user?.email || '—'}</div>
          <div className="prof-stats">
            <div className="pstat"><div className="pstat-n" id="p-saved-cnt">{savedItems.length}</div><div className="pstat-l">Saved</div></div>
            <div className="pstat"><div className="pstat-n" id="p-recent-cnt">{recentItems.length}</div><div className="pstat-l">Viewed</div></div>
            <div className="pstat"><div className="pstat-n" id="p-enq-cnt">{enquiries.length}</div><div className="pstat-l">Enquiries</div></div>
          </div>
        </div>
      </div>

      <div className="section-box prof-box" id="modeCard">
        <div className="sb-title">🔁 Your mode</div>
        <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.55, marginBottom: 10 }}>
          You are in <strong style={{ color: 'var(--forest)' }}>{mode === 'landlord' ? 'Landlord' : 'Tenant'} mode</strong>. Switch anytime. One account can rent a home and list a property.
        </div>
        <button
          type="button" className="btn-primary" id="modeSwitchBtn"
          onClick={() => switchMode(mode === 'landlord' ? 'tenant' : 'landlord')}
        >
          {mode === 'landlord' ? '🏠 Switch to Tenant mode' : `🏢 Switch to Landlord mode${llListings.length ? ` · ${llListings.length} listing${llListings.length > 1 ? 's' : ''}` : ''}`}
        </button>
      </div>

      {user?.isAdmin && (
        <div className="section-box prof-box" style={{ border: '1.5px solid rgba(192,155,64,.45)' }}>
          <div className="sb-title">🛡️ Admin console</div>
          <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.55, marginBottom: 10 }}>
            View all registered users in real time, ban/unban accounts, verify or remove listed properties, and moderate reports.
          </div>
          <button type="button" className="btn-primary" style={{ background: 'var(--forest2)' }} onClick={() => navigate('/admin')}>
            Open Admin Console →
          </button>
        </div>
      )}

      <div className="digi-status">
        <div className="digi-status-ico">🔐</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 13.5 }}>DigiLocker Verification</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Required to enquire or list</div>
        </div>
        <span className="digi-status-badge" onClick={() => setDigi(true)}>Verify →</span>
      </div>

      <div className="pass-card" style={{ cursor: 'pointer', marginBottom: 0 }}>
        <div className="pass-label">🪪 Rental Passport</div>
        <div className="pass-name" id="passportName">{user?.name || '—'}</div>
        <div className="pass-sub">Verified tenant · Hyderabad</div>
        <div className="pass-chips">
          <span className="pass-chip">✓ 2 tenancies</span><span className="pass-chip">✓ 24 payments</span><span className="pass-chip">✓ Clean record</span>
        </div>
      </div>

      <div className="settings-sec-hdr">Tenant tools</div>
      <div className="tool-cards" style={{ marginBottom: 14 }}>
        <div className="tool-card" onClick={() => navigate('/split')}>
          <div className="tool-card-ico">💸</div>
          <div className="tool-card-ttl">Rent Splitter</div>
          <div className="tool-card-sub">Split bills with roommates fairly</div>
        </div>
        <div className="tool-card" onClick={() => navigate('/agreement')}>
          <div className="tool-card-ico">📄</div>
          <div className="tool-card-ttl">Agreement</div>
          <div className="tool-card-sub">Save a clearly marked draft</div>
        </div>
        <div className="tool-card" onClick={() => navigate('/condition')}>
          <div className="tool-card-ico">📷</div>
          <div className="tool-card-ttl">Condition report</div>
          <div className="tool-card-sub">Capture move-in or repair evidence</div>
        </div>
      </div>

      <div className="settings-sec-hdr">Saved homes</div>
      <div style={{ padding: '0 16px' }} id="savedGrid">
        {savedItems.length ? savedItems.map((l) => <MiniCard key={l.id} l={l} onOpen={openProperty} />)
          : <p style={{ fontSize: 13, color: 'var(--muted)', paddingBottom: 8 }}>No saved homes yet. Tap ❤️ on a listing.</p>}
      </div>

      <div className="settings-sec-hdr">Recently viewed</div>
      <div style={{ padding: '0 16px' }} id="recentGrid">
        {recentItems.length ? recentItems.map((l) => <MiniCard key={l.id} l={l} onOpen={openProperty} />)
          : <p style={{ fontSize: 13, color: 'var(--muted)', paddingBottom: 8 }}>None yet.</p>}
      </div>

      <div className="settings-sec-hdr">Enquiries sent</div>
      <div style={{ padding: '0 16px' }} id="enqGrid">
        {enquiries.length ? enquiries.map((eq) => (
          <div
            key={eq.id}
            style={{ display: 'flex', gap: 11, alignItems: 'flex-start', background: 'var(--white)', borderRadius: 'var(--r-md)', padding: 11, boxShadow: 'var(--sh-sm)', marginBottom: 9, cursor: eq.listingId ? 'pointer' : 'default' }}
            onClick={() => { if (eq.listingId && known.get(eq.listingId)) openProperty(eq.listingId); }}
          >
            <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--ok-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, flexShrink: 0 }}>📬</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{eq.propTitle}</div>
                <StatusBadge status={eq.status} />
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>{eq.date}{eq.propLocality ? ` · ${eq.propLocality}` : ''}</div>
              {eq.phone ? <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>📞 {eq.phone}</div> : null}
            </div>
          </div>
        )) : <p style={{ fontSize: 13, color: 'var(--muted)', paddingBottom: 8 }}>No enquiries sent yet.</p>}
      </div>

      <div className="settings-sec-hdr">Preferences</div>
      <div className="settings-item">
        <span>🔔 Price drop alerts</span>
        <label className="toggle"><input type="checkbox" checked={!!prefs.priceAlerts} onChange={(e) => setPref('priceAlerts', e.target.checked)} /><div className="toggle-sl" /></label>
      </div>
      <div className="settings-item">
        <span>🏠 New listing alerts</span>
        <label className="toggle"><input type="checkbox" checked={!!prefs.newAlerts} onChange={(e) => setPref('newAlerts', e.target.checked)} /><div className="toggle-sl" /></label>
      </div>

      <div className="settings-sec-hdr">Account</div>
      <div className="settings-item" onClick={confirmLogout} style={{ cursor: 'pointer' }}>
        <span style={{ color: 'var(--err)', fontWeight: 600 }}>🚪 Log out</span><span style={{ color: 'var(--err)', fontSize: 12 }}>→</span>
      </div>
      <div className="logout-wrap" style={{ padding: 16 }}>
        <button
          type="button" onClick={confirmLogout}
          style={{ width: '100%', background: 'var(--err-bg)', border: '1.5px solid var(--err)', borderRadius: 'var(--r-md)', padding: 14, font: "700 14px 'Inter',sans-serif", color: 'var(--err)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >🚪 Log out of Nivasa</button>
      </div>

      <DigiLocker open={digi} onDone={() => { setDigi(false); showToast('✓ Identity verified (demo)'); }} />
    </div>
  );
}
