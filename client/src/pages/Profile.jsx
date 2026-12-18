import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { api } from '../lib/api.js';
import { sb } from '../lib/supabase.js';
import { inr, PHONE_RE, TI } from '../lib/format.js';
import { Avatar, DigiLocker, Photo } from '../components/ui.jsx';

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
    addRecent, refreshMyEnquiries, logout, showToast, mode, switchMode, llListings, updateUserProfile,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [digi, setDigi] = useState(false);
  const [uploadingPfp, setUploadingPfp] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const pfpInputRef = useRef(null);

  useEffect(() => { window.scrollTo(0, 0); refreshMyEnquiries(); }, [refreshMyEnquiries]);
  useEffect(() => {
    setEditName(user?.name || '');
    setEditPhone(user?.phone || '');
  }, [user]);

  const openProperty = (id) => {
    addRecent(id);
    navigate(`/property/${id}`, { state: { from: location.pathname } });
  };

  const confirmLogout = () => {
    if (window.confirm('Log out of Nivasa?')) logout();
    else showToast('Logout cancelled');
  };

  const onPickAvatar = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(file.type)) {
      showToast('Please select a JPG, PNG, WebP or GIF image');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('Photo must be under 10 MB');
      return;
    }
    setUploadingPfp(true);
    try {
      const sign = await api('/api/upload/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name || 'avatar.jpg', folder: 'avatars', bytes: file.size }),
      });
      const { error } = await sb.storage.from(sign.bucket).uploadToSignedUrl(sign.path, sign.token, file, { contentType: sign.mime });
      if (error) throw new Error(error.message || 'Upload failed');
      await updateUserProfile({ avatarUrl: sign.url });
      showToast('✓ Profile picture updated');
    } catch (err) {
      showToast(err.message || 'Could not upload profile picture');
    } finally {
      setUploadingPfp(false);
    }
  };

  const onRemoveAvatar = async () => {
    if (!user?.avatarUrl || uploadingPfp) return;
    setUploadingPfp(true);
    try {
      await updateUserProfile({ avatarUrl: null });
      showToast('Profile picture removed');
    } catch (err) {
      showToast(err.message || 'Could not remove photo');
    } finally {
      setUploadingPfp(false);
    }
  };

  const onSaveDetails = async (ev) => {
    ev.preventDefault();
    const cleanName = editName.trim();
    const cleanPhone = editPhone.trim();
    if (!cleanName) { showToast('Enter your name'); return; }
    if (cleanPhone && !PHONE_RE.test(cleanPhone)) { showToast('Enter a valid 10-digit Indian phone number'); return; }
    setSavingEdit(true);
    try {
      await updateUserProfile({ name: cleanName, phone: cleanPhone });
      setEditing(false);
      showToast('✓ Profile details saved');
    } catch (err) {
      showToast(err.message || 'Could not save details');
    } finally {
      setSavingEdit(false);
    }
  };

  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

  const savedItems = [...saved].map((id) => known.get(id)).filter(Boolean);
  const recentItems = recent.map((id) => known.get(id)).filter(Boolean);

  return (
    <div id="view-profile" className="view active">
      <div className="prof-hdr">
        <div className="hdr-inner">
          <div className="prof-hdr-top" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="hdr-page-badge" aria-hidden="true">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </span>
              <div className="tab-ey" style={{ marginBottom: 0 }}>Account · Profile</div>
            </div>
            <button type="button" className="hdr-capsule" onClick={confirmLogout}>
              <span>Log out</span>
            </button>
          </div>

          <div className="prof-hdr-grid">
            <div className="prof-hdr-main">
              <div className="prof-name" id="profName">{user?.name || '—'}</div>
              <div className="prof-sub" id="profEmail">{user?.email || '—'}</div>
              <div className="prof-chips-row">
                <span className="prof-role-pill">{mode === 'landlord' ? 'Landlord Mode' : 'Tenant Mode'}</span>
                {user?.isAdmin && <span className="prof-role-pill gold">Admin</span>}
                {user?.phone && <span className="prof-role-pill">{user.phone}</span>}
              </div>
              <div className="prof-stats">
                <div className="pstat"><div className="pstat-n" id="p-saved-cnt">{savedItems.length}</div><div className="pstat-l">Saved</div></div>
                <div className="pstat"><div className="pstat-n" id="p-recent-cnt">{recentItems.length}</div><div className="pstat-l">Viewed</div></div>
                <div className="pstat"><div className="pstat-n" id="p-enq-cnt">{enquiries.length}</div><div className="pstat-l">Enquiries</div></div>
              </div>
            </div>

            <div className="prof-pfp-col">
              <input
                ref={pfpInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={onPickAvatar}
              />
              <button
                type="button"
                className="prof-pfp-btn"
                onClick={() => !uploadingPfp && pfpInputRef.current?.click()}
                disabled={uploadingPfp}
                title={user?.avatarUrl ? 'Change profile picture' : 'Add profile picture'}
                aria-label="Upload profile picture"
              >
                <Avatar user={user} className="avatar-circle prof-pfp-img" />
                <span className="prof-pfp-cam">{uploadingPfp ? '…' : '📷'}</span>
              </button>
              <div className="prof-pfp-actions">
                <button
                  type="button"
                  className="prof-pfp-link"
                  onClick={() => !uploadingPfp && pfpInputRef.current?.click()}
                  disabled={uploadingPfp}
                >
                  {uploadingPfp ? 'Uploading…' : user?.avatarUrl ? 'Change PFP' : 'Add PFP'}
                </button>
                {user?.avatarUrl && (
                  <button
                    type="button"
                    className="prof-pfp-link subtle"
                    onClick={onRemoveAvatar}
                    disabled={uploadingPfp}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="section-box prof-box" id="profDetailsCard">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
          <div className="sb-title" style={{ marginBottom: 0 }}>👤 Account details</div>
          <button
            type="button"
            className="prof-edit-btn"
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? 'Cancel' : 'Edit details'}
          </button>
        </div>

        {!editing ? (
          <div className="prof-details-grid">
            <div className="prof-detail-row">
              <span className="prof-detail-k">Full name</span>
              <span className="prof-detail-v">{user?.name || '—'}</span>
            </div>
            <div className="prof-detail-row">
              <span className="prof-detail-k">Email</span>
              <span className="prof-detail-v">{user?.email || '—'}</span>
            </div>
            <div className="prof-detail-row">
              <span className="prof-detail-k">Phone</span>
              <span className="prof-detail-v">{user?.phone || 'Not added'}</span>
            </div>
            <div className="prof-detail-row">
              <span className="prof-detail-k">Account type</span>
              <span className="prof-detail-v" style={{ textTransform: 'capitalize' }}>
                {user?.role || mode}{user?.isAdmin ? ' · Admin' : ''}
              </span>
            </div>
            <div className="prof-detail-row">
              <span className="prof-detail-k">Active mode</span>
              <span className="prof-detail-v" style={{ textTransform: 'capitalize' }}>{mode}</span>
            </div>
            <div className="prof-detail-row">
              <span className="prof-detail-k">Member since</span>
              <span className="prof-detail-v">{memberSince}</span>
            </div>
          </div>
        ) : (
          <form onSubmit={onSaveDetails}>
            <div className="f-group">
              <label className="f-label">Full name</label>
              <input className="f-input" value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Your name" required />
            </div>
            <div className="f-group" style={{ marginBottom: 12 }}>
              <label className="f-label">Phone number</label>
              <input className="f-input" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="10-digit mobile number" inputMode="tel" />
            </div>
            <button type="submit" className="btn-primary" disabled={savingEdit}>
              {savingEdit ? 'Saving…' : 'Save details'}
            </button>
          </form>
        )}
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
