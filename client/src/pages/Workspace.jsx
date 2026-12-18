import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { api } from '../lib/api.js';
import { sb } from '../lib/supabase.js';
import { Modal } from '../components/ui.jsx';
import PhotoViewer from '../components/PhotoViewer.jsx';
import { inr } from '../lib/format.js';

const NOTICE_TYPES = [
  { value: 'tenant_vacate', label: 'Tenant notice to vacate' },
  { value: 'landlord_vacate', label: 'Landlord notice to vacate' },
  { value: 'maintenance', label: 'Maintenance request' },
  { value: 'rent_reminder', label: 'Rent reminder' },
  { value: 'other', label: 'Other notice' },
];

const REPORT_LABELS = { move_in: 'Move-in condition', move_out: 'Move-out condition', maintenance: 'Maintenance issue' };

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
  if (error) throw new Error(error.message || 'Upload failed');
  return { path: sign.path, filename: sign.filename, mime: sign.mime, bytes: file.size, sha256 };
}

function fmtTime(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
}

function MediaItem({ item, className = 'ws-media', onOpenImage }) {
  if (!item || !item.url) {
    return <span className="ws-file">{item?.filename || 'File not available'}</span>;
  }
  const mime = item.mime || '';
  if (mime.startsWith('video/')) {
    return <video className={className} src={item.url} controls playsInline preload="metadata" />;
  }
  if (mime.startsWith('image/')) {
    if (onOpenImage) {
      return (
        <button
          type="button"
          onClick={() => onOpenImage(item.url, item.filename || 'Attachment')}
          style={{ border: 'none', background: 'none', padding: 0, cursor: 'zoom-in', display: 'block' }}
          aria-label="View full screen image"
        >
          <img className={className} src={item.url} alt={item.filename || 'Attachment'} loading="lazy" />
        </button>
      );
    }
    return (
      <a href={item.url} target="_blank" rel="noopener noreferrer">
        <img className={className} src={item.url} alt={item.filename || 'Attachment'} loading="lazy" />
      </a>
    );
  }
  return <a className="ws-file" href={item.url} target="_blank" rel="noopener noreferrer">📎 {item.filename || 'Open file'}</a>;
}

function todayLabel() {
  return new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

function morningDate() {
  return new Date().toISOString().slice(0, 10);
}

function composeNotice({ type, fromName, toName, property, noticePeriod, vacateDate, details }) {
  const label = NOTICE_TYPES.find((n) => n.value === type)?.label || 'Notice';
  let body;
  if (type === 'tenant_vacate') {
    body = `I/We give written notice that I/We will vacate the property. Notice period: ${noticePeriod}.${vacateDate ? ` Planned date of vacating: ${vacateDate}.` : ''} Please arrange a joint move-out inspection and handover.`;
  } else if (type === 'landlord_vacate') {
    body = `This is written notice that you are required to vacate the property. Notice period: ${noticePeriod}.${vacateDate ? ` Planned date of vacating: ${vacateDate}.` : ''} Please arrange a joint move-out inspection and handover.`;
  } else if (type === 'maintenance') {
    body = 'I/We request maintenance work at the property. Please review the details and confirm a date for inspection or repair.';
  } else if (type === 'rent_reminder') {
    body = 'This is a reminder about the rent due for the property. Please confirm the payment date or share the payment details.';
  } else {
    body = 'Please see the notice details below.';
  }
  return `${label.toUpperCase()}\nDate: ${todayLabel()}\nFrom: ${fromName || '—'}\nTo: ${toName || '—'}\nProperty: ${property || '—'}\n\n${body}${details.trim() ? `\n\nDetails: ${details.trim()}` : ''}\n\nThis notice was drafted and shared through Nivasa. It records communication between the parties and is not legal advice. Serve a separate signed notice as required by your agreement and local law.`;
}

function printText(title, text) {
  const win = window.open('', '_blank');
  if (!win) return;
  win.document.write(`<!DOCTYPE html><html><head><title>${title}</title><style>body{font-family:Georgia,serif;max-width:760px;margin:40px auto;padding:0 20px;font-size:14px;line-height:1.8;color:#222;white-space:pre-wrap}</style></head><body>${text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</body></html>`);
  win.document.close();
  setTimeout(() => win.print(), 400);
}

export default function Workspace() {
  const { user, workspaceTick, showToast } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isLandlord = pathname.startsWith('/landlord');
  const role = isLandlord ? 'landlord' : 'tenant';

  const [threads, setThreads] = useState([]);
  const [llListings, setLlListings] = useState([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [propId, setPropId] = useState('');
  const [threadId, setThreadId] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [err, setErr] = useState('');

  const [text, setText] = useState('');
  const [pendingMedia, setPendingMedia] = useState([]);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const endRef = useRef(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [postingNotice, setPostingNotice] = useState(false);
  const [viewer, setViewer] = useState(null);
  const prevThreadRef = useRef(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const loadOverview = useCallback(async () => {
    try {
      const d = await api('/api/workspace?mode=' + role);
      setThreads(d.threads || []);
      setLlListings(d.listings || []);
      setErr('');
    } catch (e) {
      setErr(e.message);
    } finally {
      setOverviewLoading(false);
    }
  }, [role]);

  useEffect(() => { loadOverview(); }, [loadOverview, workspaceTick]);

  useEffect(() => {
    if (role === 'landlord') {
      setPropId((prev) => {
        if (prev && llListings.some((l) => String(l.id) === String(prev))) return prev;
        const withThread = threads.find((t) => llListings.some((l) => String(l.id) === String(t.listingId)));
        return String((withThread && withThread.listingId) || (llListings[0] && llListings[0].id) || '');
      });
    } else {
      setThreadId((prev) => (prev && threads.some((t) => t.id === prev) ? prev : (threads[0]?.id || '')));
    }
  }, [role, llListings, threads]);

  const propThreads = useMemo(
    () => (role === 'landlord' ? threads.filter((t) => String(t.listingId) === String(propId)) : threads),
    [role, threads, propId],
  );

  useEffect(() => {
    if (role !== 'landlord') return;
    if (!propThreads.length) { setThreadId(''); return; }
    if (!propThreads.some((t) => t.id === threadId)) setThreadId(propThreads[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, propId, threads]);

  const selectedThread = role === 'landlord'
    ? (propThreads.find((t) => t.id === threadId) || propThreads[0] || null)
    : (threads.find((t) => t.id === threadId) || null);

  const loadDetail = useCallback(async (id, silent = false) => {
    if (!id) { setDetail(null); return; }
    if (!silent) setDetailLoading(true);
    try {
      const d = await api('/api/workspace/' + id);
      setDetail(d);
      setErr('');
    } catch (e) {
      if (!silent) setErr(e.message);
    } finally {
      if (!silent) setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = selectedThread?.id;
    const isSame = id && prevThreadRef.current === id;
    prevThreadRef.current = id || null;
    loadDetail(id, Boolean(isSame));
  }, [selectedThread?.id, workspaceTick, loadDetail]);

  useEffect(() => {
    if (detail?.thread?.id) {
      endRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [detail?.messages?.length, detail?.thread?.id]);

  /* Refresh silently when the app comes back to the screen. */
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      loadOverview();
      if (selectedThread?.id) loadDetail(selectedThread.id, true);
    };
    const poll = setInterval(wake, 25000);
    document.addEventListener('visibilitychange', wake);
    return () => { clearInterval(poll); document.removeEventListener('visibilitychange', wake); };
  }, [loadOverview, loadDetail, selectedThread?.id]);

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setUploading(true);
    const next = [...pendingMedia];
    for (const file of files) {
      if (next.length >= 6) { showToast('Max 6 files per message'); break; }
      try {
        const saved = await uploadEvidence(file);
        next.push({ ...saved, previewUrl: URL.createObjectURL(file), isVideo: file.type.startsWith('video/') });
        setPendingMedia([...next]);
      } catch (err2) {
        showToast('Upload failed: ' + err2.message);
      }
    }
    setUploading(false);
  };

  const send = async () => {
    if (!detail || sending) return;
    const body = text.trim();
    if (!body && !pendingMedia.length) return;
    setSending(true);
    try {
      await api('/api/workspace/' + detail.thread.id + '/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: body,
          media: pendingMedia.map((m) => ({ path: m.path, filename: m.filename, mime: m.mime, bytes: m.bytes, sha256: m.sha256 })),
        }),
      });
      setText('');
      setPendingMedia([]);
      await loadDetail(detail.thread.id);
      loadOverview();
    } catch (e) {
      showToast('Could not send: ' + e.message);
    } finally {
      setSending(false);
    }
  };

  const openNotice = (type = role === 'landlord' ? 'landlord_vacate' : 'tenant_vacate') => {
    if (!detail) return;
    setNotice({
      type,
      noticePeriod: '1 month',
      vacateDate: morningDate(),
      details: '',
    });
    setNoticeOpen(true);
  };

  const composedNotice = notice && detail
    ? composeNotice({
      type: notice.type,
      fromName: user?.name || (role === 'landlord' ? 'Landlord' : 'Tenant'),
      toName: detail.counterpartName,
      property: `${detail.listing.title}${detail.listing.locality ? ` (${detail.listing.locality})` : ''}`,
      noticePeriod: notice.noticePeriod,
      vacateDate: (notice.type === 'tenant_vacate' || notice.type === 'landlord_vacate') ? notice.vacateDate : '',
      details: notice.details || '',
    })
    : '';

  const postNotice = async () => {
    if (!detail || postingNotice) return;
    if (!notice.details.trim() && notice.type === 'other') { showToast('Add notice details first'); return; }
    setPostingNotice(true);
    try {
      await api('/api/workspace/' + detail.thread.id + '/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noticeType: notice.type, noticeText: composedNotice }),
      });
      setNoticeOpen(false);
      showToast('📄 Notice shared in the workspace');
      await loadDetail(detail.thread.id);
      loadOverview();
    } catch (e) {
      showToast('Could not share notice: ' + e.message);
    } finally {
      setPostingNotice(false);
    }
  };

  const openCondition = () => {
    if (!detail) return;
    navigate('/condition?listing=' + detail.listing.id);
  };

  /* Free WhatsApp: opens WhatsApp with a ready message for the other person. */
  const waCounterpart = () => {
    if (!detail?.counterpartPhone) { showToast('Phone not listed'); return; }
    let d = String(detail.counterpartPhone).replace(/\D/g, '');
    if (d.length === 10) d = '91' + d;
    const msg = encodeURIComponent(`Hi ${detail.counterpartName}, about "${detail.listing.title}" on Nivasa.`);
    window.open('https://wa.me/' + d + '?text=' + msg, '_blank');
  };

  const selectedProp = role === 'landlord' ? llListings.find((l) => String(l.id) === String(propId)) : null;

  return (
    <div id="view-workspace" className="view active">
      <div className={isLandlord ? 'll-hdr tab-hdr' : 'home-hdr tab-hdr'} style={{ paddingBottom: 20 }}>
        <div className="hdr-inner">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <button type="button" className="hdr-home-btn" onClick={() => navigate(isLandlord ? '/landlord' : '/discover')} aria-label="Go to Home" title="Home" style={{ marginTop: 2 }}>
              <svg width="16" height="16" viewBox="0 0 36 36" fill="none"><path d="M8 17.5 18 9l10 8.5V28h-6v-6h-8v6H8z" fill="#F5EFE6" /></svg>
            </button>
            <div>
              <div className="tab-ey" style={isLandlord ? { color: 'var(--gold)' } : undefined}>Tenant &amp; landlord</div>
              <div className="tab-ttl" style={{ color: 'var(--cream)' }}><strong>Property workspace</strong></div>
            </div>
          </div>
          <div style={{ fontSize: 12.5, color: 'rgba(245,239,230,.78)', marginTop: 8, lineHeight: 1.5 }}>
            Chat, share photos of changes or repairs, condition reports and notices — all in one place for each property.
          </div>
        </div>
      </div>

      <div className="ws-wrap">
        {err ? <div className="agree-disc" style={{ margin: '0 0 12px' }}>{err}</div> : null}

        {role === 'landlord' ? (
          !llListings.length && !overviewLoading ? (
            <div className="ws-empty">
              <div style={{ fontSize: 38, marginBottom: 8 }}>🏠</div>
              <div className="ws-empty-ttl">No properties yet</div>
              <p className="ws-empty-sub">Add a listing to start a workspace for it.</p>
              <button type="button" className="btn-primary" style={{ marginTop: 14 }} onClick={() => navigate('/landlord/add')}>＋ Add a listing</button>
            </div>
          ) : (
            <div className="ws-select-row">
              <div className="f-group" style={{ marginBottom: 10 }}>
                <div className="f-label">Your property</div>
                <select className="f-input" value={propId} onChange={(e) => { setPropId(e.target.value); setThreadId(''); }}>
                  {llListings.map((l) => <option key={l.id} value={l.id}>{l.title} · {l.locality}</option>)}
                </select>
              </div>
              {propThreads.length > 1 && (
                <div className="f-group" style={{ marginBottom: 10 }}>
                  <div className="f-label">Tenant</div>
                  <select className="f-input" value={selectedThread?.id || ''} onChange={(e) => setThreadId(e.target.value)}>
                    {propThreads.map((t) => <option key={t.id} value={t.id}>{t.counterpartName}</option>)}
                  </select>
                </div>
              )}
            </div>
          )
        ) : (
          threads.length > 1 ? (
            <div className="ws-select-row">
              <div className="f-group" style={{ marginBottom: 10 }}>
                <div className="f-label">Conversation</div>
                <select className="f-input" value={threadId} onChange={(e) => setThreadId(e.target.value)}>
                  {threads.map((t) => <option key={t.id} value={t.id}>{t.listingTitle} · {t.counterpartName}</option>)}
                </select>
              </div>
            </div>
          ) : null
        )}

        {overviewLoading ? (
          <div className="sp-empty">Loading workspace…</div>
        ) : !selectedThread && role === 'landlord' && llListings.length ? (
          <div className="ws-empty">
            <div style={{ fontSize: 38, marginBottom: 8 }}>💬</div>
            <div className="ws-empty-ttl">No tenant conversation yet</div>
            <p className="ws-empty-sub">
              {selectedProp ? `${selectedProp.title} · ${selectedProp.locality}` : 'This property'} has no enquiries yet. When a tenant sends an enquiry, the chat opens here.
            </p>
            <button type="button" className="btn-ghost" style={{ marginTop: 14 }} onClick={openCondition}>📷 Open condition reports</button>
          </div>
        ) : !selectedThread && role === 'tenant' ? (
          <div className="ws-empty">
            <div style={{ fontSize: 38, marginBottom: 8 }}>💬</div>
            <div className="ws-empty-ttl">No conversations yet</div>
            <p className="ws-empty-sub">Send an enquiry on any home. Your chat with the owner, condition reports and notices will appear here.</p>
            <button type="button" className="btn-primary" style={{ marginTop: 14 }} onClick={() => navigate('/discover')}>Find a home</button>
          </div>
        ) : detailLoading && !detail ? (
          <div className="sp-empty">Loading conversation…</div>
        ) : detail ? (
          <>
            <div className="ws-desk-layout">
              <div className="ws-card">
              <div className="ws-thread-hdr">
                <div style={{ minWidth: 0 }}>
                  <div className="ws-thread-name">{detail.listing.title}</div>
                  <div className="ws-thread-sub">
                    📍 {detail.listing.locality} · {role === 'landlord' ? `Tenant: ${detail.counterpartName}` : `Owner: ${detail.counterpartName}`}
                  </div>
                </div>
                <span className="ws-live">● live</span>
              </div>

              <div className="ws-quick">
                <button type="button" className="ws-quick-btn" onClick={() => fileRef.current?.click()}>🖼 Photo / video</button>
                <button type="button" className="ws-quick-btn" onClick={openCondition}>📷 Condition report</button>
                <button type="button" className="ws-quick-btn" onClick={() => openNotice()}>📄 Draft notice</button>
                {detail.counterpartPhone ? (
                  <button type="button" className="ws-quick-btn" onClick={waCounterpart}>💬 WhatsApp</button>
                ) : null}
              </div>

              <div className="ws-msgs">
                {!detail.messages.length ? (
                  <div className="ws-empty" style={{ padding: '20px 8px' }}>
                    <div className="ws-empty-sub">No messages yet. Say hello or share a photo of the property.</div>
                  </div>
                ) : detail.messages.map((m) => {
                  const mine = m.senderId === user?.id;
                  return (
                    <div className={'ws-msg' + (mine ? ' mine' : '')} key={m.id}>
                      <div className="ws-msg-meta">
                        {mine ? 'You' : detail.counterpartName} · {fmtTime(m.createdAt)}
                      </div>
                      {m.kind === 'condition' ? (
                        <div className="ws-special">
                          <div style={{ fontWeight: 700, marginBottom: 4 }}>📷 Condition report linked</div>
                          <div style={{ fontSize: 12.5 }}>{m.body}</div>
                          <button type="button" className="ws-link-btn" onClick={() => document.getElementById('ws-history')?.scrollIntoView({ behavior: 'smooth' })}>Open property history ↓</button>
                        </div>
                      ) : m.kind === 'notice' ? (
                        <div className="ws-special">
                          <div style={{ fontWeight: 700, marginBottom: 4 }}>📄 Notice shared</div>
                          <div className="ws-notice-text">{m.body}</div>
                          <button type="button" className="ws-link-btn" onClick={() => printText('Notice — Nivasa', m.body)}>🖨 Print / Save PDF</button>
                        </div>
                      ) : (
                        <>
                          {m.body ? <div className="ws-msg-body">{m.body}</div> : null}
                          {m.media?.length ? (
                            <div className="ws-msg-media">
                              {m.media.map((item, i) => (
                                <MediaItem
                                  key={i}
                                  item={item}
                                  onOpenImage={(url, title) => setViewer({ photos: [url], title })}
                                />
                              ))}
                            </div>
                          ) : null}
                          <div className="ws-terms-inline">Shared for this property's condition history — visible to the owner and future tenants.</div>
                        </>
                      )}
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              {pendingMedia.length > 0 && (
                <div className="ws-pending">
                  {pendingMedia.map((p, i) => (
                    <div className="ws-pending-item" key={i}>
                      {p.isVideo
                        ? <video src={p.previewUrl} muted playsInline />
                        : <img src={p.previewUrl} alt={p.filename} />}
                      <button
                        type="button" className="ws-pending-x" aria-label="Remove attachment"
                        onClick={() => setPendingMedia((prev) => prev.filter((_, j) => j !== i))}
                      >✕</button>
                    </div>
                  ))}
                </div>
              )}

              <div className="ws-composer">
                <input ref={fileRef} type="file" accept="image/*,video/*" multiple style={{ display: 'none' }} onChange={handleFiles} />
                <button type="button" className="ws-attach" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="Attach photo or video">
                  {uploading ? '…' : '📎'}
                </button>
                <textarea
                  className="ws-textarea" rows={1} maxLength={4000}
                  placeholder="Message about this property…"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                />
                <button type="button" className="ws-send" onClick={send} disabled={sending || uploading || (!text.trim() && !pendingMedia.length)}>
                  {sending ? '…' : 'Send'}
                </button>
              </div>
            </div>

            <div id="ws-history" className="ws-history">
              <div className="sec-hdr" style={{ padding: '14px 2px 8px' }}>
                <span className="sec-title">Property history &amp; condition reports</span>
                <span className="sec-link" onClick={openCondition}>＋ New report</span>
              </div>

              {!detail.reports.length ? (
                <div className="ws-card" style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 13, padding: 20 }}>
                  No condition reports yet. Create a move-in, maintenance or move-out report and it will link here.
                </div>
              ) : detail.reports.map((r) => {
                const label = r.earlierListing
                  ? 'Earlier listing record'
                  : r.mine
                    ? 'Your report'
                    : r.submittedByOwner
                      ? 'Owner report'
                      : 'Previous tenant record';
                return (
                  <div className="ws-report" key={r.id}>
                    <div className="ws-report-hdr">
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{REPORT_LABELS[r.reportType] || r.reportType} · {r.area}</div>
                      <span className="ws-badge">{label}</span>
                    </div>
                    <div className="ws-report-meta">Received {fmtTime(r.createdAt)}</div>
                    <div className="ws-report-desc">{r.description}</div>
                    {r.evidence?.length > 0 && (
                      <div className="ws-evidence">
                        {r.evidence.map((item, i) => (
                          <MediaItem
                            key={i}
                            item={item}
                            onOpenImage={(url, title) => setViewer({ photos: [url], title })}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="ws-note">
                🔒 Condition reports, photos and videos form this property's condition history and may be shared with the current owner and future tenants of this property. Do not upload ID proofs, bank details or other sensitive personal data. Chats are visible only to the tenant and owner.
              </div>
            </div>
            </div>
          </>
        ) : (
          <div className="sp-empty">Select a conversation to start.</div>
        )}
      </div>

      {noticeOpen && notice && detail && (
        <Modal onClose={() => setNoticeOpen(false)}>
          <div className="modal-ttl">📄 Draft a notice</div>
          <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5, marginBottom: 12 }}>
            Write a notice, review the preview, then share it in this workspace. You can also print or save it as PDF.
          </p>
          <div className="f-group">
            <div className="f-label">Notice type</div>
            <select className="f-input" value={notice.type} onChange={(e) => setNotice((n) => ({ ...n, type: e.target.value }))}>
              {NOTICE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          {(notice.type === 'tenant_vacate' || notice.type === 'landlord_vacate') && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
              <div className="f-group">
                <div className="f-label">Notice period</div>
                <select className="f-input" value={notice.noticePeriod} onChange={(e) => setNotice((n) => ({ ...n, noticePeriod: e.target.value }))}>
                  <option>15 days</option><option>1 month</option><option>2 months</option><option>3 months</option>
                </select>
              </div>
              <div className="f-group">
                <div className="f-label">Planned vacating date</div>
                <input className="f-input" type="date" value={notice.vacateDate} onChange={(e) => setNotice((n) => ({ ...n, vacateDate: e.target.value }))} />
              </div>
            </div>
          )}
          <div className="f-group">
            <div className="f-label">Details (optional)</div>
            <textarea
              className="f-input" rows={3} maxLength={2000}
              placeholder="Add dates, amounts, rooms or repair details…"
              value={notice.details}
              onChange={(e) => setNotice((n) => ({ ...n, details: e.target.value }))}
            />
          </div>
          <div className="f-label">Preview</div>
          <div className="ws-notice-preview">{composedNotice}</div>
          <button type="button" className="btn-primary" style={{ marginTop: 12 }} onClick={postNotice} disabled={postingNotice}>
            {postingNotice ? 'Sharing…' : 'Share notice in workspace'}
          </button>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={() => printText('Notice — Nivasa', composedNotice)}>🖨 Print / PDF</button>
            <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={() => setNoticeOpen(false)}>Cancel</button>
          </div>
        </Modal>
      )}
      <PhotoViewer
        photos={viewer?.photos || []}
        index={viewer ? 0 : null}
        title={viewer?.title || ''}
        onClose={() => setViewer(null)}
      />
    </div>
  );
}
