import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { apij } from '../lib/api.js';
import { inr, TI, PHONE_RE, digits } from '../lib/format.js';
import { DigiLocker, Modal, Photo } from './ui.jsx';

export default function EnquiryModal() {
  const { id } = useParams();
  const numId = Number(id);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, known, ensureListing, showToast, refreshMyEnquiries } = useApp();
  const listing = known.get(numId);
  const isOwnListing = !!user && listing?.ownerId != null && String(listing.ownerId) === String(user.id);

  const [digi, setDigi] = useState(true);
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: digits(user?.phone || '').slice(-10),
    message: '',
  });
  const [fieldErr, setFieldErr] = useState({});
  const [sendErr, setSendErr] = useState('');
  const [sending, setSending] = useState(false);
  const [sentPhone, setSentPhone] = useState(null);

  useEffect(() => {
    if (!listing) ensureListing(numId);
  }, [numId, listing, ensureListing]);

  const close = () => {
    if (location.state?.backgroundLocation) navigate(-1);
    else navigate(`/property/${numId}`, { replace: true, state: location.state?.from ? { from: location.state.from } : undefined });
  };

  const submit = async () => {
    if (isOwnListing) { setSendErr('This is your own listing. You cannot enquire about it.'); return; }
    const errs = {};
    const name = form.name.trim();
    const phone = form.phone.replace(/\s/g, '');
    if (!name || name.length < 2) errs.name = 'Please enter your full name (at least 2 characters).';
    if (!phone) errs.phone = 'Phone number is required so the landlord can reach you.';
    else if (!PHONE_RE.test(phone)) errs.phone = 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
    setFieldErr(errs);
    if (Object.keys(errs).length) {
      setSendErr(Object.values(errs).join(' '));
      return;
    }
    setSendErr('');
    setSending(true);
    try {
      await apij('/api/enquiry', { listingId: numId, name, phone: '+91' + phone, message: form.message.trim() });
      setSentPhone(phone);
      refreshMyEnquiries();
      if (navigator.vibrate) { try { navigator.vibrate([50, 30, 50]); } catch { /* ignore */ } }
      showToast('📬 Enquiry sent to landlord!');
    } catch (e) {
      setSendErr('Could not send enquiry: ' + e.message);
    } finally {
      setSending(false);
    }
  };

  const waOwner = () => {
    if (!listing?.ownerPhone) { showToast('Phone not listed'); return; }
    const msg = encodeURIComponent(`Hi, I'm interested in "${listing.title}" on Nivasa at ${inr(listing.rent)}/mo.`);
    window.open('https://wa.me/' + listing.ownerPhone.replace(/\D/g, '') + '?text=' + msg, '_blank');
  };

  const photo = listing?.photoUrls && listing.photoUrls[0];

  return (
    <>
      <DigiLocker open={digi} onDone={() => setDigi(false)} />
      <Modal onClose={close}>
        <div style={{ width: 34, height: 4, background: 'var(--parchment)', borderRadius: 2, margin: '0 auto 16px' }} />
        {isOwnListing ? (
          <div style={{ textAlign: 'center', padding: '16px 0' }}>
            <div style={{ fontSize: 48, marginBottom: 10 }}>🏠</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 21, color: 'var(--forest)', marginBottom: 8 }}>This is your listing</div>
            <p style={{ fontSize: 13.5, color: 'var(--muted)', lineHeight: 1.6 }}>
              You cannot send an enquiry for a home you own. Switch to another account to enquire.
            </p>
            <button type="button" className="btn-primary" style={{ marginTop: 18 }} onClick={close}>Close</button>
          </div>
        ) : sentPhone ? (
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <div style={{ fontSize: 52, marginBottom: 12 }}>🎉</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 21, color: 'var(--forest)', marginBottom: 8 }}>Enquiry sent!</div>
            <p style={{ fontSize: 13.5, color: 'var(--muted)', lineHeight: 1.6 }}>
              The owner of <strong>{listing ? listing.title : 'this property'}</strong> will receive your contact details and reach out within 24 hours.
            </p>
            <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>Your phone: +91 {sentPhone}</p>
            <button type="button" className="btn-primary" style={{ marginTop: 18 }} onClick={close}>Done ✔</button>
            <button type="button" className="btn-ghost" style={{ marginTop: 8 }} onClick={() => navigate('/workspace')}>💬 Open property workspace</button>
            {listing?.ownerPhone ? (
              <button type="button" className="btn-ghost" style={{ marginTop: 8 }} onClick={() => { waOwner(); close(); }}>💬 Also message on WhatsApp</button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="modal-ttl">📬 Send enquiry</div>
            {listing && (
              <div className="enq-prev">
                <div className="enq-prev-ico">{TI[listing.type] || '🏠'}{photo ? <Photo src={photo} alt={listing.title} /> : null}</div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{listing.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{listing.locality} · {inr(listing.rent)}/mo</div>
                </div>
              </div>
            )}
            <div className="f-group">
              <div className="f-label">Your name *</div>
              <input
                className={'f-input' + (fieldErr.name ? ' error' : '')}
                name="name" autoComplete="name"
                placeholder="Full name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="f-group">
              <div className="f-label">Phone number * <span style={{ color: 'var(--muted)', fontWeight: 400, fontSize: 10 }}>(Indian, 10 digits)</span></div>
              <div style={{ display: 'flex', gap: 8 }}>
                <div style={{ background: 'var(--cream3)', border: '1.5px solid var(--cream2)', borderRadius: 'var(--r-sm)', padding: '12px 10px', font: "500 14px var(--font-sans)", color: 'var(--muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>🇮🇳 +91</div>
                <input
                  className={'f-input' + (fieldErr.phone ? ' error' : '')}
                  type="tel" name="phone" autoComplete="tel" placeholder="98765 43210" maxLength={10} inputMode="numeric" style={{ flex: 1 }}
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                />
              </div>
              {fieldErr.phone ? <div className="f-err-msg show">{fieldErr.phone}</div> : null}
            </div>
            <div className="f-group">
              <div className="f-label">Message <span style={{ color: 'var(--muted)', fontWeight: 400, fontSize: 10 }}>(optional)</span></div>
              <textarea
                className="f-input" rows={2} maxLength={2000}
                placeholder="Any questions about availability, rent, or viewing…"
                value={form.message}
                onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              />
            </div>
            <div style={{ background: '#fff0f0', border: '1.5px solid var(--err)', borderRadius: 10, padding: '10px 12px', fontSize: 12.5, color: 'var(--err)', marginBottom: 12, display: sendErr ? 'block' : 'none' }}>{sendErr}</div>
            <button type="button" className="btn-primary" onClick={submit} disabled={sending || digi}>
              {sending ? 'Sending…' : 'Send enquiry →'}
            </button>
            <button type="button" className="btn-ghost" style={{ marginTop: 8 }} onClick={close}>Cancel</button>
          </>
        )}
      </Modal>
    </>
  );
}
