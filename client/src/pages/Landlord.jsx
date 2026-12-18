import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { api, apij } from '../lib/api.js';
import { sb } from '../lib/supabase.js';
import { inr, TI, PHONE_RE, digits } from '../lib/format.js';
import { DigiLocker, Photo } from '../components/ui.jsx';

function QuickAction({ icon, label, onClick }) {
  return (
    <button
      type="button" onClick={onClick}
      style={{ background: 'var(--white)', border: 'none', borderRadius: 'var(--r-md)', padding: 16, cursor: 'pointer', boxShadow: 'var(--sh-sm)', textAlign: 'center' }}
    >
      <div style={{ fontSize: 26, marginBottom: 6 }}>{icon}</div>
      <div style={{ font: "600 12.5px 'Inter',sans-serif", color: 'var(--ink2)' }}>{label}</div>
    </button>
  );
}

function statusInfo(status) {
  if (status === 'accepted') return { label: '✅ Accepted', bg: '#d1fae5', color: '#065f46' };
  if (status === 'rejected') return { label: '❌ Rejected', bg: '#fee2e2', color: '#991b1b' };
  return { label: '⏳ Pending', bg: '#fef3c7', color: '#92400e' };
}

export function LandlordHome() {
  const { user, llListings, llEnquiries, refreshLL, logout, showToast, switchMode } = useApp();
  const navigate = useNavigate();

  useEffect(() => { window.scrollTo(0, 0); refreshLL(true); }, [refreshLL]);

  const totalRent = llListings.reduce((s, l) => s + (l.rent || 0), 0);
  const byId = new Map(llListings.map((l) => [l.id, l]));
  const confirmLogout = () => {
    if (window.confirm('Log out of Nivasa?')) logout();
    else showToast('Logout cancelled');
  };

  return (
    <div id="view-ll-home" className="view active">
      <div className="ll-hdr tab-hdr">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', zIndex: 1 }}>
          <div>
            <div className="tab-ey" style={{ color: 'var(--gold)' }}>Landlord portal</div>
            <div className="tab-ttl" style={{ color: 'var(--cream)' }}>Hello,<br /><strong>{user?.name || 'Landlord'}</strong></div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              type="button" onClick={() => switchMode('tenant')} id="modeSwitchTenant"
              title="Switch to tenant mode"
              style={{ background: 'rgba(255,255,255,.2)', border: '1.5px solid rgba(255,255,255,.35)', borderRadius: 12, padding: '9px 12px', color: 'var(--cream)', font: "700 12px 'Inter',sans-serif", cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}
            >🏠 Tenant</button>
            <button
              type="button" onClick={confirmLogout}
              style={{ background: 'rgba(255,255,255,.2)', border: '1.5px solid rgba(255,255,255,.35)', borderRadius: 12, padding: '9px 12px', color: 'var(--cream)', font: "700 12px 'Inter',sans-serif", cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}
            >🚪 Log out</button>
          </div>
        </div>
      </div>

      <div className="ll-stat-grid">
        <div className="ll-stat"><div className="ll-stat-n">{llListings.length}</div><div className="ll-stat-l">Active listings</div></div>
        <div className="ll-stat"><div className="ll-stat-n">{llEnquiries.length}</div><div className="ll-stat-l">Enquiries</div></div>
        <div className="ll-stat"><div className="ll-stat-n">{inr(totalRent)}/mo</div><div className="ll-stat-l">Total rent/mo</div></div>
      </div>

      <div className="sec-hdr"><span className="sec-title">Quick actions</span></div>
      <div className="ll-quick-actions" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: '0 16px' }}>
        <QuickAction icon="➕" label="Add listing" onClick={() => navigate('/landlord/add')} />
        <QuickAction icon="📬" label="View enquiries" onClick={() => navigate('/landlord/enquiries')} />
        <QuickAction icon="🏠" label="My listings" onClick={() => navigate('/landlord/listings')} />
        <QuickAction icon="💳" label="Rent records" onClick={() => navigate('/landlord/rent')} />
        <QuickAction icon="📷" label="Condition reports" onClick={() => navigate('/condition')} />
        <QuickAction icon="🏠" label="Switch to tenant mode" onClick={() => switchMode('tenant')} />
      </div>

      <div className="sec-hdr" style={{ paddingTop: 20 }}>
        <span className="sec-title">Recent enquiries</span>
        <span className="sec-link" onClick={() => navigate('/landlord/enquiries')}>See all</span>
      </div>
      <div style={{ padding: '0 16px' }} id="ll-recent-inq">
        {!llEnquiries.length ? (
          <div style={{ textAlign: 'center', padding: 24, color: 'var(--muted)', fontSize: 13 }}>No enquiries yet. Add a listing to start receiving them.</div>
        ) : llEnquiries.slice(0, 5).map((e) => {
          const l = byId.get(e.listingId);
          const st = statusInfo(e.status);
          return (
            <div className="alert-card" key={e.id} onClick={() => navigate('/landlord/enquiries')} style={{ cursor: 'pointer' }}>
              <div className="alert-ico" style={{ background: 'var(--blue-light)' }}>📬</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{e.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {l ? l.title : 'Listing'} · {new Date(e.sentAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </div>
              </div>
              <span className="alert-badge" style={{ background: st.bg, color: st.color }}>{e.status === 'accepted' ? 'Accepted' : e.status === 'rejected' ? 'Declined' : 'New'}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LandlordListings() {
  const { llListings, llEnquiries, refreshLL, showToast } = useApp();
  const navigate = useNavigate();

  useEffect(() => { window.scrollTo(0, 0); refreshLL(true); }, [refreshLL]);

  const removeListing = async (l) => {
    if (!window.confirm(`Delete "${l.title}"?\nThis cannot be undone.`)) return;
    try {
      await api('/api/listings/' + l.id, { method: 'DELETE' });
      showToast('🗑 Listing deleted');
      refreshLL(true);
    } catch (e) {
      showToast('Delete failed: ' + e.message);
    }
  };

  return (
    <div id="view-ll-listings" className="view active">
      <div className="ll-hdr tab-hdr" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div className="tab-ey" style={{ color: 'var(--gold)' }}>Manage</div>
          <div className="tab-ttl" style={{ color: 'var(--cream)' }}><strong>My listings</strong></div>
        </div>
        <button
          type="button" onClick={() => navigate('/landlord')}
          style={{ background: 'rgba(255,255,255,.18)', border: '1.5px solid rgba(255,255,255,.3)', borderRadius: 10, padding: '8px 14px', color: 'var(--cream)', font: "600 12px 'Inter',sans-serif", cursor: 'pointer' }}
        >← Home</button>
      </div>
      <div style={{ padding: '14px 16px' }}>
        <button type="button" className="btn-primary" onClick={() => navigate('/landlord/add')} style={{ marginBottom: 14 }}>+ Add new listing</button>
        <div id="ll-listings-grid">
          {!llListings.length ? (
            <div style={{ textAlign: 'center', padding: '40px 20px' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>🏠</div>
              <div style={{ fontFamily: "'Fraunces',serif", fontSize: 18, color: 'var(--forest)', marginBottom: 6 }}>No listings yet</div>
              <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.6 }}>Tap <strong>Add</strong> to publish your first property.</p>
            </div>
          ) : llListings.map((l) => {
            const inqCount = llEnquiries.filter((e) => e.listingId === l.id).length;
            return (
              <div className="ll-listing-card" key={l.id}>
                <div className="ll-listing-thumb">{TI[l.type] || '🏠'}<Photo src={l.photoUrls && l.photoUrls[0]} alt={l.title} /></div>
                <div className="ll-listing-info">
                  <div className="ll-listing-title">{l.title}</div>
                  <div className="ll-listing-loc">📍 {l.locality} · {l.bhk} BHK · {l.furnishing}</div>
                  <div className="ll-listing-price">{inr(l.rent)}/mo</div>
                  {inqCount > 0 && <div style={{ fontSize: 11, color: 'var(--sage)', fontWeight: 600, marginTop: 2 }}>📬 {inqCount} enquir{inqCount > 1 ? 'ies' : 'y'} received</div>}
                  <div className="ll-listing-actions">
                    <button type="button" className="ll-btn-sm ll-btn-edit" onClick={() => navigate('/landlord/enquiries')}>📬 Enquiries</button>
                    <button type="button" className="ll-btn-sm ll-btn-del" onClick={() => removeListing(l)}>🗑 Delete</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function LandlordEnquiries() {
  const { llListings, llEnquiries, refreshLL, patchLLEnquiry, showToast } = useApp();
  const navigate = useNavigate();

  useEffect(() => { window.scrollTo(0, 0); refreshLL(true); }, [refreshLL]);

  const changeStatus = async (id, status) => {
    try {
      await api('/api/enquiry/' + id + '/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      patchLLEnquiry(id, status);
      showToast(status === 'accepted' ? '✅ Enquiry accepted' : status === 'rejected' ? '❌ Enquiry declined' : '↩ Status reset to pending');
    } catch (e) {
      showToast('Could not update status: ' + e.message);
    }
  };

  return (
    <div id="view-ll-enquiries" className="view active">
      <div className="ll-hdr tab-hdr" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div className="tab-ey" style={{ color: 'var(--gold)' }}>Inbox</div>
          <div className="tab-ttl" style={{ color: 'var(--cream)' }}><strong>Tenant enquiries</strong></div>
        </div>
        <button
          type="button" onClick={() => navigate('/landlord')}
          style={{ background: 'rgba(255,255,255,.18)', border: '1.5px solid rgba(255,255,255,.3)', borderRadius: 10, padding: '8px 14px', color: 'var(--cream)', font: "600 12px 'Inter',sans-serif", cursor: 'pointer' }}
        >← Home</button>
      </div>
      <div style={{ padding: '14px 16px' }} id="ll-inq-grid">
        {!llEnquiries.length ? (
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <div style={{ fontSize: 36, marginBottom: 10 }}>📬</div>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 17, color: 'var(--forest)' }}>No enquiries yet</div>
            <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6, lineHeight: 1.6 }}>When tenants express interest in your listings, their messages appear here.</p>
          </div>
        ) : llEnquiries.map((e) => {
          const l = llListings.find((x) => x.id === e.listingId);
          const ph = String(e.phone || '').replace(/\D/g, '');
          const prop = l ? l.title : 'my property';
          const status = e.status === 'accepted' || e.status === 'rejected' ? e.status : 'pending';
          const st = statusInfo(status);
          const waMsg = encodeURIComponent('Hi ' + e.name + ', I saw your enquiry on Nivasa regarding ' + prop + '. Let me know when you are free to talk.');
          return (
            <div className="inq-card" key={e.id}>
              <div className="inq-hdr">
                <div>
                  <div className="inq-name">{e.name}</div>
                  <div className="inq-prop">Re: {l ? l.title : 'Unknown listing'}</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}>
                  <div className="inq-time">{new Date(e.sentAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>
                  <span style={{ background: st.bg, color: st.color, borderRadius: 20, padding: '3px 10px', fontSize: 11, fontWeight: 700 }}>{st.label}</span>
                </div>
              </div>
              {e.message ? <div className="inq-msg">{e.message}</div> : null}
              <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>📞 {e.phone}</div>
              <div className="inq-actions">
                <button type="button" className="inq-btn call" onClick={() => { window.location.href = 'tel:' + ph; }}>📞 Call</button>
                <button type="button" className="inq-btn wa" onClick={() => window.open('https://wa.me/91' + ph + '?text=' + waMsg, '_blank')}>💬 WhatsApp</button>
              </div>
              <div className="inq-actions" style={{ marginTop: 6 }}>
                {status === 'pending' ? (
                  <>
                    <button type="button" className="inq-btn" style={{ background: '#d1fae5', color: '#065f46', borderColor: '#6ee7b7' }} onClick={() => changeStatus(e.id, 'accepted')}>✅ Accept</button>
                    <button type="button" className="inq-btn" style={{ background: '#fee2e2', color: '#991b1b', borderColor: '#fca5a5' }} onClick={() => changeStatus(e.id, 'rejected')}>❌ Reject</button>
                  </>
                ) : (
                  <button type="button" className="inq-btn" style={{ background: '#f1f5f9', color: 'var(--ink2)', borderColor: '#e2e8f0' }} onClick={() => changeStatus(e.id, 'pending')}>↩ Undo</button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const emptyForm = (u) => ({
  title: '', locality: '', type: 'Apartment', bhk: '', furnishing: 'Unfurnished',
  carpetArea: '', description: '', rent: '', maintenance: '', parking: '', deposit: '',
  brokerage: '', utilitiesEst: '', ownerName: u?.name || '', ownerPhone: digits(u?.phone || '').slice(-10),
});

async function uploadListingPhoto(file) {
  if (file.size > 10485760) throw new Error(`${file.name} is larger than 10 MB.`);
  const sign = await api('/api/upload/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: file.name, folder: 'listings', bytes: file.size }),
  });
  const { error } = await sb.storage.from(sign.bucket).uploadToSignedUrl(sign.path, sign.token, file, { contentType: sign.mime });
  if (error) throw new Error(error.message || 'Upload failed');
  return sign.url;
}

export function LandlordAdd() {
  const { user, refreshLL, showToast } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState(() => emptyForm(user));
  const [photos, setPhotos] = useState([]);
  const [uploadPct, setUploadPct] = useState(0);
  const [hint, setHint] = useState('Up to 10 listing photos · remove a listing to stop showing them');
  const [err, setErr] = useState('');
  const [digi, setDigi] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handlePhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const toUpload = files.slice(0, 10 - photos.length);
    if (!toUpload.length) { showToast('Maximum 10 photos allowed'); return; }
    setHint('Uploading ' + toUpload.length + ' photo(s)…');
    setUploadPct(4);
    const next = [...photos];
    for (let i = 0; i < toUpload.length; i++) {
      try {
        const url = await uploadListingPhoto(toUpload[i]);
        next.push(url);
        setPhotos([...next]);
      } catch (e2) {
        showToast('Upload failed: ' + e2.message);
      }
      setUploadPct(((i + 1) / toUpload.length) * 100);
    }
    setTimeout(() => setUploadPct(0), 1200);
    setHint(next.length + ' photo(s) uploaded ✓');
  };

  const submit = (e) => {
    e.preventDefault();
    setErr('');
    if (!form.title.trim() || !form.locality.trim() || !(+form.rent > 0) || !(+form.bhk > 0)) {
      setErr('Add a title, locality, BHK and monthly rent before continuing.');
      return;
    }
    if (form.ownerPhone && !PHONE_RE.test(form.ownerPhone)) {
      setErr('Enter a valid 10-digit contact number starting with 6–9.');
      return;
    }
    setDigi(true);
  };

  const publish = async () => {
    if (publishing) return;
    setPublishing(true);
    setErr('');
    try {
      const payload = {
        ...form,
        ownerId: user.id,
        ownerName: form.ownerName.trim() || user.name || 'Owner',
        ownerPhone: '+91' + digits(form.ownerPhone || user.phone).slice(-10),
        photoUrls: photos,
        photoCount: photos.length,
        bhk: +form.bhk || 0,
        rent: +form.rent || 0,
      };
      const l = await apij('/api/listings', payload);
      showToast('🎉 Listing published: ' + l.title);
      setForm(emptyForm(user));
      setPhotos([]);
      setHint('Up to 10 listing photos · remove a listing to stop showing them');
      refreshLL(true);
      navigate('/landlord/listings');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div id="view-ll-add" className="view active">
      <div className="ll-hdr tab-hdr" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div className="tab-ey" style={{ color: 'var(--gold)' }}>New listing</div>
          <div className="tab-ttl" style={{ color: 'var(--cream)' }}>List your<br /><strong>property</strong></div>
        </div>
        <button
          type="button" onClick={() => navigate('/landlord')}
          style={{ background: 'rgba(255,255,255,.18)', border: '1.5px solid rgba(255,255,255,.3)', borderRadius: 10, padding: '8px 14px', color: 'var(--cream)', font: "600 12px 'Inter',sans-serif", cursor: 'pointer' }}
        >← Home</button>
      </div>

      <form style={{ padding: 16 }} id="llListForm" onSubmit={submit}>
        <div className="section-box">
          <div className="sb-title">🏠 Property details</div>
          <div className="f-group"><div className="f-label">Property title *</div><input className="f-input" placeholder="e.g. Sunrise Heights 2BHK" value={form.title} onChange={set('title')} /></div>
          <div className="f-group"><div className="f-label">Locality *</div><input className="f-input" placeholder="e.g. Gachibowli" value={form.locality} onChange={set('locality')} /></div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
            <div className="f-group">
              <div className="f-label">Type</div>
              <select className="f-input" value={form.type} onChange={set('type')}><option>Apartment</option><option>Villa</option><option>PG</option></select>
            </div>
            <div className="f-group"><div className="f-label">BHK *</div><input className="f-input" type="number" inputMode="numeric" min="1" max="10" placeholder="2" value={form.bhk} onChange={set('bhk')} /></div>
            <div className="f-group">
              <div className="f-label">Furnishing</div>
              <select className="f-input" value={form.furnishing} onChange={set('furnishing')}><option>Furnished</option><option>Semi-furnished</option><option>Unfurnished</option></select>
            </div>
            <div className="f-group"><div className="f-label">Carpet area (sqft)</div><input className="f-input" type="number" inputMode="numeric" placeholder="1050" value={form.carpetArea} onChange={set('carpetArea')} /></div>
          </div>
          <div className="f-group"><div className="f-label">Description</div><textarea className="f-input" rows={2} maxLength={2000} placeholder="Describe the home…" value={form.description} onChange={set('description')} /></div>
        </div>

        <div className="section-box">
          <div className="sb-title">💰 Complete cost disclosure</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
            <div className="f-group"><div className="f-label">Rent (₹) *</div><input className="f-input" type="number" inputMode="numeric" placeholder="28000" value={form.rent} onChange={set('rent')} /></div>
            <div className="f-group"><div className="f-label">Maintenance (₹)</div><input className="f-input" type="number" inputMode="numeric" placeholder="2000" value={form.maintenance} onChange={set('maintenance')} /></div>
            <div className="f-group"><div className="f-label">Parking (₹)</div><input className="f-input" type="number" inputMode="numeric" placeholder="0" value={form.parking} onChange={set('parking')} /></div>
            <div className="f-group"><div className="f-label">Deposit (₹)</div><input className="f-input" type="number" inputMode="numeric" placeholder="leave blank = unknown" value={form.deposit} onChange={set('deposit')} /></div>
            <div className="f-group"><div className="f-label">Brokerage (₹)</div><input className="f-input" type="number" inputMode="numeric" placeholder="0 = no brokerage" value={form.brokerage} onChange={set('brokerage')} /></div>
            <div className="f-group"><div className="f-label">Utilities est. (₹)</div><input className="f-input" type="number" inputMode="numeric" placeholder="3000" value={form.utilitiesEst} onChange={set('utilitiesEst')} /></div>
          </div>
        </div>

        <div className="section-box">
          <div className="sb-title">📞 Your contact</div>
          <div className="f-group"><div className="f-label">Owner name</div><input className="f-input" placeholder="Your name" value={form.ownerName} onChange={set('ownerName')} /></div>
          <div className="f-group">
            <div className="f-label">Contact number <span style={{ color: 'var(--muted)', fontWeight: 400, fontSize: 10 }}>(shown to verified tenants)</span></div>
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ background: 'var(--cream3)', border: '1.5px solid var(--cream2)', borderRadius: 'var(--r-sm)', padding: '12px 10px', font: "500 14px 'Inter',sans-serif", color: 'var(--muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>🇮🇳 +91</div>
              <input
                className="f-input" type="tel" inputMode="numeric" placeholder="98765 43210" maxLength={10} style={{ flex: 1 }}
                value={form.ownerPhone}
                onChange={(e) => setForm((f) => ({ ...f, ownerPhone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
              />
            </div>
          </div>
        </div>

        <div className="section-box">
          <div className="sb-title">📷 Property photos</div>
          <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>Public listing photos. Tap to use your camera or pick from gallery.</p>
          <div className="cam-grid" id="llPhotoGrid">
            {photos.map((url, i) => (
              <div className="cam-thumb" key={url + i}>
                <Photo src={url} alt={`Listing photo ${i + 1}`} />
                <button type="button" className="cam-del" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))} aria-label="Remove photo">✕</button>
              </div>
            ))}
            {photos.length < 10 && (
              <button type="button" className="cam-add" onClick={() => fileRef.current?.click()}>
                <div className="cam-add-ico">📷</div><span>Add photo</span>
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handlePhotos} />
          <div className="cam-prog-wrap"><div className="cam-prog-fill" style={{ width: uploadPct + '%' }} /></div>
          <div className="cam-hint">{hint}</div>
        </div>

        <div style={{ color: 'var(--err)', fontSize: 12.5, minHeight: 14, marginBottom: 6 }}>{err}</div>
        <button className="btn-primary" type="submit" disabled={publishing}>{publishing ? 'Publishing…' : 'Continue to DigiLocker verification →'}</button>
        <p style={{ fontSize: 11, color: 'var(--muted)', textAlign: 'center', marginTop: 10, lineHeight: 1.6 }}>Identity verification required before publishing. In a live product this connects to DigiLocker.</p>
      </form>

      <DigiLocker open={digi} onDone={() => { setDigi(false); publish(); }} />
    </div>
  );
}

export function LandlordRent() {
  const { llListings, llEnquiries, refreshLL } = useApp();

  useEffect(() => { window.scrollTo(0, 0); refreshLL(true); }, [refreshLL]);

  const totalRent = llListings.reduce((s, l) => s + (l.rent || 0), 0);
  const month = new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <div id="view-ll-rent" className="view active">
      <div className="ll-hdr tab-hdr">
        <div className="tab-ey" style={{ color: 'var(--gold)' }}>Finance</div>
        <div className="tab-ttl" style={{ color: 'var(--cream)' }}><strong>Rent overview</strong></div>
      </div>
      <div style={{ padding: '14px 16px' }} id="ll-rent-grid">
        {!llListings.length ? (
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <div style={{ fontSize: 36, marginBottom: 10 }}>💳</div>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 17, color: 'var(--forest)' }}>No listings yet</div>
            <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>Add your first property to start tracking rent.</p>
          </div>
        ) : (
          <>
            <div className="section-box">
              <div className="sb-title">📊 {month} — Expected Income</div>
              {llListings.map((l) => {
                const inqCount = llEnquiries.filter((e) => e.listingId === l.id).length;
                return (
                  <div className="rent-row" key={l.id}>
                    <div>
                      <div className="rent-tenant">{l.title}</div>
                      <div className="rent-prop">📍 {l.locality} · {l.bhk} BHK{inqCount ? ` · 📬 ${inqCount} enquir${inqCount > 1 ? 'ies' : 'y'}` : ''}</div>
                    </div>
                    <div className="rent-amount">{inr(l.rent)}/mo</div>
                  </div>
                );
              })}
              <div className="cost-row total" style={{ marginTop: 8 }}><span>Total expected</span><span>{inr(totalRent)}/mo</span></div>
            </div>
            <div className="section-box">
              <div className="sb-title">💡 Rent Manager</div>
              <div style={{ fontSize: 12.5, color: 'var(--ink2)', lineHeight: 1.6 }}>Full rent tracking (mark paid, send receipts, flag disputes) is coming soon. For now you can see your expected monthly income above.</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
