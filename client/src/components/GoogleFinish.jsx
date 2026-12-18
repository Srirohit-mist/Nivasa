import { useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { PHONE_RE } from '../lib/format.js';
import { LegalModal } from './ui.jsx';
import doorwayImg from '../assets/doorway.webp';

export default function GoogleFinish() {
  const { pendingProfile, completeGoogleProfile, cancelGoogleProfile } = useApp();
  const [name, setName] = useState(pendingProfile?.name || '');
  const [phone, setPhone] = useState('');
  const [usage, setUsage] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [legal, setLegal] = useState(null);

  const cleanPhone = phone.replace(/\s/g, '');

  const submit = async (e) => {
    e.preventDefault();
    const list = [];
    if (name.trim().length < 2) list.push('Name must be at least 2 characters.');
    if (name.trim().length > 50) list.push('Name must be 50 characters or fewer.');
    if (!cleanPhone) list.push('Mobile number is required.');
    else if (!/^\d+$/.test(cleanPhone)) list.push('Mobile number must contain digits only.');
    else if (cleanPhone.length !== 10) list.push('Must be exactly 10 digits.');
    else if (!PHONE_RE.test(cleanPhone)) list.push('Must start with 6, 7, 8 or 9.');
    if (!usage) list.push('Choose how you will use Nivasa.');
    if (!consent) list.push('Accept the Terms & Conditions and Privacy Notice to continue.');
    if (list.length) { setErrors(list); return; }
    setErrors([]);
    setLoading(true);
    try {
      await completeGoogleProfile({ name: name.trim(), phone: cleanPhone, role: usage === 'landlord' ? 'landlord' : 'tenant' });
    } catch (err) {
      setErrors([err.message || 'Could not save your profile.']);
      setLoading(false);
    }
  };

  const cancel = async () => {
    setLoading(true);
    await cancelGoogleProfile();
  };

  return (
    <div className="auth-ov" id="googleFinishOv">
      <div className="auth-brand">
        <div className="auth-brand-inner">
          <div className="auth-logo">
            <div className="auth-logo-icon">
              <img src={doorwayImg} alt="" className="brand-mark" />
            </div>
            <span className="auth-logo-text">nivasa<span className="brand-dot">.</span></span>
          </div>
          <div className="auth-hero-ey">A smarter way to find home</div>
          <div className="auth-hero-h">One last <em>step.</em></div>
          <div className="auth-hero-sub" style={{ marginTop: 6 }}>Transparent costs · Verified listings · Full tenancy protection</div>
        </div>
      </div>

      <div className="auth-step" id="googleFinishStep">
        <div className="auth-step-title">Finish your account</div>
        <div className="auth-step-sub">
          Signed in with Google{pendingProfile?.email ? ` as ${pendingProfile.email}` : ''}. Add your mobile number and choose how you will use Nivasa.
        </div>

        <div className={'auth-errs' + (errors.length ? ' show' : '')}>
          {errors.map((e, i) => <div className="auth-err-item" key={i}>{e}</div>)}
        </div>

        <form onSubmit={submit} noValidate>
          <div className="f-group">
            <div className="f-label">Full name</div>
            <div className="f-input-wrap">
              <input
                className="f-input" id="gf-name" type="text" placeholder="Your full name" autoComplete="name"
                value={name} onChange={(e) => setName(e.target.value)}
              />
            </div>
          </div>

          <div className="f-group">
            <div className="f-label">Mobile number <span style={{ color: 'var(--muted)', fontWeight: 400, fontSize: 10 }}>(Indian, 10 digits)</span></div>
            <div className="f-input-wrap" style={{ display: 'flex', gap: 8 }}>
              <div style={{ background: 'var(--cream3)', border: '1.5px solid var(--cream2)', borderRadius: 'var(--r-sm)', padding: '12px 10px', font: "500 14px var(--font-sans)", color: 'var(--muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>🇮🇳 +91</div>
              <input
                className="f-input" id="gf-phone" type="tel" placeholder="98765 43210" maxLength={10} autoComplete="tel" inputMode="numeric" style={{ flex: 1 }}
                value={phone} onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="f-label" style={{ marginBottom: 8 }}>How will you use Nivasa? *</div>
          <div className="role-cards three">
            <div className={'role-card' + (usage === 'tenant' ? ' selected' : '')} id="gfRoleTenant" onClick={() => setUsage('tenant')} role="button" tabIndex={0}>
              <div className="role-card-tick">✓</div>
              <div className="role-card-ico">🏠</div>
              <div className="role-card-title">Find a home</div>
              <div className="role-card-sub">I am a tenant</div>
            </div>
            <div className={'role-card' + (usage === 'landlord' ? ' selected' : '')} id="gfRoleLandlord" onClick={() => setUsage('landlord')} role="button" tabIndex={0}>
              <div className="role-card-tick">✓</div>
              <div className="role-card-ico">🏢</div>
              <div className="role-card-title">List a property</div>
              <div className="role-card-sub">I am a landlord</div>
            </div>
            <div className={'role-card' + (usage === 'both' ? ' selected' : '')} id="gfRoleBoth" onClick={() => setUsage('both')} role="button" tabIndex={0}>
              <div className="role-card-tick">✓</div>
              <div className="role-card-ico">🔁</div>
              <div className="role-card-title">Both</div>
              <div className="role-card-sub">Rent and list</div>
            </div>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', margin: '-10px 0 14px', lineHeight: 1.5 }}>You can switch between tenant and landlord mode anytime after you log in.</div>

          <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 12, lineHeight: 1.5, color: 'var(--ink2)', margin: '0 0 14px' }}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
            <span>
              I agree to the <a href="#" onClick={(e) => { e.preventDefault(); setLegal('terms'); }}>Terms &amp; Conditions</a> and acknowledge the{' '}
              <a href="#" onClick={(e) => { e.preventDefault(); setLegal('privacy'); }}>Privacy Notice</a>.
            </span>
          </label>

          <button className="btn-primary" id="gfSubmit" type="submit" disabled={loading}>
            {loading ? <div className="auth-loading" style={{ display: 'block' }} /> : <span>Create my account →</span>}
          </button>
        </form>

        <div className="auth-switch">
          <a onClick={cancel}>Use a different Google account</a>
        </div>
        <p className="terms-note">Nivasa does not provide legal advice, guarantee listings, or independently verify payments, ownership, or condition unless explicitly stated.</p>
      </div>

      <LegalModal kind={legal} onClose={() => setLegal(null)} />
    </div>
  );
}
