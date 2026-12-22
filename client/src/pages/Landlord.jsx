import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import L from 'leaflet';
import { useApp } from '../state/AppContext.jsx';
import { api, apij } from '../lib/api.js';
import { sb } from '../lib/supabase.js';
import { inr, TI, PHONE_RE, digits, monthKey, monthName, monthShort, shiftMonth } from '../lib/format.js';
import { DigiLocker, Modal, Photo, Avatar } from '../components/ui.jsx';

const COMMON_AMENITIES = [
  'WiFi', 'Parking', 'AC', 'Lift', 'Gym', 'Pool',
  'Power Backup', '24x7 Security', 'Water Supply', 'Washing Machine',
  'Modular Kitchen', 'Balcony', 'Meals', 'Pet Friendly', 'CCTV', 'Gated Society',
];
const FACING_OPTS = ['', 'East', 'North', 'North-East', 'West', 'South', 'North-West', 'South-East', 'South-West'];

const DEAL_PRESETS = [
  { label: '1 Month Free', title: 'Move-in Utsav · First Month Rent Free on 11-mo Stay', discountText: '1 Month Free', badge: 'SHANDAAR DEAL' },
  { label: '₹5,000 Off', title: 'Flat ₹5,000 Off First Month Rent · Direct Owner', discountText: 'Flat ₹5,000 Off', badge: 'LIMITED OFFER' },
  { label: '50% Off Deposit', title: 'Half Security Deposit · Easy Shift Offer', discountText: '50% Off Deposit', badge: 'EASY MOVE-IN' },
  { label: 'Zero Brokerage + WiFi', title: 'Zero Brokerage + High-Speed WiFi Included', discountText: 'Zero Brokerage', badge: 'SET HAI DEAL' },
  { label: '15% Festive Off', title: 'Festive Ghar Wapsi Special · Instant Rent Savings', discountText: 'Flat 15% Off', badge: 'FESTIVE' },
];

function DealEditor({ deal, enabled, onToggle, onChange, askPrompt = false }) {
  const val = deal || { title: '', discountText: '', badge: '', validUntil: '' };
  const setField = (k) => (e) => onChange({ ...val, [k]: e.target.value });
  return (
    <div className="deal-editor-box">
      {askPrompt && (
        <div className="deal-ask-row">
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--forest)' }}>Add a special deal or offer on this home?</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
              Homes with offers appear in the Desi Deals showcase on Discover and attract up to 2× faster enquiries.
            </div>
          </div>
          <div className="deal-ask-btns">
            <button type="button" className={'amen-chip' + (enabled ? ' active' : '')} onClick={() => onToggle(true)}>🎁 Yes, add deal</button>
            <button type="button" className={'amen-chip' + (!enabled ? ' active' : '')} onClick={() => onToggle(false)}>Skip</button>
          </div>
        </div>
      )}
      {enabled && (
        <div style={{ marginTop: askPrompt ? 12 : 0 }}>
          <div className="f-label" style={{ marginBottom: 6 }}>Quick Desi Deal Presets</div>
          <div className="amen-picker" style={{ marginBottom: 12 }}>
            {DEAL_PRESETS.map((p) => {
              const active = val.discountText === p.discountText;
              return (
                <button
                  type="button"
                  key={p.label}
                  className={'amen-chip' + (active ? ' active' : '')}
                  onClick={() => onChange({ ...val, title: p.title, discountText: p.discountText, badge: p.badge })}
                >
                  🏷 {p.label}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
            <div className="f-group">
              <div className="f-label">Discount highlight *</div>
              <input className="f-input" placeholder="e.g. Flat ₹5,000 Off" maxLength={48} value={val.discountText} onChange={setField('discountText')} />
            </div>
            <div className="f-group">
              <div className="f-label">Badge tag</div>
              <input className="f-input" placeholder="e.g. SHANDAAR DEAL" maxLength={32} value={val.badge} onChange={setField('badge')} />
            </div>
          </div>
          <div className="f-group">
            <div className="f-label">Offer headline / line for tenants</div>
            <input className="f-input" placeholder="e.g. Book this week & save ₹5,000 on 1st month rent!" maxLength={80} value={val.title} onChange={setField('title')} />
          </div>
          <div className="f-group" style={{ marginBottom: 0 }}>
            <div className="f-label">Valid until (optional)</div>
            <input className="f-input" type="date" value={val.validUntil || ''} onChange={setField('validUntil')} />
          </div>
        </div>
      )}
    </div>
  );
}

function AmenityPicker({ selected = [], onChange }) {
  const [custom, setCustom] = useState('');
  const toggle = (item) => {
    const exists = selected.includes(item);
    onChange(exists ? selected.filter((x) => x !== item) : [...selected, item]);
  };
  const addCustom = () => {
    const clean = custom.trim();
    if (!clean) return;
    if (!selected.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      onChange([...selected, clean]);
    }
    setCustom('');
  };
  const extra = selected.filter((x) => !COMMON_AMENITIES.includes(x));
  return (
    <div>
      <div className="amen-picker">
        {[...COMMON_AMENITIES, ...extra].map((item) => {
          const active = selected.includes(item);
          return (
            <button
              type="button"
              key={item}
              className={'amen-chip' + (active ? ' active' : '')}
              onClick={() => toggle(item)}
            >
              {active ? '✓ ' : '+ '}
              {item}
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <input
          className="f-input"
          style={{ flex: 1 }}
          placeholder="Add custom amenity (e.g. EV Charging)"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }}
        />
        <button type="button" className="btn-ghost" style={{ width: 'auto', padding: '0 14px' }} onClick={addCustom}>Add</button>
      </div>
    </div>
  );
}

function QuickAction({ icon, label, onClick }) {
  return (
    <button
      type="button" onClick={onClick}
      style={{ background: 'var(--white)', border: 'none', borderRadius: 'var(--r-md)', padding: 16, cursor: 'pointer', boxShadow: 'var(--sh-sm)', textAlign: 'center' }}
    >
      <div style={{ fontSize: 26, marginBottom: 6 }}>{icon}</div>
      <div style={{ font: "600 12.5px var(--font-sans)", color: 'var(--ink2)' }}>{label}</div>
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
        <div className="hdr-inner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', zIndex: 1, gap: 10 }}>
          <div>
            <div className="tab-ey" style={{ color: 'var(--gold)' }}>Landlord portal</div>
            <div className="tab-ttl" style={{ color: 'var(--cream)' }}>Hello,<br /><strong>{user?.name || 'Landlord'}</strong></div>
          </div>
          <div className="hdr-actions-mob" style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
            <button type="button" className="hdr-capsule" onClick={confirmLogout}>
              <span>Log out</span>
            </button>
            <button
              type="button"
              className="hdr-avatar-btn"
              onClick={() => navigate('/profile')}
              aria-label="Open profile"
              title={user ? `${user.name || 'Profile'} — View profile` : 'Profile'}
            >
              <Avatar user={user} className="avatar-circle hdr-avatar-img" />
            </button>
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
  const { llListings, llEnquiries, refreshLL, refreshListings, showToast } = useApp();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [dealModal, setDealModal] = useState(null);
  const [savingDeal, setSavingDeal] = useState(false);

  useEffect(() => { window.scrollTo(0, 0); refreshLL(true); }, [refreshLL]);

  const openDealModal = (l) => {
    setDealModal({
      id: l.id,
      listingTitle: l.title,
      deal: l.deal ? { ...l.deal } : { title: '', discountText: '', badge: 'HOT DEAL', validUntil: '' },
      hasExisting: !!l.deal,
    });
  };

  const savePropertyDeal = async (e) => {
    e.preventDefault();
    if (!dealModal || savingDeal) return;
    const d = dealModal.deal;
    if (!String(d.discountText || '').trim() && !String(d.title || '').trim()) {
      showToast('Enter a discount highlight or choose a preset');
      return;
    }
    setSavingDeal(true);
    try {
      await apij(`/api/listings/${dealModal.id}/deal`, { deal: d }, 'PATCH');
      showToast('🎁 Deal published on this property!');
      setDealModal(null);
      await Promise.all([refreshLL(true), refreshListings(true)]);
    } catch (err) {
      showToast('Could not save deal: ' + err.message);
    } finally {
      setSavingDeal(false);
    }
  };

  const clearPropertyDeal = async () => {
    if (!dealModal || savingDeal) return;
    setSavingDeal(true);
    try {
      await apij(`/api/listings/${dealModal.id}/deal`, { clear: true }, 'PATCH');
      showToast('Deal removed from property');
      setDealModal(null);
      await Promise.all([refreshLL(true), refreshListings(true)]);
    } catch (err) {
      showToast('Could not remove deal: ' + err.message);
    } finally {
      setSavingDeal(false);
    }
  };

  const removeListing = async (l) => {
    if (!window.confirm(`Delete "${l.title}"?\nThis cannot be undone.`)) return;
    try {
      await api('/api/listings/' + l.id, { method: 'DELETE' });
      showToast('🗑 Listing deleted');
      refreshLL(true);
      refreshListings(true);
    } catch (e) {
      showToast('Delete failed: ' + e.message);
    }
  };

  const updateBooking = async (l, action) => {
    setBusyId(l.id);
    try {
      const updated = await apij(`/api/listings/${l.id}/booking`, { action }, 'PATCH');
      showToast(
        updated.isBooked
          ? '🔒 Marked booked — hidden from tenant search'
          : `✅ ${updated.availableUnits} of ${updated.unitsTotal} home${updated.unitsTotal > 1 ? 's' : ''} available`,
      );
      await Promise.all([refreshLL(true), refreshListings(true)]);
    } catch (e) {
      showToast('Booking update failed: ' + e.message);
    } finally {
      setBusyId(null);
    }
  };

  const openEdit = (l) => {
    setEditing({
      id: l.id,
      title: l.title || '',
      unitNumber: l.unitNumber || '',
      rent: l.rent ?? '',
      unitsTotal: l.unitsTotal || 1,
      floor: l.floor ?? '',
      totalFloors: l.totalFloors ?? '',
      ageYears: l.ageYears ?? '',
      facing: l.facing || '',
      amenities: Array.isArray(l.amenities) ? l.amenities : [],
      description: l.description || '',
    });
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    if (!editing || savingEdit) return;
    setSavingEdit(true);
    try {
      await apij(`/api/listings/${editing.id}`, {
        title: editing.title,
        unitNumber: editing.unitNumber,
        rent: +editing.rent || 0,
        unitsTotal: Math.max(1, Math.trunc(+editing.unitsTotal) || 1),
        floor: editing.floor === '' ? null : +editing.floor,
        totalFloors: editing.totalFloors === '' ? null : +editing.totalFloors,
        ageYears: editing.ageYears === '' ? null : +editing.ageYears,
        facing: editing.facing,
        amenities: editing.amenities,
        description: editing.description,
      }, 'PATCH');
      showToast('✅ Listing updated');
      setEditing(null);
      await Promise.all([refreshLL(true), refreshListings(true)]);
    } catch (e2) {
      showToast('Save failed: ' + e2.message);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div id="view-ll-listings" className="view active">
      <div className="ll-hdr tab-hdr">
        <div className="hdr-inner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div className="tab-ey" style={{ color: 'var(--gold)' }}>Manage</div>
            <div className="tab-ttl" style={{ color: 'var(--cream)' }}><strong>My listings</strong></div>
          </div>
          <button
            type="button" className="hdr-capsule" onClick={() => navigate('/landlord')}
          >← Home</button>
        </div>
      </div>
      <div style={{ padding: '14px 16px' }}>
        <button type="button" className="btn-primary" onClick={() => navigate('/landlord/add')} style={{ marginBottom: 14 }}>+ Add new listing</button>
        <div id="ll-listings-grid">
          {!llListings.length ? (
            <div style={{ textAlign: 'center', padding: '40px 20px' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>🏠</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--forest)', marginBottom: 6 }}>No listings yet</div>
              <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.6 }}>Tap <strong>Add</strong> to publish your first property.</p>
            </div>
          ) : llListings.map((l) => {
            const inqCount = llEnquiries.filter((e) => e.listingId === l.id).length;
            const total = l.unitsTotal || 1;
            const free = l.availableUnits ?? Math.max(0, total - (l.unitsBooked || 0));
            return (
              <div className="ll-listing-card" key={l.id}>
                <div className="ll-listing-thumb">{TI[l.type] || '🏠'}<Photo src={l.photoUrls && l.photoUrls[0]} alt={l.title} /></div>
                <div className="ll-listing-info">
                  <div className="ll-listing-title">
                    {l.title}
                    {l.unitNumber ? <span style={{ fontSize: 11.5, color: 'var(--sage)', fontWeight: 700, marginLeft: 6 }}>· {l.unitNumber}</span> : null}
                  </div>
                  <div className="ll-listing-loc">📍 {l.locality} · {l.type} · {l.bhk} BHK · {l.furnishing}</div>
                  <div className="ll-listing-price">{inr(l.rent)}/mo</div>
                  <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
                        background: l.isBooked ? 'var(--err-bg)' : 'var(--ok-bg)',
                        color: l.isBooked ? 'var(--err)' : 'var(--ok)',
                      }}
                    >
                      {l.isBooked
                        ? '🔒 Booked out · Hidden from search'
                        : (total > 1 ? `✅ ${free} of ${total} homes free` : '✅ Available')}
                    </span>
                    {inqCount > 0 && <span style={{ fontSize: 11, color: 'var(--sage)', fontWeight: 600 }}>📬 {inqCount} enquir{inqCount > 1 ? 'ies' : 'y'}</span>}
                  </div>
                  {l.deal ? (
                    <div className="ll-deal-strip">
                      <span className="ll-deal-badge">{l.deal.badge || 'DEAL'}</span>
                      <span className="ll-deal-txt">{l.deal.discountText || l.deal.title}</span>
                    </div>
                  ) : null}
                  <div className="ll-listing-actions" style={{ flexWrap: 'wrap' }}>
                    {!l.isBooked && (
                      <button
                        type="button"
                        className="ll-btn-sm"
                        style={{ background: '#fef3c7', color: '#92400e' }}
                        disabled={busyId === l.id}
                        onClick={() => updateBooking(l, 'book')}
                      >
                        🔒 {total > 1 ? 'Book 1 home' : 'Mark booked'}
                      </button>
                    )}
                    {(l.unitsBooked || 0) > 0 && (
                      <button
                        type="button"
                        className="ll-btn-sm"
                        style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}
                        disabled={busyId === l.id}
                        onClick={() => updateBooking(l, 'release')}
                      >
                        🔓 {total > 1 ? 'Free 1 home' : 'Mark available'}
                      </button>
                    )}
                    <button
                      type="button"
                      className={'ll-btn-sm ll-btn-deal' + (l.deal ? ' on' : '')}
                      onClick={() => openDealModal(l)}
                    >
                      🎁 {l.deal ? 'Edit Deal' : 'Add Deal'}
                    </button>
                    <button type="button" className="ll-btn-sm ll-btn-edit" onClick={() => openEdit(l)}>✏️ Edit</button>
                    {l.type !== 'Building' && (
                      <button
                        type="button"
                        className="ll-btn-sm ll-btn-similar"
                        onClick={() => navigate('/landlord/add', { state: { cloneFrom: l } })}
                      >
                        📑 Add Similar
                      </button>
                    )}
                    <button type="button" className="ll-btn-sm ll-btn-edit" onClick={() => navigate('/landlord/enquiries')}>📬 Enquiries</button>
                    <button type="button" className="ll-btn-sm ll-btn-del" onClick={() => removeListing(l)}>🗑 Delete</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {editing && (
        <Modal onClose={() => setEditing(null)}>
          <form onSubmit={saveEdit}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 600, color: 'var(--forest)' }}>Edit listing</div>
              <button type="button" className="gallery-close" style={{ position: 'static' }} onClick={() => setEditing(null)}>✕</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
              <div className="f-group"><div className="f-label">Title</div><input className="f-input" value={editing.title} onChange={(e) => setEditing((x) => ({ ...x, title: e.target.value }))} /></div>
              <div className="f-group"><div className="f-label">Flat / House No.</div><input className="f-input" placeholder="e.g. Flat 302" value={editing.unitNumber} onChange={(e) => setEditing((x) => ({ ...x, unitNumber: e.target.value }))} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
              <div className="f-group"><div className="f-label">Rent (₹)</div><input className="f-input" type="number" value={editing.rent} onChange={(e) => setEditing((x) => ({ ...x, rent: e.target.value }))} /></div>
              <div className="f-group"><div className="f-label">Total homes</div><input className="f-input" type="number" min="1" max="500" value={editing.unitsTotal} onChange={(e) => setEditing((x) => ({ ...x, unitsTotal: e.target.value }))} /></div>
              <div className="f-group"><div className="f-label">Floor</div><input className="f-input" type="number" min="0" value={editing.floor} onChange={(e) => setEditing((x) => ({ ...x, floor: e.target.value }))} /></div>
              <div className="f-group"><div className="f-label">Total floors</div><input className="f-input" type="number" min="1" value={editing.totalFloors} onChange={(e) => setEditing((x) => ({ ...x, totalFloors: e.target.value }))} /></div>
              <div className="f-group"><div className="f-label">Age (years)</div><input className="f-input" type="number" min="0" value={editing.ageYears} onChange={(e) => setEditing((x) => ({ ...x, ageYears: e.target.value }))} /></div>
              <div className="f-group">
                <div className="f-label">Facing</div>
                <select className="f-input" value={editing.facing} onChange={(e) => setEditing((x) => ({ ...x, facing: e.target.value }))}>
                  {FACING_OPTS.map((f) => <option key={f} value={f}>{f || 'Not specified'}</option>)}
                </select>
              </div>
            </div>
            <div className="f-group">
              <div className="f-label">Amenities</div>
              <AmenityPicker selected={editing.amenities} onChange={(amenities) => setEditing((x) => ({ ...x, amenities }))} />
            </div>
            <div className="f-group"><div className="f-label">Description</div><textarea className="f-input" rows={2} value={editing.description} onChange={(e) => setEditing((x) => ({ ...x, description: e.target.value }))} /></div>
            <button type="submit" className="btn-primary" disabled={savingEdit}>{savingEdit ? 'Saving…' : 'Save changes'}</button>
          </form>
        </Modal>
      )}

      {dealModal && (
        <Modal onClose={() => setDealModal(null)}>
          <form onSubmit={savePropertyDeal}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--ix-orange)' }}>Property Offer Dashboard</div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, color: 'var(--forest)' }}>{dealModal.listingTitle}</div>
              </div>
              <button type="button" className="gallery-close" style={{ position: 'static' }} onClick={() => setDealModal(null)}>✕</button>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 12, lineHeight: 1.5 }}>
              Give tenants a limited-time offer on this property. It shows live on your listing card and in the Desi Deals strip!
            </p>
            <DealEditor
              enabled
              deal={dealModal.deal}
              onChange={(deal) => setDealModal((x) => ({ ...x, deal }))}
            />
            <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
              <button type="submit" className="btn-primary" style={{ flex: 1 }} disabled={savingDeal}>
                {savingDeal ? 'Saving…' : '🎁 Save Property Deal'}
              </button>
              {dealModal.hasExisting && (
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ width: 'auto', padding: '0 14px', color: 'var(--err)', borderColor: 'var(--err)' }}
                  disabled={savingDeal}
                  onClick={clearPropertyDeal}
                >
                  Remove
                </button>
              )}
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function LandlordEnquiries() {
  const { llListings, llEnquiries, refreshLL, refreshListings, patchLLEnquiry, showToast } = useApp();
  const navigate = useNavigate();

  useEffect(() => { window.scrollTo(0, 0); refreshLL(true); }, [refreshLL]);

  const changeStatus = async (id, status, bookUnit = false) => {
    try {
      const res = await api('/api/enquiry/' + id + '/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, bookUnit }),
      });
      patchLLEnquiry(id, status);
      if (bookUnit) {
        refreshLL(true);
        refreshListings(true);
        showToast(res?.listing?.isBooked
          ? '✅ Accepted & marked booked (hidden from search)'
          : '✅ Accepted & 1 home marked booked');
      } else {
        showToast(status === 'accepted' ? '✅ Enquiry accepted' : status === 'rejected' ? '❌ Enquiry declined' : '↩ Status reset to pending');
      }
    } catch (e) {
      showToast('Could not update status: ' + e.message);
    }
  };

  return (
    <div id="view-ll-enquiries" className="view active">
      <div className="ll-hdr tab-hdr">
        <div className="hdr-inner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div className="tab-ey" style={{ color: 'var(--gold)' }}>Inbox</div>
            <div className="tab-ttl" style={{ color: 'var(--cream)' }}><strong>Tenant enquiries</strong></div>
          </div>
          <button
            type="button" className="hdr-capsule" onClick={() => navigate('/landlord')}
          >← Home</button>
        </div>
      </div>
      <div style={{ padding: '14px 16px' }} id="ll-inq-grid">
        {!llEnquiries.length ? (
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <div style={{ fontSize: 36, marginBottom: 10 }}>📬</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, color: 'var(--forest)' }}>No enquiries yet</div>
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
                    <button type="button" className="inq-btn" style={{ background: '#d1fae5', color: '#065f46', borderColor: '#6ee7b7' }} onClick={() => changeStatus(e.id, 'accepted', true)}>✅ Accept &amp; Book</button>
                    <button type="button" className="inq-btn" style={{ background: '#ecfdf5', color: '#047857', borderColor: '#a7f3d0' }} onClick={() => changeStatus(e.id, 'accepted', false)}>Accept</button>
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

const emptyForm = (u, nextType = 'Apartment') => ({
  unitsTotal: nextType === 'Building' ? 20 : 1,
  unitNumber: '',
  unitLabelsText: '',
  title: '', locality: '', address: '', pincode: '', city: 'Hyderabad', state: 'Telangana', lat: null, lng: null, locationLabel: '',
  society: '', type: nextType, bhk: '', furnishing: 'Unfurnished',
  carpetArea: '', floor: '', totalFloors: '', ageYears: '', facing: '', availableFrom: '',
  description: '', amenities: [],
  rent: '', maintenance: '', parking: '', deposit: '',
  brokerage: '', utilitiesEst: '', ownerName: u?.name || '', ownerPhone: digits(u?.phone || '').slice(-10),
  dealEnabled: false,
  deal: { title: '', discountText: '', badge: 'SET HAI DEAL', validUntil: '' },
});

function cloneSimilarForm(src, u) {
  return {
    unitsTotal: 1,
    unitNumber: '',
    unitLabelsText: '',
    title: src.title || src.society || '',
    locality: src.locality || '',
    address: src.address || '',
    pincode: src.pincode || '',
    city: src.city || 'Hyderabad',
    state: src.state || 'Telangana',
    lat: src.lat ?? null,
    lng: src.lng ?? null,
    locationLabel: src.locationLabel || '',
    society: src.society || '',
    type: src.type === 'Building' ? 'Apartment' : (src.type || 'Apartment'),
    bhk: src.bhk ?? '',
    furnishing: src.furnishing || 'Unfurnished',
    carpetArea: src.carpetArea ?? '',
    floor: '',
    totalFloors: src.totalFloors ?? '',
    ageYears: src.ageYears ?? '',
    facing: src.facing || '',
    availableFrom: src.availableFrom || '',
    description: src.description || '',
    amenities: Array.isArray(src.amenities) ? [...src.amenities] : [],
    rent: src.rent ?? '',
    maintenance: src.maintenance ?? '',
    parking: src.parking ?? '',
    deposit: src.deposit ?? '',
    brokerage: src.brokerage ?? '',
    utilitiesEst: src.utilitiesEst ?? '',
    ownerName: src.ownerName || u?.name || '',
    ownerPhone: digits(src.ownerPhone || u?.phone || '').slice(-10),
    dealEnabled: !!src.deal,
    deal: src.deal ? { ...src.deal } : { title: '', discountText: '', badge: 'SET HAI DEAL', validUntil: '' },
  };
}

function buildFlatSequence(count, startNo = 101, perFloor = 4) {
  const n = Math.max(1, Math.min(500, Math.trunc(+count) || 1));
  const s = Math.max(1, Math.trunc(+startNo) || 101);
  const pf = Math.max(1, Math.min(50, Math.trunc(+perFloor) || 4));
  const list = [];
  const baseFloor = Math.floor(s / 100);
  const baseIdx = (s % 100) || 1;
  if (s >= 100) {
    for (let i = 0; i < n; i++) {
      const zeroIdx = (baseIdx - 1) + i;
      const fl = baseFloor + Math.floor(zeroIdx / pf);
      const rm = (zeroIdx % pf) + 1;
      list.push(`Flat ${fl * 100 + rm}`);
    }
  } else {
    for (let i = 0; i < n; i++) list.push(`Flat ${s + i}`);
  }
  return list;
}

const PROPERTY_KINDS = [
  { type: 'Apartment', icon: '🏢', title: 'Apartment', sub: 'Single or few flats' },
  { type: 'Villa', icon: '🏡', title: 'Villa / House', sub: 'Independent home' },
  { type: 'PG', icon: '🛏️', title: 'PG / Hostel', sub: 'Rooms or beds' },
  { type: 'Building', icon: '🏙️', title: 'Whole Building', sub: '20+ flats together' },
];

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
  const { user, refreshLL, refreshListings, showToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const initialClone = location.state?.cloneFrom || null;

  const [form, setForm] = useState(() => (initialClone ? cloneSimilarForm(initialClone, user) : emptyForm(user)));
  const [photos, setPhotos] = useState(() => (initialClone && Array.isArray(initialClone.photoUrls) ? [...initialClone.photoUrls] : []));
  const [cloneBanner, setCloneBanner] = useState(() => (initialClone ? (initialClone.society || initialClone.title) : ''));
  const [keepClonePhotos, setKeepClonePhotos] = useState(true);
  const [uploadPct, setUploadPct] = useState(0);
  const [hint, setHint] = useState('Up to 10 listing photos · remove a listing to stop showing them');
  const [err, setErr] = useState('');
  const [digi, setDigi] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [postAction, setPostAction] = useState('ask');
  const [publishedInfo, setPublishedInfo] = useState(null);
  const [startFlat, setStartFlat] = useState(101);
  const [flatsPerFloor, setFlatsPerFloor] = useState(4);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoMsg, setGeoMsg] = useState('');
  const fileRef = useRef(null);
  const unitInputRef = useRef(null);
  const digiVerifiedRef = useRef(false);
  const mapBoxRef = useRef(null);
  const mapRef = useRef(null);
  const pinMarkerRef = useRef(null);
  const pendingCoordsRef = useRef(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  /* Mini map for the exact home location: tap the map or drag the pin. */
  useEffect(() => {
    if (mapRef.current || !mapBoxRef.current) return undefined;
    const map = L.map(mapBoxRef.current, { zoomControl: true, attributionControl: false }).setView([17.4431, 78.3756], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    const pinIcon = L.divIcon({
      className: '',
      html: '<div class="ll-map-pin"><span></span></div>',
      iconSize: [30, 38],
      iconAnchor: [15, 36],
    });
    const putMarker = (lat, lng) => {
      if (pinMarkerRef.current) {
        pinMarkerRef.current.setLatLng([lat, lng]);
      } else {
        pinMarkerRef.current = L.marker([lat, lng], { icon: pinIcon, draggable: true, keyboard: false }).addTo(map);
        pinMarkerRef.current.on('dragend', (ev) => {
          const p = ev.target.getLatLng();
          setForm((f) => ({ ...f, lat: p.lat, lng: p.lng }));
          setGeoMsg('Exact spot updated. This is the pin tenants will see on the map.');
        });
      }
    };
    map.on('click', (ev) => {
      putMarker(ev.latlng.lat, ev.latlng.lng);
      setForm((f) => ({ ...f, lat: ev.latlng.lat, lng: ev.latlng.lng }));
      setGeoMsg('Exact spot set. Drag the pin to fine-tune the building location.');
    });
    mapRef.current = { map, putMarker };
    if (form.lat != null && form.lng != null && Number.isFinite(+form.lat) && Number.isFinite(+form.lng)) {
      putMarker(+form.lat, +form.lng);
      map.setView([+form.lat, +form.lng], 16);
    }
    const t = setTimeout(() => map.invalidateSize(), 140);
    return () => {
      clearTimeout(t);
      if (pinMarkerRef.current) { pinMarkerRef.current.remove(); pinMarkerRef.current = null; }
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const movePin = (lat, lng, zoom) => {
    const m = mapRef.current;
    if (!m) return;
    m.putMarker(lat, lng);
    m.map.setView([lat, lng], zoom || 17);
    setTimeout(() => m.map.invalidateSize(), 60);
  };

  /* Ask the server to geocode the typed address, then put the pin there.
     The landlord can still drag the pin or tap the map for the exact house. */
  const locate = async () => {
    if (!form.locality.trim() || !/^[1-9]\d{5}$/.test(String(form.pincode || '').trim())) {
      setGeoMsg('Enter the locality and a valid 6-digit PIN code first, then tap Find on map.');
      return null;
    }
    setGeoBusy(true);
    setGeoMsg('Finding this address on the map…');
    try {
      const qs = new URLSearchParams({
        address: form.address || '', locality: form.locality || '', city: form.city || '', state: form.state || '', pincode: form.pincode || '',
      }).toString();
      const g = await api('/api/geocode?' + qs);
      if (!g?.found) {
        setGeoMsg('Address not found automatically. Tap the map or drag the pin to your exact building location.');
        return null;
      }
      setForm((f) => ({
        ...f, lat: g.lat, lng: g.lng,
        locationLabel: g.displayName || f.locationLabel || '',
        pincode: f.pincode || g.pincode || '', city: f.city || g.city || '', state: f.state || g.state || '',
      }));
      movePin(g.lat, g.lng, 17);
      setGeoMsg('Pin placed near this address. Drag the pin or tap the map to mark the exact house.');
      return g;
    } catch (e) {
      setGeoMsg('Could not find it on the map: ' + e.message + '. Tap the map to place the pin.');
      return null;
    } finally {
      setGeoBusy(false);
    }
  };

  useEffect(() => {
    if (cloneBanner && unitInputRef.current) {
      setTimeout(() => unitInputRef.current?.focus(), 140);
    }
  }, [cloneBanner]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const switchPropertyKind = (nextType) => {
    setForm((f) => ({
      ...f,
      type: nextType,
      unitsTotal: nextType === 'Building' ? Math.max(4, Number(f.unitsTotal) > 1 ? Number(f.unitsTotal) : 20) : (f.type === 'Building' ? 1 : f.unitsTotal),
      unitLabelsText: nextType === 'Building' && !f.unitLabelsText
        ? buildFlatSequence(Math.max(4, Number(f.unitsTotal) > 1 ? Number(f.unitsTotal) : 20), startFlat, flatsPerFloor).join(', ')
        : f.unitLabelsText,
    }));
  };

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

  const startCloneMode = (source, sourcePhotos = []) => {
    const cloned = cloneSimilarForm(source, user);
    setForm(cloned);
    pendingCoordsRef.current = null;
    if (cloned.lat != null && cloned.lng != null && Number.isFinite(+cloned.lat) && Number.isFinite(+cloned.lng)) movePin(+cloned.lat, +cloned.lng, 16);
    setPhotos(keepClonePhotos ? [...sourcePhotos] : []);
    setCloneBanner(source.society || source.title || source.locality || 'previous property');
    setPublishedInfo(null);
    setErr('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => unitInputRef.current?.focus(), 220);
  };

  const startFreshMode = (nextType = 'Apartment') => {
    setForm(emptyForm(user, nextType));
    pendingCoordsRef.current = null;
    setGeoMsg('');
    if (mapRef.current) {
      if (pinMarkerRef.current) { pinMarkerRef.current.remove(); pinMarkerRef.current = null; }
      mapRef.current.map.setView([17.4431, 78.3756], 11);
    }
    setPhotos([]);
    setCloneBanner('');
    setPublishedInfo(null);
    setHint('Up to 10 listing photos · remove a listing to stop showing them');
    setErr('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitWithAction = (action) => async (e) => {
    e?.preventDefault?.();
    setErr('');
    if (!form.title.trim() || !form.locality.trim() || !(+form.rent > 0) || !(+form.bhk > 0)) {
      setErr('Add a title, locality, BHK and monthly rent before continuing.');
      return;
    }
    if (!form.address.trim()) {
      setErr('Add the full street address / landmark.');
      return;
    }
    if (!/^[1-9]\d{5}$/.test(String(form.pincode || '').trim())) {
      setErr('Enter a valid 6-digit PIN code.');
      return;
    }
    if (!form.city.trim() || !form.state.trim()) {
      setErr('Add the city and state.');
      return;
    }
    if (form.ownerPhone && !PHONE_RE.test(form.ownerPhone)) {
      setErr('Enter a valid 10-digit contact number starting with 6–9.');
      return;
    }
    let coords = (form.lat != null && form.lng != null && Number.isFinite(+form.lat) && Number.isFinite(+form.lng))
      ? { lat: +form.lat, lng: +form.lng } : null;
    if (!coords) {
      const g = await locate();
      if (!g) {
        setErr('Set the exact location on the map: tap “Find my address on map”, then drag the pin or tap the map.');
        return;
      }
      coords = { lat: g.lat, lng: g.lng };
    }
    pendingCoordsRef.current = coords;
    setPostAction(action);
    if (digiVerifiedRef.current) {
      publish(action, coords);
    } else {
      setDigi(true);
    }
  };

  const publish = async (actionOverride, coordsOverride) => {
    if (publishing) return;
    const action = actionOverride || postAction || 'ask';
    setPublishing(true);
    setErr('');
    try {
      let pin = coordsOverride || pendingCoordsRef.current || (
        (form.lat != null && form.lng != null && Number.isFinite(+form.lat) && Number.isFinite(+form.lng))
          ? { lat: +form.lat, lng: +form.lng } : null
      );
      if (!pin) {
        const g = await locate();
        if (!g) throw new Error('Set the exact location on the map: tap “Find my address on map”, then drag the pin or tap the map.');
        pin = { lat: g.lat, lng: g.lng };
      }
      const unitLabels = form.type === 'Building'
        ? String(form.unitLabelsText || '').split(/[\n,]+/).map((s) => s.trim()).filter(Boolean).slice(0, 500)
        : [];
      const payload = {
        ...form,
        lat: pin.lat, lng: pin.lng,
        address: form.address.trim(), pincode: String(form.pincode).trim(), city: form.city.trim(), state: form.state.trim(),
        unitsTotal: Math.max(1, Math.min(500, Math.trunc(+form.unitsTotal) || 1)),
        unitNumber: form.type === 'Building' ? '' : String(form.unitNumber || '').trim(),
        unitLabels,
        ownerId: user.id,
        ownerName: form.ownerName.trim() || user.name || 'Owner',
        ownerPhone: '+91' + digits(form.ownerPhone || user.phone).slice(-10),
        photoUrls: photos,
        photoCount: photos.length,
        bhk: +form.bhk || 0,
        rent: +form.rent || 0,
        deal: form.dealEnabled ? form.deal : null,
      };
      const savedListing = await apij('/api/listings', payload);
      pendingCoordsRef.current = null;
      digiVerifiedRef.current = true;
      await Promise.all([refreshLL(true), refreshListings(true)]);

      if (action === 'similar' && savedListing.type !== 'Building') {
        showToast(`🎉 Published "${savedListing.title}" — ready for next similar unit!`);
        startCloneMode({ ...form, ...savedListing }, photos);
      } else if (action === 'another') {
        showToast(`🎉 Published "${savedListing.title}" — add your next property!`);
        startFreshMode('Apartment');
      } else {
        showToast('🎉 Listing published: ' + savedListing.title);
        setPublishedInfo({ listing: savedListing, snapshot: { ...form }, photos: [...photos] });
      }
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div id="view-ll-add" className="view active">
      <div className="ll-hdr tab-hdr">
        <div className="hdr-inner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div className="tab-ey" style={{ color: 'var(--gold)' }}>New listing</div>
            <div className="tab-ttl" style={{ color: 'var(--cream)' }}>List your<br /><strong>property</strong></div>
          </div>
          <button
            type="button" className="hdr-capsule" onClick={() => navigate('/landlord')}
          >← Home</button>
        </div>
      </div>

      <form style={{ padding: 16 }} id="llListForm" onSubmit={submitWithAction('ask')}>
        {cloneBanner && (
          <div className="ll-clone-banner">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="ll-clone-ttl">📑 Adding similar {form.type} · {cloneBanner}</div>
              <div className="ll-clone-sub">
                Same building & amenities pre-filled — just change the <strong>Flat / House No.</strong>, Floor, Rent or Photos below.
              </div>
              {photos.length > 0 && (
                <label className="ll-clone-chk">
                  <input
                    type="checkbox"
                    checked={keepClonePhotos}
                    onChange={(e) => {
                      setKeepClonePhotos(e.target.checked);
                      if (!e.target.checked) setPhotos([]);
                    }}
                  />
                  <span>Keep layout photos ({photos.length})</span>
                </label>
              )}
            </div>
            <button type="button" className="ll-clone-reset" onClick={() => startFreshMode(form.type)}>Start fresh</button>
          </div>
        )}

        <div className="section-box">
          <div className="sb-title">🏘️ What are you listing?</div>
          <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10, lineHeight: 1.5 }}>
            Choose a flat, villa, PG, or list a complete building with all its flats together.
          </p>
          <div className="ll-kind-grid">
            {PROPERTY_KINDS.map((k) => (
              <button
                type="button"
                key={k.type}
                className={'ll-kind-card' + (form.type === k.type ? ' active' : '')}
                onClick={() => switchPropertyKind(k.type)}
              >
                <div className="ll-kind-ico">{k.icon}</div>
                <div className="ll-kind-ttl">{k.title}</div>
                <div className="ll-kind-sub">{k.sub}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="section-box">
          <div className="sb-title">
            {form.type === 'Building' ? '🏙️ How many flats in this building?' : '🔢 How many identical homes to add here?'}
          </div>
          <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10, lineHeight: 1.5 }}>
            {form.type === 'Building'
              ? 'List an entire apartment building (for example 20 flats) under one roof and mark individual flats booked as they rent out.'
              : 'Listing 1 specific flat? Leave at 1 and use "Save & Add Similar" below to add your next flat number in seconds.'}
          </p>
          <div className="amen-picker" style={{ marginBottom: 10 }}>
            {(form.type === 'Building' ? [4, 8, 12, 20, 30, 50] : [1, 2, 3, 4, 5, 10]).map((n) => (
              <button
                type="button"
                key={n}
                className={'amen-chip' + (Number(form.unitsTotal) === n ? ' active' : '')}
                onClick={() => setForm((f) => ({
                  ...f,
                  unitsTotal: n,
                  ...(f.type === 'Building' ? { unitLabelsText: buildFlatSequence(n, startFlat, flatsPerFloor).join(', ') } : {}),
                }))}
              >
                {n === 1 ? '1 (Single home)' : `${n} ${form.type === 'Building' ? 'flats' : 'homes'}`}
              </button>
            ))}
          </div>
          <div className="f-group" style={{ marginBottom: 6 }}>
            <div className="f-label">Exact number of {form.type === 'Building' ? 'flats' : 'homes'}</div>
            <input
              className="f-input"
              type="number"
              inputMode="numeric"
              min="1"
              max="500"
              value={form.unitsTotal}
              onChange={(e) => {
                const cnt = Math.max(1, Math.min(500, Math.trunc(+e.target.value) || 1));
                setForm((f) => ({
                  ...f,
                  unitsTotal: cnt,
                  ...(f.type === 'Building' ? { unitLabelsText: buildFlatSequence(cnt, startFlat, flatsPerFloor).join(', ') } : {}),
                }));
              }}
            />
          </div>

          {form.type === 'Building' && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--cream2)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, alignItems: 'end', marginBottom: 8 }}>
                <div className="f-group" style={{ marginBottom: 0 }}>
                  <div className="f-label">Start Flat No.</div>
                  <input className="f-input" type="number" min="1" value={startFlat} onChange={(e) => setStartFlat(+e.target.value || 101)} />
                </div>
                <div className="f-group" style={{ marginBottom: 0 }}>
                  <div className="f-label">Flats / floor</div>
                  <input className="f-input" type="number" min="1" max="50" value={flatsPerFloor} onChange={(e) => setFlatsPerFloor(+e.target.value || 4)} />
                </div>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ width: 'auto', padding: '11px 12px', fontSize: 12 }}
                  onClick={() => setForm((f) => ({ ...f, unitLabelsText: buildFlatSequence(f.unitsTotal, startFlat, flatsPerFloor).join(', ') }))}
                >
                  Generate
                </button>
              </div>
              <div className="f-group" style={{ marginBottom: 4 }}>
                <div className="f-label">Flat numbers in building (editable)</div>
                <textarea
                  className="f-input"
                  rows={2}
                  placeholder="Flat 101, Flat 102, Flat 103…"
                  value={form.unitLabelsText}
                  onChange={set('unitLabelsText')}
                />
              </div>
            </div>
          )}

          <div style={{ fontSize: 11.5, color: 'var(--sage)', lineHeight: 1.45 }}>
            {Number(form.unitsTotal) > 1
              ? `✓ Stays listed in search until all ${form.unitsTotal} ${form.type === 'Building' ? 'flats' : 'homes'} are booked.`
              : '✓ Automatically removed from tenant search once this home is booked.'}
          </div>
        </div>

        <div className="section-box">
          <div className="sb-title">🏠 Property details</div>
          <div className="f-group"><div className="f-label">Property / Building title *</div><input className="f-input" placeholder={form.type === 'Building' ? 'e.g. Sri Sai Residency Tower' : 'e.g. Sunrise Heights 2BHK'} value={form.title} onChange={set('title')} /></div>
          {form.type !== 'Building' && (
            <div className="f-group">
              <div className="f-label">
                Flat / House / Room No. {cloneBanner ? <span style={{ color: 'var(--ix-orange)', fontWeight: 700 }}>· Update for this home</span> : '(recommended)'}
              </div>
              <input
                ref={unitInputRef}
                className={'f-input' + (cloneBanner ? ' unit-highlight' : '')}
                placeholder={form.type === 'Villa' ? 'e.g. Villa 14' : form.type === 'PG' ? 'e.g. Room 204' : 'e.g. Flat 302'}
                value={form.unitNumber}
                onChange={set('unitNumber')}
              />
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
            <div className="f-group"><div className="f-label">Locality *</div><input className="f-input" placeholder="e.g. Gachibowli" value={form.locality} onChange={set('locality')} /></div>
            <div className="f-group"><div className="f-label">Society / Building</div><input className="f-input" placeholder="e.g. Prestige High Fields" value={form.society} onChange={set('society')} /></div>
          </div>
          <div className="f-group">
            <div className="f-label">Full address / Street / Landmark *</div>
            <input className="f-input" placeholder="House no., street, block or nearby landmark" value={form.address} onChange={set('address')} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
            <div className="f-group">
              <div className="f-label">PIN code *</div>
              <input
                className="f-input" type="tel" inputMode="numeric" maxLength={6} placeholder="e.g. 500032"
                value={form.pincode}
                onChange={(e) => setForm((f) => ({ ...f, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                onBlur={() => { if (/^[1-9]\d{5}$/.test(String(form.pincode || '')) && form.locality.trim() && (form.lat == null || form.lng == null)) locate(); }}
              />
            </div>
            <div className="f-group"><div className="f-label">City *</div><input className="f-input" placeholder="e.g. Hyderabad" value={form.city} onChange={set('city')} /></div>
          </div>
          <div className="f-group"><div className="f-label">State *</div><input className="f-input" placeholder="e.g. Telangana" value={form.state} onChange={set('state')} /></div>
          <div className="ll-geo-box">
            <div className="ll-geo-top">
              <div className={'ll-geo-status' + (form.lat != null && form.lng != null ? ' set' : '')}>
                {form.lat != null && form.lng != null ? '✅ Exact map point set' : '📍 Place your home on the map'}
              </div>
              <button type="button" className="btn-ghost ll-geo-btn" disabled={geoBusy} onClick={locate}>
                {geoBusy ? 'Locating…' : 'Find my address on map'}
              </button>
            </div>
            {form.locationLabel && <div className="ll-geo-label">{form.locationLabel}</div>}
            <div className="ll-loc-map"><div ref={mapBoxRef} id="llLocationMap" /></div>
            <div className="sp-hint">{geoMsg || 'Tap the map or drag the pin onto your exact building. Tenants see this exact point on the Map page.'}</div>
            {form.lat != null && form.lng != null && (
              <div className="ll-geo-coords">Lat {Number(form.lat).toFixed(6)}, Lng {Number(form.lng).toFixed(6)}</div>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
            <div className="f-group">
              <div className="f-label">Type</div>
              <select className="f-input" value={form.type} onChange={(e) => switchPropertyKind(e.target.value)}>
                <option value="Apartment">Apartment</option>
                <option value="Villa">Villa</option>
                <option value="PG">PG</option>
                <option value="Building">Building</option>
              </select>
            </div>
            <div className="f-group"><div className="f-label">BHK *</div><input className="f-input" type="number" inputMode="numeric" min="1" max="10" placeholder="2" value={form.bhk} onChange={set('bhk')} /></div>
            <div className="f-group">
              <div className="f-label">Furnishing</div>
              <select className="f-input" value={form.furnishing} onChange={set('furnishing')}><option>Furnished</option><option>Semi-furnished</option><option>Unfurnished</option></select>
            </div>
            <div className="f-group"><div className="f-label">Carpet area (sqft)</div><input className="f-input" type="number" inputMode="numeric" placeholder="1050" value={form.carpetArea} onChange={set('carpetArea')} /></div>
            <div className="f-group"><div className="f-label">Floor number</div><input className="f-input" type="number" inputMode="numeric" min="0" placeholder="e.g. 3 (0 = Ground)" value={form.floor} onChange={set('floor')} /></div>
            <div className="f-group"><div className="f-label">Total floors</div><input className="f-input" type="number" inputMode="numeric" min="1" placeholder="e.g. 12" value={form.totalFloors} onChange={set('totalFloors')} /></div>
            <div className="f-group"><div className="f-label">Property age (years)</div><input className="f-input" type="number" inputMode="numeric" min="0" placeholder="e.g. 2 (0 = New)" value={form.ageYears} onChange={set('ageYears')} /></div>
            <div className="f-group">
              <div className="f-label">Facing</div>
              <select className="f-input" value={form.facing} onChange={set('facing')}>
                {FACING_OPTS.map((f) => <option key={f} value={f}>{f || 'Select facing'}</option>)}
              </select>
            </div>
          </div>
          <div className="f-group"><div className="f-label">Available from</div><input className="f-input" type="date" value={form.availableFrom} onChange={set('availableFrom')} /></div>
          <div className="f-group"><div className="f-label">Description</div><textarea className="f-input" rows={2} maxLength={2000} placeholder="Describe the home…" value={form.description} onChange={set('description')} /></div>
        </div>

        <div className="section-box">
          <div className="sb-title">✨ Amenities</div>
          <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>Select everything included so tenants can filter and match accurately.</p>
          <AmenityPicker selected={form.amenities} onChange={(amenities) => setForm((f) => ({ ...f, amenities }))} />
        </div>

        <div className="section-box">
          <div className="sb-title">🎁 Festive / Move-in Deal (Optional)</div>
          <DealEditor
            askPrompt
            enabled={form.dealEnabled}
            deal={form.deal}
            onToggle={(dealEnabled) => setForm((f) => ({ ...f, dealEnabled }))}
            onChange={(deal) => setForm((f) => ({ ...f, deal }))}
          />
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
              <div style={{ background: 'var(--cream3)', border: '1.5px solid var(--cream2)', borderRadius: 'var(--r-sm)', padding: '12px 10px', font: "500 14px var(--font-sans)", color: 'var(--muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>🇮🇳 +91</div>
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
        <button className="btn-primary" type="submit" disabled={publishing}>
          {publishing ? 'Publishing…' : '✅ Save & Publish Property →'}
        </button>
        <div className="ll-save-more-row">
          {form.type !== 'Building' && (
            <button
              type="button"
              className="ll-save-sec-btn primary-tint"
              disabled={publishing}
              onClick={submitWithAction('similar')}
            >
              📑 Save &amp; Add Similar {form.type}
            </button>
          )}
          <button
            type="button"
            className="ll-save-sec-btn"
            disabled={publishing}
            onClick={submitWithAction('another')}
          >
            ➕ Save &amp; Add Different Property
          </button>
        </div>
        <p style={{ fontSize: 11, color: 'var(--muted)', textAlign: 'center', marginTop: 10, lineHeight: 1.6 }}>
          Identity verification runs once per session before publishing. Choose "Save &amp; Add Similar" to list multiple flats cleanly.
        </p>
      </form>

      {publishedInfo && (
        <Modal onClose={() => { setPublishedInfo(null); navigate('/landlord/listings'); }}>
          <div style={{ textAlign: 'center', marginBottom: 14 }}>
            <div style={{ fontSize: 34, marginBottom: 6 }}>🎉</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 700, color: 'var(--forest)' }}>
              {publishedInfo.listing.title} is live!
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4, lineHeight: 1.5 }}>
              Do you have another flat, villa, PG, or building to add right now?
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => { setPublishedInfo(null); navigate('/landlord/listings'); }}
            >
              ✓ No, Just Save (View My Listings)
            </button>
            {publishedInfo.listing.type !== 'Building' && (
              <button
                type="button"
                className="btn-ghost"
                style={{ borderColor: 'var(--forest)', color: 'var(--forest)', fontWeight: 700 }}
                onClick={() => startCloneMode(publishedInfo.snapshot, publishedInfo.photos)}
              >
                📑 Yes — Add a Similar {publishedInfo.listing.type} (Same Society / Change Flat No.)
              </button>
            )}
            <button
              type="button"
              className="btn-ghost"
              onClick={() => startFreshMode('Apartment')}
            >
              ➕ Yes — Add a Different Property (Apartment / Villa / PG / Building)
            </button>
          </div>
        </Modal>
      )}

      <DigiLocker open={digi} onDone={() => { setDigi(false); publish(); }} />
    </div>
  );
}

export function LandlordRent() {
  const { llListings, llEnquiries, refreshLL, lastEvent, showToast } = useApp();
  const [marks, setMarks] = useState({});
  const [month, setMonth] = useState(() => monthKey());
  const [busyKey, setBusyKey] = useState('');
  const currentMonth = monthKey();

  const loadMarks = useCallback(async (silent = true) => {
    try {
      const r = await api('/api/landlord/rent-marks');
      setMarks(r?.marks || {});
    } catch (e) {
      if (!silent) showToast('Could not load rent payments. ' + e.message);
    }
  }, [showToast]);

  useEffect(() => { window.scrollTo(0, 0); refreshLL(true); loadMarks(false); }, [refreshLL, loadMarks]);

  /* Live sync: marks made on another device or refreshed anywhere. */
  useEffect(() => {
    if (!lastEvent || lastEvent.kind !== 'rent') return;
    if (lastEvent.userId && lastEvent.userId !== lastEvent.actorId) loadMarks();
    else loadMarks();
  }, [lastEvent, loadMarks]);

  useEffect(() => {
    const wake = () => { if (document.visibilityState !== 'hidden') loadMarks(); };
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [loadMarks]);

  /* Rent is counted for every accepted tenant, so all accepted homes in a
     building add to the total instead of only the listing's base rent.
     An accepted tenant starts counting from the month of their enquiry. */
  const acceptedRows = llEnquiries
    .filter((e) => e.status === 'accepted')
    .map((e) => {
      const l = llListings.find((x) => x.id === e.listingId);
      if (!l) return null;
      const startMonth = e.sentAt ? monthKey(new Date(e.sentAt)) : currentMonth;
      return {
        key: 'e' + e.id, enquiryId: e.id, listingId: l.id, title: l.title, locality: l.locality, bhk: l.bhk,
        rent: l.rent || 0, tenant: e.name, accepted: true, startMonth,
      };
    })
    .filter(Boolean);

  const markKey = (r, mk) => `l${r.listingId}:e${r.enquiryId}:${mk}`;
  const rowsForMonth = (mk) => acceptedRows.filter((r) => r.startMonth <= mk);
  const summaryFor = (mk) => {
    const rows = rowsForMonth(mk);
    const expected = rows.reduce((s, r) => s + r.rent, 0);
    const received = rows.filter((r) => marks[markKey(r, mk)]).reduce((s, r) => s + r.rent, 0);
    return { rows, expected, received, pending: expected - received };
  };
  const monthSummary = summaryFor(month);

  const historyMonths = (() => {
    if (!acceptedRows.length) return [currentMonth];
    const start = acceptedRows.map((r) => r.startMonth).sort()[0];
    const startAt = start < currentMonth ? start : currentMonth;
    const out = [];
    let k = currentMonth;
    let guard = 0;
    while (k >= startAt && guard < 36) { out.push(k); k = shiftMonth(k, -1); guard++; }
    if (month > currentMonth && !out.includes(month)) out.unshift(month);
    return out;
  })();

  const togglePaid = async (r) => {
    const key = markKey(r, month);
    const paid = !marks[key];
    setBusyKey(key);
    try {
      const res = await apij('/api/landlord/rent-marks', {
        key, listingId: r.listingId, enquiryId: r.enquiryId, tenant: r.tenant, month, amount: r.rent, paid,
      });
      setMarks(res?.marks || {});
      showToast(paid ? `✅ ${inr(r.rent)} marked received for ${monthShort(month)}` : `Marked pending for ${monthShort(month)}`);
    } catch (e) {
      showToast('Could not save: ' + e.message);
    } finally { setBusyKey(''); }
  };

  const fallbackRows = acceptedRows.length
    ? []
    : llListings.map((l) => ({ key: 'l' + l.id, listingId: l.id, title: l.title, locality: l.locality, bhk: l.bhk, rent: l.rent || 0, accepted: false }));
  const fallbackTotal = fallbackRows.reduce((s, r) => s + r.rent, 0);

  return (
    <div id="view-ll-rent" className="view active">
      <div className="ll-hdr tab-hdr">
        <div className="hdr-inner">
          <div className="tab-ey" style={{ color: 'var(--gold)' }}>Finance</div>
          <div className="tab-ttl" style={{ color: 'var(--cream)' }}><strong>Rent overview</strong></div>
          <div className="sp-month-nav" style={{ marginTop: 14, marginBottom: 0 }}>
            <button type="button" className="sp-month-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">‹</button>
            <div className="sp-month-lbl">
              {monthName(month)}
              {month !== currentMonth && (
                <button type="button" className="sp-month-today" onClick={() => setMonth(currentMonth)}>This month</button>
              )}
            </div>
            <button type="button" className="sp-month-btn" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">›</button>
          </div>
        </div>
      </div>
      <div style={{ padding: '14px 16px' }} id="ll-rent-grid">
        {!llListings.length ? (
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <div style={{ fontSize: 36, marginBottom: 10 }}>💳</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, color: 'var(--forest)' }}>No listings yet</div>
            <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>Add your first property to start tracking rent.</p>
          </div>
        ) : (
          <>
            <div className="section-box">
              <div className="sb-title">📊 {monthName(month)} — Expected Income</div>
              {acceptedRows.length > 0 ? (
                <>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>
                    Rent from {monthSummary.rows.length} accepted home{monthSummary.rows.length === 1 ? '' : 's'} for {monthShort(month)}.
                    {monthSummary.rows.length === 0 ? ' No accepted tenant started by this month.' : ''}
                  </div>
                  {monthSummary.rows.map((r) => {
                    const key = markKey(r, month);
                    const isPaid = !!marks[key];
                    return (
                      <div className="rent-row" key={r.key}>
                        <div style={{ minWidth: 0 }}>
                          <div className="rent-tenant">{r.title}</div>
                          <div className="rent-prop">
                            📍 {r.locality} · {r.bhk} BHK · 👤 {r.tenant} accepted
                          </div>
                        </div>
                        <div className="rent-marked">
                          <div className="rent-amount">{inr(r.rent)}</div>
                          <button
                            type="button"
                            className={'rent-pay-btn' + (isPaid ? ' paid' : '')}
                            disabled={busyKey === key}
                            onClick={() => togglePaid(r)}
                          >
                            {isPaid ? 'Received ✓' : 'Mark received'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  <div className="cost-row" style={{ marginTop: 6 }}><span>Total expected</span><span>{inr(monthSummary.expected)}</span></div>
                  <div className="cost-row"><span>Received</span><span style={{ color: 'var(--ok)', fontWeight: 700 }}>{inr(monthSummary.received)}</span></div>
                  <div className="cost-row total"><span>Pending</span><span>{inr(monthSummary.pending)}</span></div>
                </>
              ) : (
                <>
                  {fallbackRows.map((r) => {
                    const inqCount = llEnquiries.filter((e) => e.listingId === r.listingId).length;
                    return (
                      <div className="rent-row" key={r.key}>
                        <div>
                          <div className="rent-tenant">{r.title}</div>
                          <div className="rent-prop">
                            📍 {r.locality} · {r.bhk} BHK
                            {inqCount ? ` · 📬 ${inqCount} enquir${inqCount > 1 ? 'ies' : 'y'}` : ''}
                          </div>
                        </div>
                        <div className="rent-amount">{inr(r.rent)}/mo</div>
                      </div>
                    );
                  })}
                  <div className="cost-row total" style={{ marginTop: 8 }}><span>Total expected</span><span>{inr(fallbackTotal)}/mo</span></div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 10, lineHeight: 1.55 }}>
                    Accept an enquiry to start tracking monthly rent and mark each month as received.
                  </div>
                </>
              )}
            </div>

            {acceptedRows.length > 0 && (
              <div className="section-box">
                <div className="sb-title">🗓 Month history</div>
                {historyMonths.map((mk) => {
                  const h = summaryFor(mk);
                  const active = mk === month;
                  return (
                    <button type="button" className={'sp-hist-row' + (active ? ' active' : '')} key={mk} onClick={() => setMonth(mk)}>
                      <div style={{ minWidth: 0, textAlign: 'left' }}>
                        <div className="sp-hist-m">{monthName(mk)}{mk === currentMonth ? ' · Now' : ''}</div>
                        <div className="sp-hist-sub">{inr(h.expected)} expected · {inr(h.received)} received</div>
                      </div>
                      <span className={'sp-hist-badge' + (h.pending > 0 ? ' due' : ' ok')}>
                        {h.pending > 0 ? `${inr(h.pending)} pending` : (h.expected > 0 ? '✓ Received' : 'No rent')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="section-box">
              <div className="sb-title">💡 Rent Manager</div>
              <div style={{ fontSize: 12.5, color: 'var(--ink2)', lineHeight: 1.6 }}>
                Mark the rent you received for each month. Marks are saved to your account, sync across app and web, and each month keeps its own history. A tenant counts from the month of their accepted enquiry.
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
