import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { api } from '../lib/api.js';
import { sb } from '../lib/supabase.js';

const REPORT_LABEL = { move_in: 'Move-in condition', maintenance: 'Maintenance issue', move_out: 'Move-out condition' };
const REPORT_ICON = { move_in: '🔑', maintenance: '🔧', move_out: '📦' };

function reportDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

async function sha256Hex(blob) {
  try {
    if (!window.crypto?.subtle) return undefined;
    const buf = await blob.arrayBuffer();
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch { return undefined; }
}

async function uploadEvidence(file) {
  if (file.size > 26214400) throw new Error(`${file.name} is larger than 25 MB.`);
  const [sign, sha256] = await Promise.all([
    api('/api/evidence/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, bytes: file.size }),
    }),
    sha256Hex(file),
  ]);
  const { error } = await sb.storage.from(sign.bucket).uploadToSignedUrl(sign.path, sign.token, file, { contentType: sign.mime });
  if (error) throw new Error(error.message || 'Direct upload failed');
  return { path: sign.path, filename: sign.filename, mime: sign.mime, bytes: file.size, sha256 };
}

export default function Condition() {
  const { user, listings, llListings, showToast } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const wantListing = searchParams.get('listing');
  const isLandlord = pathname.startsWith('/landlord');

  const [allListings, setAllListings] = useState([]);
  const [rented, setRented] = useState([]);
  const [rentedLoading, setRentedLoading] = useState(true);
  const [listingId, setListingId] = useState('');
  const [historyId, setHistoryId] = useState('');
  const [historyReports, setHistoryReports] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [reportType, setReportType] = useState('move_in');
  const [area, setArea] = useState('');
  const [description, setDescription] = useState('');
  const [consent, setConsent] = useState(false);
  const [evidence, setEvidence] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [filesMsg, setFilesMsg] = useState('No files attached yet.');
  const [msg, setMsg] = useState({ text: '', color: 'var(--muted)' });
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const mediaRef = useRef(null);

  /* Properties the tenant actually rents: enquiries accepted by the landlord. */
  const rentedOptions = useMemo(() => {
    const seen = new Set();
    return rented.filter((r) => {
      if (!r?.listingId || seen.has(r.listingId)) return false;
      seen.add(r.listingId);
      return true;
    });
  }, [rented]);

  const historyOptions = useMemo(() => {
    const seen = new Set();
    return [...allListings, ...llListings, ...listings].filter((l) => {
      if (!l?.id || seen.has(l.id)) return false;
      seen.add(l.id);
      return true;
    });
  }, [allListings, llListings, listings]);

  const historyListing = historyOptions.find((l) => String(l.id) === String(historyId));
  const rentedListing = rentedOptions.find((r) => String(r.listingId) === String(listingId));

  const loadReports = async () => {
    setReportsLoading(true);
    try {
      const rows = await api('/api/condition-reports');
      setReports(rows || []);
    } catch {
      setReports([]);
    } finally {
      setReportsLoading(false);
    }
  };

  const loadHistory = async (id) => {
    if (!id) { setHistoryReports([]); return; }
    setHistoryLoading(true);
    try {
      const rows = await api('/api/condition-reports?listingId=' + encodeURIComponent(id));
      setHistoryReports(rows || []);
    } catch {
      setHistoryReports([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    loadReports();
    api('/api/listings')
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : (rows?.items || []);
        setAllListings(list && list.length ? list : (listings || []));
      })
      .catch(() => setAllListings(listings || []));
    api('/api/tenant/enquiries')
      .then((rows) => {
        const accepted = (rows || []).filter((e) => e.status === 'accepted' && e.listingId);
        setRented(accepted);
      })
      .catch(() => setRented([]))
      .finally(() => setRentedLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Default the add-form property to one the tenant rents (or the requested listing). */
  useEffect(() => {
    if (!rentedOptions.length) return;
    if (listingId && rentedOptions.some((r) => String(r.listingId) === String(listingId))) return;
    const wanted = wantListing && rentedOptions.find((r) => String(r.listingId) === String(wantListing));
    setListingId(String((wanted || rentedOptions[0]).listingId));
  }, [rentedOptions, listingId, wantListing]);

  /* Default the history property to the requested listing, else the first one with reports. */
  useEffect(() => {
    if (!historyOptions.length) return;
    if (historyId && historyOptions.some((l) => String(l.id) === String(historyId))) return;
    const wanted = wantListing && historyOptions.find((l) => String(l.id) === String(wantListing));
    setHistoryId(String((wanted || (wantListing ? historyOptions[0] : historyOptions[0])).id));
  }, [historyOptions, historyId, wantListing]);

  useEffect(() => {
    if (historyId) loadHistory(historyId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyId]);

  const openPicker = (useCamera) => {
    const inp = mediaRef.current;
    if (!inp) return;
    if (useCamera) inp.setAttribute('capture', 'environment');
    else inp.removeAttribute('capture');
    inp.click();
  };

  const handleMedia = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setFilesMsg('Uploading ' + files.length + ' file(s)…');
    let failed = 0;
    const nextEvidence = [...evidence];
    const nextPreviews = [...previews];
    for (const file of files) {
      if (nextEvidence.length >= 10) { showToast('Max 10 files per report'); break; }
      if (file.size > 26214400) { showToast(file.name + ' exceeds 25 MB limit'); failed++; continue; }
      try {
        const saved = await uploadEvidence(file);
        nextEvidence.push(saved);
        nextPreviews.push({ url: URL.createObjectURL(file), isVideo: file.type.startsWith('video/') });
        setEvidence([...nextEvidence]);
        setPreviews([...nextPreviews]);
      } catch (err) {
        showToast('Upload failed: ' + err.message);
        failed++;
      }
    }
    setFilesMsg(`${nextEvidence.length} file(s) ready · ${failed > 0 ? failed + ' failed' : 'all uploaded'}`);
  };

  const submit = async () => {
    if (!listingId) { setMsg({ text: 'Select a home you rent first.', color: 'var(--err)' }); return; }
    if (!area.trim()) { setMsg({ text: 'Add the room or area you are reporting.', color: 'var(--err)' }); return; }
    if (!description.trim()) { setMsg({ text: 'Describe what you observed.', color: 'var(--err)' }); return; }
    if (!consent) { setMsg({ text: 'Please confirm the report is accurate.', color: 'var(--err)' }); return; }
    setMsg({ text: 'Saving report…', color: 'var(--muted)' });
    try {
      await api('/api/condition-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId: +listingId, reportType, area: area.trim(), description: description.trim(), evidence, consent: true }),
      });
      setEvidence([]);
      setPreviews([]);
      setFilesMsg('No files attached yet.');
      setArea('');
      setDescription('');
      setConsent(false);
      setMsg({ text: 'Condition report saved with server receipt time.', color: 'var(--ok)' });
      showToast('Condition report saved');
      loadReports();
      if (String(historyId) === String(listingId)) loadHistory(historyId);
    } catch (e) {
      setMsg({ text: e.message, color: 'var(--err)' });
    }
  };

  const removeReport = async (id) => {
    if (!window.confirm('Delete this report and its uploaded evidence?')) return;
    try {
      await api('/api/condition-reports/' + id, { method: 'DELETE' });
      setReports((prev) => prev.filter((r) => r.id !== id));
      setHistoryReports((prev) => prev.filter((r) => r.id !== id));
      showToast('Report deleted');
    } catch (e) {
      showToast(e.message);
    }
  };

  const renderEvidence = (r) => (
    (r.evidence || []).length > 0 && (
      <div style={{ marginTop: 8, fontSize: 12 }}>
        {r.evidence.map((x, i) => (
          x.url
            ? <a key={i} href={x.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--sage)', marginRight: 8 }}>📎 {x.filename}</a>
            : <span key={i} style={{ marginRight: 8 }}>{x.filename}</span>
        ))}
      </div>
    )
  );

  return (
    <div id="view-condition" className="view active">
      <div className="ll-hdr tab-hdr">
        <div className="hdr-inner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div className="tab-ey" style={{ color: 'var(--gold)' }}>Private evidence</div>
            <div className="tab-ttl" style={{ color: 'var(--cream)' }}>Property<br /><strong>condition report</strong></div>
          </div>
          <button
            type="button" className="hdr-capsule" onClick={() => { if (window.history.state?.idx > 0) navigate(-1); else navigate(isLandlord ? '/landlord/workspace' : '/workspace'); }}
          >← Home</button>
        </div>
      </div>

      <div style={{ padding: '14px 16px' }}>
        <div className="agree-disc">Evidence is private to the report parties. The server records receipt time and a file hash; neither proves when a photo was taken or who caused an issue.</div>

        <div className="sec-hdr"><span className="sec-title">Add a report</span></div>
        {rentedLoading ? (
          <div className="sp-empty">Checking your rented homes…</div>
        ) : !rentedOptions.length ? (
          <div className="section-box cr-lock">
            <div className="cr-lock-ico">🔒</div>
            <div className="cr-lock-ttl">Add a report for a home you rent</div>
            <p className="cr-lock-sub">
              {isLandlord
                ? 'Condition reports are added by tenants for the home they rent. You can still view any property’s history below.'
                : 'You can add a condition report only for your own rented property. Once a landlord accepts your enquiry for a home, it appears here.'}
            </p>
            {!isLandlord && (
              <button
                type="button" className="btn-primary"
                style={{ marginTop: 12 }}
                onClick={() => navigate('/discover')}
              >
                Browse homes
              </button>
            )}
          </div>
        ) : (
          <div className="section-box">
            <div className="f-group">
              <div className="f-label">Your rented home</div>
              <select className="f-input" id="cr-listing" value={listingId} onChange={(e) => setListingId(e.target.value)}>
                {rentedOptions.map((r) => (
                  <option key={r.listingId} value={r.listingId}>
                    {r.listingTitle}{r.listingLocality ? ` · ${r.listingLocality}` : ''}
                  </option>
                ))}
              </select>
            </div>
            {rentedListing && <div className="cr-lease-note">🔑 {rentedListing.listingTitle} · rental accepted by the landlord</div>}
            <div className="f-group">
              <div className="f-label">Report type</div>
              <select className="f-input" id="cr-type" value={reportType} onChange={(e) => setReportType(e.target.value)}>
                <option value="move_in">Move-in condition</option>
                <option value="maintenance">Maintenance issue</option>
                <option value="move_out">Move-out condition</option>
              </select>
            </div>
            <div className="f-group">
              <div className="f-label">Room or area</div>
              <input className="f-input" id="cr-area" maxLength={160} placeholder="e.g. Kitchen ceiling" value={area} onChange={(e) => setArea(e.target.value)} />
            </div>
            <div className="f-group">
              <div className="f-label">What did you observe?</div>
              <textarea className="f-input" id="cr-description" rows={4} maxLength={5000} placeholder="Describe visible condition, date and any action needed." value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="f-group">
              <div className="f-label">Evidence (photos &amp; videos)</div>
              <input ref={mediaRef} type="file" accept="image/*,video/*" multiple style={{ display: 'none' }} onChange={handleMedia} />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <button type="button" className="btn-ghost" onClick={() => openPicker(true)}>📷 Take Photo / Video</button>
                <button type="button" className="btn-ghost" onClick={() => openPicker(false)}>📁 Choose from Gallery</button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{filesMsg}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                {previews.map((p, i) => (
                  <div key={i} style={{ position: 'relative', width: 72, height: 72, borderRadius: 8, overflow: 'hidden', border: '1.5px solid var(--cream2)', background: '#000' }}>
                    {p.isVideo
                      ? <><video src={p.url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline /><div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>▶️</div></>
                      : <img src={p.url} alt="Evidence preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                  </div>
                ))}
              </div>
            </div>
            <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 12, lineHeight: 1.5, color: 'var(--ink2)' }}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
              <span>I confirm this report is accurate to the best of my knowledge, I have permission to upload these files, and I understand they become part of this property's condition history and may be shared with the owner and future tenants.</span>
            </label>
            <button type="button" className="btn-primary" style={{ marginTop: 14 }} onClick={submit}>Save condition report</button>
            <p style={{ fontSize: 12, marginTop: 8, color: msg.color }}>{msg.text}</p>
          </div>
        )}

        <div className="sec-hdr"><span className="sec-title">Property condition history</span></div>
        <div className="section-box" style={{ marginBottom: 10 }}>
          <div className="f-label" style={{ marginBottom: 6 }}>See previous reports for any property</div>
          <select className="f-input" id="cr-history-listing" value={historyId} onChange={(e) => setHistoryId(e.target.value)}>
            {!historyOptions.length && <option value="">No properties available yet</option>}
            {historyOptions.map((l) => (
              <option key={l.id} value={l.id}>{l.title} · {l.locality}</option>
            ))}
          </select>
          <div className="cr-hist-sub">
            {historyListing
              ? `Condition records for ${historyListing.title}${historyListing.locality ? ', ' + historyListing.locality : ''}`
              : 'Pick a property to view its reports.'}
          </div>
        </div>
        <div id="cr-history-list">
          {historyLoading ? <div className="sp-empty">Loading history…</div>
            : !historyId ? <div className="sp-empty">Select a property to see its condition history.</div>
            : !historyReports.length ? <div className="sp-empty">No condition reports recorded for this property yet.</div>
              : historyReports.map((r) => (
                <div className="section-box cr-hist-card" style={{ marginBottom: 10 }} key={r.id}>
                  <div className="cr-hist-top">
                    <div className="cr-hist-ttl">{REPORT_ICON[r.report_type] || '📋'} {REPORT_LABEL[r.report_type] || String(r.report_type).replace('_', ' ')}</div>
                    <span className="cr-hist-date">{reportDate(r.created_at)}</span>
                  </div>
                  <div className="cr-hist-area">{r.area}</div>
                  <div className="cr-hist-desc">{r.description}</div>
                  <div className="cr-hist-by">
                    {r.submitted_by === user?.id ? 'Submitted by you' : r.submitted_by ? 'Tenant report' : 'Recorded during handover'}
                  </div>
                  {renderEvidence(r)}
                  {r.submitted_by === user?.id && (
                    <button type="button" className="btn-ghost" style={{ marginTop: 10, padding: '7px 10px', fontSize: 11 }} onClick={() => removeReport(r.id)}>Delete my report</button>
                  )}
                </div>
              ))}
        </div>

        <div className="sec-hdr"><span className="sec-title">My reports</span></div>
        <div>
          {reportsLoading ? <div className="sp-empty">Loading reports…</div>
            : !reports.length ? <div className="sp-empty">No condition reports saved yet.</div>
              : reports.map((r) => (
                <div className="section-box" style={{ marginBottom: 10 }} key={r.id}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{REPORT_ICON[r.report_type] || '📋'} {REPORT_LABEL[r.report_type] || String(r.report_type).replace('_', ' ')} · {r.area}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', margin: '4px 0' }}>Received {new Date(r.created_at).toLocaleString('en-IN')}</div>
                  <div style={{ fontSize: 12.5, lineHeight: 1.5 }}>{r.description}</div>
                  {renderEvidence(r)}
                  {r.submitted_by === user?.id && (
                    <button type="button" className="btn-ghost" style={{ marginTop: 10, padding: '7px 10px', fontSize: 11 }} onClick={() => removeReport(r.id)}>Delete my report</button>
                  )}
                </div>
              ))}
        </div>
      </div>
    </div>
  );
}
