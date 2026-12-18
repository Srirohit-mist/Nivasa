import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { pushBackHandler } from '../lib/backStack.js';

export function useBackHandler(active, handler) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return undefined;
    return pushBackHandler(() => ref.current?.());
  }, [active]);
}

export function Photo({ src, alt = '', ...rest }) {
  if (!src) return null;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={(e) => { e.currentTarget.style.display = 'none'; }}
      {...rest}
    />
  );
}

export function Avatar({ user, className = 'avatar-circle' }) {
  const [imgErr, setImgErr] = useState(false);
  useEffect(() => { setImgErr(false); }, [user?.avatarUrl]);
  const src = user?.avatarUrl && !imgErr ? user.avatarUrl : '';
  const initial = (user?.name || user?.email || '').trim().charAt(0).toUpperCase();
  return (
    <span className={className}>
      {src ? (
        <img src={src} alt={user?.name || 'Profile'} onError={() => setImgErr(true)} />
      ) : initial ? (
        <span>{initial}</span>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      )}
    </span>
  );
}

export function Toast() {
  const { toast } = useApp();
  return <div className={'toast' + (toast ? ' show' : '')} role="status" aria-live="polite">{toast}</div>;
}

export function DigiLocker({ open, onDone }) {
  const [pct, setPct] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (!open) { setPct(0); return undefined; }
    let p = 0;
    let finish = null;
    const iv = setInterval(() => {
      p += 4;
      if (p >= 100) {
        clearInterval(iv);
        setPct(100);
        finish = setTimeout(() => { doneRef.current?.(); }, 350);
      } else {
        setPct(p);
      }
    }, 28);
    return () => { clearInterval(iv); clearTimeout(finish); };
  }, [open]);

  const label = pct < 30
    ? `Initialising secure connection… ${pct}%`
    : pct < 78
      ? `Verifying identity with DigiLocker… ${pct}%`
      : `Finalising… ${pct}%`;

  return (
    <div className={'digi-ov' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="digi-card">
        <div className="digi-top-bar" />
        <div className="digi-shield">🔐</div>
        <div className="digi-title">Identity Verification</div>
        <div className="digi-sub">Connecting to India's official DigiLocker gateway to verify your identity securely.</div>
        <div className="digi-logos">
          <div className="digi-logo-n">nivasa.</div>
          <div className="digi-dots"><div className="digi-dot" /><div className="digi-dot" /><div className="digi-dot" /></div>
          <div className="digi-logo-d">🇮🇳 DigiLocker</div>
        </div>
        <div className="digi-bar-bg"><div className="digi-bar-fill" style={{ width: pct + '%' }} /></div>
        <div className="digi-pct">{label}</div>
        <div className="digi-tags">
          <div className="digi-tag">🛡️ Secure</div>
          <div className="digi-tag">🔒 Encrypted</div>
          <div className="digi-tag">✓ Govt-backed</div>
        </div>
        <div className="digi-disc">
          <strong style={{ color: 'var(--ink)' }}>Demo mode:</strong> In a real deployment, this connects to your DigiLocker account to verify Aadhaar/PAN. Nivasa never asks for passwords or OTPs.
        </div>
      </div>
    </div>
  );
}

export function LegalModal({ kind, onClose }) {
  useBackHandler(!!kind, onClose);
  if (!kind) return null;
  const isPrivacy = kind === 'privacy';
  return (
    <div className="modal-ov open" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-sheet" style={{ maxHeight: '78dvh', overflow: 'auto', position: 'relative' }}>
        <button className="gallery-close" style={{ position: 'sticky', float: 'right', top: 0 }} onClick={onClose} aria-label="Close">✕</button>
        <div>
          <h2 style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", margin: '8px 0 12px' }}>{isPrivacy ? 'Privacy Notice' : 'Terms & Conditions'}</h2>
          {isPrivacy ? (
            <>
              <p>We collect the account information, listing data, enquiries, chats, files and drafts you submit to provide Nivasa. Property workspace chats are visible only to the tenant and the landlord of that property. Condition reports, photos and videos are stored in a private bucket and shared with the current owner and future tenants as part of the property's condition history. Public listing photos may be visible with their listing.</p>
              <p>Do not upload identity documents, bank details, OTPs or other sensitive personal data to chats, condition reports or property records. Personal contact details are shown only to the other party of a conversation. You can delete your own condition reports and associated evidence from the app. Contact the operator to request account-data deletion or correction.</p>
            </>
          ) : (
            <>
              <p>Nivasa helps users organize rental information. It does not provide legal advice, guarantee a listing, decide disputes, certify identity, or guarantee a deposit refund. Users are responsible for reviewing listings, agreements, payments and communications before relying on them.</p>
              <p>Agreement and notice output is a draft only; it is not an e-stamp, notarisation, legal certificate or proof of acceptance. Use a qualified lawyer for binding agreements and high-stakes disputes.</p>
              <p>When you record or upload photos, videos or condition reports for a property, you confirm that you have permission to do so. These records become part of the property's condition history and may be shown to the current owner and to future tenants of that property. Keep personal information out of the media and text you upload.</p>
            </>
          )}
          <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 16 }}>Prototype notice — have this text reviewed by a qualified privacy and legal professional before public launch.</p>
        </div>
      </div>
    </div>
  );
}

export function Modal({ children, onClose }) {
  useBackHandler(true, onClose);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="modal-ov open" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-sheet" style={{ position: 'relative', maxHeight: '88dvh', overflowY: 'auto' }}>
        {children}
      </div>
    </div>
  );
}

export function Sparkline({ data }) {
  if (!data || data.length < 2) return null;
  const w = 180;
  const h = 38;
  const mn = Math.min(...data);
  const mx = Math.max(...data);
  const rng = mx - mn || 1;
  const pts = data.map((v, i) => {
    const x = Math.round((i * (w - 4)) / (data.length - 1)) + 2;
    const y = Math.round(h - 4 - ((v - mn) / rng) * (h - 8)) + 2;
    return `${x},${y}`;
  }).join(' ');
  const last = pts.split(' ').pop().split(',');
  const trendUp = data[data.length - 1] > data[0];
  const color = trendUp ? 'var(--ok)' : 'var(--warn)';
  return (
    <div className="sparkline-wrap">
      <div className="sparkline-label">6-month rent trend</div>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none">
        <polyline points={pts} stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={last[0]} cy={last[1]} r="3.5" fill={color} />
      </svg>
    </div>
  );
}
