import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { api, apij } from '../lib/api.js';
import { inr, TI } from '../lib/format.js';
import { Modal, Photo } from '../components/ui.jsx';
import PhotoViewer from '../components/PhotoViewer.jsx';

function fmtDate(val) {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return '—'; }
}

export default function Admin() {
  const { user, adminTick, refreshListings, refreshLL, showToast } = useApp();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('users');
  const [userQ, setUserQ] = useState('');
  const [userFilter, setUserFilter] = useState('all');
  const [listQ, setListQ] = useState('');
  const [listFilter, setListFilter] = useState('all');
  const [busy, setBusy] = useState('');
  const [banTarget, setBanTarget] = useState(null);
  const [banReason, setBanReason] = useState('');
  const [editListing, setEditListing] = useState(null);
  const [viewer, setViewer] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api('/api/admin/overview');
      setData(res);
      setErr('');
    } catch (e) {
      setErr(e.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => { load(Boolean(data)); }, [adminTick, load]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const iv = setInterval(() => {
      if (document.visibilityState === 'visible') load(true);
    }, 15000);
    return () => clearInterval(iv);
  }, [load]);

  const users = useMemo(() => {
    const list = data?.users || [];
    const q = userQ.trim().toLowerCase();
    return list.filter((u) => {
      if (userFilter === 'banned' && !u.banned) return false;
      if (userFilter === 'admins' && !u.isAdmin) return false;
      if (userFilter === 'tenant' && u.role !== 'tenant') return false;
      if (userFilter === 'landlord' && u.role !== 'landlord') return false;
      if (!q) return true;
      return [u.name, u.email, u.phone, u.role].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [data, userQ, userFilter]);

  const listings = useMemo(() => {
    const list = data?.listings || [];
    const q = listQ.trim().toLowerCase();
    return list.filter((l) => {
      if (listFilter === 'available' && l.isBooked) return false;
      if (listFilter === 'booked' && !l.isBooked) return false;
      if (listFilter === 'verified' && !(l.verification || '').includes('Verified on')) return false;
      if (!q) return true;
      return [l.title, l.locality, l.ownerName, l.ownerEmail, l.type].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [data, listQ, listFilter]);

  const confirmBan = async (e) => {
    e.preventDefault();
    if (!banTarget) return;
    setBusy('ban-' + banTarget.id);
    try {
      await apij(`/api/admin/users/${banTarget.id}/ban`, { reason: banReason });
      showToast(`🚫 Banned ${banTarget.name || banTarget.email}`);
      setBanTarget(null);
      setBanReason('');
      await load(true);
    } catch (e2) {
      showToast('Ban failed: ' + e2.message);
    } finally {
      setBusy('');
    }
  };

  const unbanUser = async (u) => {
    setBusy('unban-' + u.id);
    try {
      await apij(`/api/admin/users/${u.id}/unban`, {});
      showToast(`✅ Unbanned ${u.name || u.email}`);
      await load(true);
    } catch (e) {
      showToast('Unban failed: ' + e.message);
    } finally {
      setBusy('');
    }
  };

  const updateUser = async (u, patch, label) => {
    setBusy('u-' + u.id);
    try {
      await apij(`/api/admin/users/${u.id}`, patch, 'PATCH');
      showToast(label);
      await load(true);
    } catch (e) {
      showToast('Update failed: ' + e.message);
    } finally {
      setBusy('');
    }
  };

  const removeListing = async (l) => {
    if (!window.confirm(`Remove "${l.title}" from Nivasa?\nThis deletes the listing permanently.`)) return;
    setBusy('del-' + l.id);
    try {
      await api('/api/admin/listings/' + l.id, { method: 'DELETE' });
      showToast('🗑 Listing removed');
      await Promise.all([load(true), refreshListings(true), refreshLL(true)]);
    } catch (e) {
      showToast('Remove failed: ' + e.message);
    } finally {
      setBusy('');
    }
  };

  const patchListing = async (id, patch, msg) => {
    setBusy('l-' + id);
    try {
      await apij('/api/admin/listings/' + id, patch, 'PATCH');
      showToast(msg);
      await Promise.all([load(true), refreshListings(true), refreshLL(true)]);
    } catch (e) {
      showToast('Update failed: ' + e.message);
    } finally {
      setBusy('');
    }
  };

  const saveEditListing = async (e) => {
    e.preventDefault();
    if (!editListing) return;
    await patchListing(
      editListing.id,
      {
        title: editListing.title,
        rent: +editListing.rent || 0,
        unitsTotal: Math.max(1, Math.trunc(+editListing.unitsTotal) || 1),
        unitsBooked: Math.max(0, Math.trunc(+editListing.unitsBooked) || 0),
        verification: editListing.verification,
      },
      '✅ Listing updated by admin',
    );
    setEditListing(null);
  };

  const removeReport = async (r) => {
    if (!window.confirm('Delete this condition report and its evidence files?')) return;
    setBusy('rep-' + r.id);
    try {
      await api('/api/admin/reports/' + r.id, { method: 'DELETE' });
      showToast('🗑 Report deleted');
      await load(true);
    } catch (e) {
      showToast('Delete failed: ' + e.message);
    } finally {
      setBusy('');
    }
  };

  const st = data?.stats || { totalUsers: 0, bannedUsers: 0, totalListings: 0, activeListings: 0, bookedListings: 0, totalEnquiries: 0, totalReports: 0 };

  return (
    <div id="view-admin" className="view active">
      <div className="ll-hdr tab-hdr" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
          <button type="button" className="hdr-home-btn" onClick={() => navigate('/discover')} aria-label="Go to Home" title="Home" style={{ marginTop: 2 }}>
            <svg width="16" height="16" viewBox="0 0 36 36" fill="none"><path d="M8 17.5 18 9l10 8.5V28h-6v-6h-8v6H8z" fill="#F5EFE6" /></svg>
          </button>
          <div style={{ minWidth: 0 }}>
            <div className="tab-ey" style={{ color: 'var(--gold)' }}>Admin Console · Live</div>
            <div className="tab-ttl" style={{ color: 'var(--cream)' }}>Platform <strong>Control</strong></div>
            <div style={{ fontSize: 11.5, color: 'rgba(245,239,230,.75)', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Signed in as {user?.email}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            className="hdr-capsule"
            onClick={() => load(false)}
            title="Refresh"
          >↻</button>
          <button
            type="button"
            className="hdr-capsule"
            onClick={() => navigate(-1)}
          >← Back</button>
        </div>
      </div>

      <div className="admin-wrap">
        {err ? <div className="agree-disc" style={{ marginBottom: 12 }}>{err}</div> : null}

        <div className="admin-stats">
          <div className="admin-stat"><div className="admin-stat-n">{st.totalUsers}</div><div className="admin-stat-l">Registered users</div></div>
          <div className="admin-stat"><div className="admin-stat-n">{st.activeListings} / {st.totalListings}</div><div className="admin-stat-l">Active / Total homes</div></div>
          <div className="admin-stat"><div className="admin-stat-n">{st.bookedListings}</div><div className="admin-stat-l">Booked out</div></div>
          <div className="admin-stat"><div className="admin-stat-n" style={{ color: st.bannedUsers ? 'var(--err)' : undefined }}>{st.bannedUsers}</div><div className="admin-stat-l">Banned users</div></div>
        </div>

        <div className="admin-tabs">
          <button type="button" className={'admin-tab' + (tab === 'users' ? ' active' : '')} onClick={() => setTab('users')}>
            👥 Users ({(data?.users || []).length})
          </button>
          <button type="button" className={'admin-tab' + (tab === 'listings' ? ' active' : '')} onClick={() => setTab('listings')}>
            🏠 Listings ({(data?.listings || []).length})
          </button>
          <button type="button" className={'admin-tab' + (tab === 'activity' ? ' active' : '')} onClick={() => setTab('activity')}>
            🛡️ Activity ({(data?.reports || []).length})
          </button>
        </div>

        {loading && !data ? (
          <div className="sp-empty">Loading admin console…</div>
        ) : tab === 'users' ? (
          <div>
            <input
              className="f-input"
              style={{ marginBottom: 10 }}
              placeholder="Search users by name, email or phone…"
              value={userQ}
              onChange={(e) => setUserQ(e.target.value)}
            />
            <div className="amen-picker" style={{ marginBottom: 12 }}>
              {[
                ['all', 'All'],
                ['tenant', 'Tenants'],
                ['landlord', 'Landlords'],
                ['admins', 'Admins'],
                ['banned', 'Banned'],
              ].map(([k, lbl]) => (
                <button key={k} type="button" className={'amen-chip' + (userFilter === k ? ' active' : '')} onClick={() => setUserFilter(k)}>{lbl}</button>
              ))}
            </div>
            {!users.length ? (
              <div className="sp-empty">No matching users.</div>
            ) : users.map((u) => {
              const isSelf = u.id === user?.id;
              return (
                <div className="admin-card" key={u.id}>
                  <div className="admin-card-hdr">
                    <div style={{ minWidth: 0 }}>
                      <div className="admin-card-title">
                        {u.name}
                        {u.isAdmin && <span className="admin-pill gold">ADMIN</span>}
                        {u.banned && <span className="admin-pill err">BANNED</span>}
                        {isSelf && <span className="admin-pill ok">YOU</span>}
                      </div>
                      <div className="admin-card-sub">{u.email}{u.phone ? ` · ${u.phone}` : ''}</div>
                    </div>
                    <span className="admin-pill">{u.role}</span>
                  </div>
                  <div className="admin-meta">
                    <span>🏠 {u.listingsCount} listings</span>
                    <span>📬 {u.enquiriesCount} enquiries</span>
                    <span>Joined {fmtDate(u.createdAt)}</span>
                    <span>Last active {fmtDate(u.lastSignInAt)}</span>
                  </div>
                  {u.banned && u.banReason ? (
                    <div style={{ fontSize: 11.5, color: 'var(--err)', marginTop: 6 }}>Reason: {u.banReason}</div>
                  ) : null}
                  <div className="ll-listing-actions" style={{ flexWrap: 'wrap', marginTop: 8 }}>
                    {!isSelf && (
                      u.banned ? (
                        <button type="button" className="ll-btn-sm" style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }} disabled={busy === 'unban-' + u.id} onClick={() => unbanUser(u)}>
                          ✅ Unban
                        </button>
                      ) : (
                        <button type="button" className="ll-btn-sm ll-btn-del" disabled={busy === 'ban-' + u.id} onClick={() => { setBanTarget(u); setBanReason(''); }}>
                          🚫 Ban user
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      className="ll-btn-sm ll-btn-edit"
                      disabled={busy === 'u-' + u.id}
                      onClick={() => updateUser(u, { role: u.role === 'landlord' ? 'tenant' : 'landlord' }, `Role switched to ${u.role === 'landlord' ? 'tenant' : 'landlord'}`)}
                    >
                      🔁 Set {u.role === 'landlord' ? 'tenant' : 'landlord'}
                    </button>
                    {!isSelf && (
                      <button
                        type="button"
                        className="ll-btn-sm"
                        style={{ background: '#fef3c7', color: '#92400e' }}
                        disabled={busy === 'u-' + u.id}
                        onClick={() => updateUser(u, { isAdmin: !u.isAdmin }, u.isAdmin ? 'Admin access removed' : 'Granted admin access')}
                      >
                        🛡️ {u.isAdmin ? 'Remove admin' : 'Make admin'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : tab === 'listings' ? (
          <div>
            <input
              className="f-input"
              style={{ marginBottom: 10 }}
              placeholder="Search listings by title, locality or owner…"
              value={listQ}
              onChange={(e) => setListQ(e.target.value)}
            />
            <div className="amen-picker" style={{ marginBottom: 12 }}>
              {[
                ['all', 'All'],
                ['available', 'Available'],
                ['booked', 'Booked out'],
                ['verified', 'Verified'],
              ].map(([k, lbl]) => (
                <button key={k} type="button" className={'amen-chip' + (listFilter === k ? ' active' : '')} onClick={() => setListFilter(k)}>{lbl}</button>
              ))}
            </div>
            {!listings.length ? (
              <div className="sp-empty">No matching listings.</div>
            ) : listings.map((l) => {
              const isVer = (l.verification || '').includes('Verified on');
              return (
                <div className="ll-listing-card" key={l.id}>
                  <div
                    className="ll-listing-thumb"
                    style={l.photoUrls?.length ? { cursor: 'zoom-in' } : undefined}
                    onClick={() => { if (l.photoUrls?.length) setViewer({ photos: l.photoUrls, title: l.title }); }}
                  >
                    {TI[l.type] || '🏠'}
                    <Photo src={l.photoUrls && l.photoUrls[0]} alt={l.title} />
                  </div>
                  <div className="ll-listing-info">
                    <div className="ll-listing-title">{l.title}</div>
                    <div className="ll-listing-loc">📍 {l.locality} · {l.bhk} BHK · {inr(l.rent)}/mo</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                      Owner: {l.ownerName}{l.ownerEmail ? ` (${l.ownerEmail})` : ''}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 5 }}>
                      <span className={'admin-pill ' + (l.isBooked ? 'err' : 'ok')}>
                        {l.isBooked ? 'Booked out' : `${l.availableUnits}/${l.unitsTotal} free`}
                      </span>
                      <span className={'admin-pill ' + (isVer ? 'ok' : '')}>
                        {isVer ? '🛡 Verified' : 'Unverified'}
                      </span>
                    </div>
                    <div className="ll-listing-actions" style={{ flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="ll-btn-sm ll-btn-edit"
                        disabled={busy === 'l-' + l.id}
                        onClick={() => patchListing(
                          l.id,
                          { verification: isVer ? 'Not yet verified' : `Verified on ${new Date().toLocaleDateString('en-IN')}` },
                          isVer ? 'Verification removed' : 'Listing verified ✓',
                        )}
                      >
                        {isVer ? 'Unverify' : '🛡 Verify'}
                      </button>
                      <button
                        type="button"
                        className="ll-btn-sm"
                        style={{ background: l.isBooked ? 'var(--ok-bg)' : '#fef3c7', color: l.isBooked ? 'var(--ok)' : '#92400e' }}
                        disabled={busy === 'l-' + l.id}
                        onClick={() => patchListing(
                          l.id,
                          { unitsBooked: l.isBooked ? 0 : (l.unitsTotal || 1) },
                          l.isBooked ? 'Listing reopened' : 'Listing marked booked out',
                        )}
                      >
                        {l.isBooked ? '🔓 Reopen' : '🔒 Mark booked'}
                      </button>
                      <button type="button" className="ll-btn-sm ll-btn-edit" onClick={() => setEditListing({
                        id: l.id, title: l.title, rent: l.rent, unitsTotal: l.unitsTotal || 1,
                        unitsBooked: l.unitsBooked || 0, verification: l.verification || 'Not yet verified',
                      })}>✏️ Edit</button>
                      <button type="button" className="ll-btn-sm ll-btn-del" disabled={busy === 'del-' + l.id} onClick={() => removeListing(l)}>🗑 Remove</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            <div className="sec-hdr" style={{ padding: '4px 0 8px' }}>
              <span className="sec-title">Condition reports ({(data?.reports || []).length})</span>
            </div>
            {!(data?.reports || []).length ? (
              <div className="sp-empty">No condition reports yet.</div>
            ) : (data?.reports || []).map((r) => (
              <div className="admin-card" key={r.id}>
                <div className="admin-card-hdr">
                  <div>
                    <div className="admin-card-title">{r.listingTitle} · {r.area}</div>
                    <div className="admin-card-sub">{r.reportType.replace('_', ' ')} · by {r.submitterName} · {fmtDate(r.createdAt)}</div>
                  </div>
                  <button type="button" className="ll-btn-sm ll-btn-del" disabled={busy === 'rep-' + r.id} onClick={() => removeReport(r)}>🗑</button>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink2)', marginTop: 6, lineHeight: 1.5 }}>{r.description}</div>
                {r.evidence?.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {r.evidence.map((ev, i) => (
                      ev.url && (ev.mime || '').startsWith('image/') ? (
                        <button
                          type="button"
                          key={i}
                          style={{ border: 'none', padding: 0, background: 'none', cursor: 'zoom-in' }}
                          onClick={() => setViewer({ photos: [ev.url], title: ev.filename })}
                        >
                          <img src={ev.url} alt={ev.filename} style={{ width: 54, height: 54, borderRadius: 8, objectFit: 'cover' }} />
                        </button>
                      ) : ev.url ? (
                        <a key={i} href={ev.url} target="_blank" rel="noopener noreferrer" className="ws-file">📎 {ev.filename}</a>
                      ) : null
                    ))}
                  </div>
                )}
              </div>
            ))}

            <div className="sec-hdr" style={{ padding: '16px 0 8px' }}>
              <span className="sec-title">Recent enquiries ({(data?.enquiries || []).length})</span>
            </div>
            {(data?.enquiries || []).slice(0, 30).map((e) => (
              <div className="admin-card" key={e.id}>
                <div className="admin-card-hdr">
                  <div>
                    <div className="admin-card-title">{e.name} → {e.listingTitle}</div>
                    <div className="admin-card-sub">📞 {e.phone} · {fmtDate(e.sentAt)}</div>
                  </div>
                  <span className="admin-pill">{e.status || 'pending'}</span>
                </div>
                {e.message ? <div style={{ fontSize: 12, color: 'var(--ink2)', marginTop: 4 }}>{e.message}</div> : null}
              </div>
            ))}
          </div>
        )}
      </div>

      {banTarget && (
        <Modal onClose={() => setBanTarget(null)}>
          <form onSubmit={confirmBan}>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 18, fontWeight: 600, color: 'var(--err)', marginBottom: 6 }}>
              🚫 Ban {banTarget.name || banTarget.email}
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 12, lineHeight: 1.5 }}>
              This immediately blocks their account from signing in or using the API. You can unban them anytime.
            </p>
            <div className="f-group">
              <div className="f-label">Reason (shown to user)</div>
              <input
                className="f-input"
                placeholder="e.g. Fake listing or spam"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn-primary" style={{ background: 'var(--err)', flex: 1 }} disabled={busy === 'ban-' + banTarget.id}>
                Confirm Ban
              </button>
              <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={() => setBanTarget(null)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {editListing && (
        <Modal onClose={() => setEditListing(null)}>
          <form onSubmit={saveEditListing}>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 18, fontWeight: 600, color: 'var(--forest)', marginBottom: 10 }}>Edit listing (Admin)</div>
            <div className="f-group"><div className="f-label">Title</div><input className="f-input" value={editListing.title} onChange={(e) => setEditListing((x) => ({ ...x, title: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
              <div className="f-group"><div className="f-label">Rent (₹)</div><input className="f-input" type="number" value={editListing.rent} onChange={(e) => setEditListing((x) => ({ ...x, rent: e.target.value }))} /></div>
              <div className="f-group"><div className="f-label">Total homes</div><input className="f-input" type="number" min="1" value={editListing.unitsTotal} onChange={(e) => setEditListing((x) => ({ ...x, unitsTotal: e.target.value }))} /></div>
              <div className="f-group"><div className="f-label">Booked homes</div><input className="f-input" type="number" min="0" value={editListing.unitsBooked} onChange={(e) => setEditListing((x) => ({ ...x, unitsBooked: e.target.value }))} /></div>
              <div className="f-group">
                <div className="f-label">Verification</div>
                <select className="f-input" value={editListing.verification} onChange={(e) => setEditListing((x) => ({ ...x, verification: e.target.value }))}>
                  <option value="Not yet verified">Not yet verified</option>
                  <option value={`Verified on ${new Date().toLocaleDateString('en-IN')}`}>Verified on Nivasa</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn-primary" style={{ flex: 1 }}>Save</button>
              <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={() => setEditListing(null)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      <PhotoViewer photos={viewer?.photos || []} index={viewer ? 0 : null} title={viewer?.title || ''} onClose={() => setViewer(null)} />
    </div>
  );
}
