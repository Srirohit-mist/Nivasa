import { useRef, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { sb } from '../lib/supabase.js';
import { API_BASE } from '../lib/api.js';
import { EMAIL_RE, PHONE_RE, PWD_RULES, isPwdValid } from '../lib/format.js';
import { LegalModal } from './ui.jsx';

const RULE_KEYS = ['len', 'upper', 'lower', 'digit', 'spec'];
const STRENGTH_COLORS = ['#E55A2B', '#E55A2B', '#F59E0B', 'var(--sage)', 'var(--ok)'];
const STRENGTH_LABELS = ['', 'Too weak', 'Moderate', 'Strong', 'Very strong', 'Excellent'];

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.6 39.6 16.3 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

export default function AuthScreen() {
  const { login, register, signInWithGoogle, showToast } = useApp();

  const [role, setRole] = useState('');
  const [step, setStep] = useState(1);
  const [tab, setTab] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', phone: '', pwd: '', cpwd: '', liEmail: '', liPwd: '' });
  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [consent, setConsent] = useState(false);
  const [legal, setLegal] = useState(null);
  const [showPwd, setShowPwd] = useState({ li: false, rg: false, cpwd: false });
  const [pwdOpen, setPwdOpen] = useState(false);
  const errBoxRef = useRef(null);

  const cleanPhone = form.phone.replace(/\s/g, '');

  const errs = {
    liEmail: !form.liEmail.trim()
      ? 'Email address is required.'
      : (!EMAIL_RE.test(form.liEmail.trim()) ? 'Enter a valid email address (e.g. you@gmail.com).' : ''),
    liPwd: !form.liPwd ? 'Password is required.' : '',
    rgName: !form.name.trim()
      ? 'Name is required.'
      : (form.name.trim().length < 2
        ? 'Name must be at least 2 characters.'
        : (form.name.trim().length > 50 ? 'Name must be 50 characters or fewer.' : '')),
    rgEmail: !form.email.trim()
      ? 'Email address is required.'
      : (!EMAIL_RE.test(form.email.trim()) ? 'Enter a valid email address (e.g. you@gmail.com).' : ''),
    rgPhone: !cleanPhone
      ? 'Mobile number is required.'
      : (!/^\d+$/.test(cleanPhone)
        ? 'Mobile number must contain digits only.'
        : (cleanPhone.length !== 10
          ? 'Must be exactly 10 digits.'
          : (!PHONE_RE.test(cleanPhone) ? 'Must start with 6, 7, 8 or 9.' : ''))),
    rgPwd: !form.pwd ? 'Password is required.' : (!isPwdValid(form.pwd) ? 'Password does not meet all requirements.' : ''),
    rgCpwd: !form.cpwd ? 'Confirm your password.' : (form.pwd !== form.cpwd ? 'Passwords do not match.' : ''),
  };

  const setField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const touch = (key) => () => setTouched((t) => ({ ...t, [key]: true }));

  const fieldClass = (key, value) => {
    if (!touched[key]) return 'f-input';
    if (errs[key]) return 'f-input error';
    return value ? 'f-input success' : 'f-input';
  };

  const showErr = (key) => (touched[key] && errs[key] ? <div className="f-err-msg show">{errs[key]}</div> : <div className="f-err-msg" />);

  const setErrs = (list) => {
    setErrors(list);
    if (list.length) setTimeout(() => errBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
  };

  const selectRole = (r) => {
    setRole(r);
    setErrors([]);
  };

  const switchTab = (t) => {
    setTab(t);
    setErrors([]);
    setTouched({});
  };

  const submitLogin = async () => {
    setErrors([]);
    setTouched((t) => ({ ...t, liEmail: true, liPwd: true }));
    const list = [];
    if (errs.liEmail) list.push(errs.liEmail);
    if (errs.liPwd) list.push(errs.liPwd);
    if (list.length) { setErrs(list); return; }
    setLoading(true);
    try {
      await login(form.liEmail.trim(), form.liPwd);
    } catch (e) {
      setErrs([e.message]);
    } finally {
      setLoading(false);
    }
  };

  const submitRegister = async () => {
    setErrors([]);
    setTouched({ rgName: true, rgEmail: true, rgPhone: true, rgPwd: true, rgCpwd: true });
    const list = [];
    if (errs.rgName) list.push(errs.rgName);
    if (errs.rgEmail) list.push(errs.rgEmail);
    if (errs.rgPhone) list.push(errs.rgPhone);
    if (errs.rgPwd) list.push(errs.rgPwd);
    if (errs.rgCpwd) list.push(errs.rgCpwd);
    if (!consent) list.push('Accept the Terms & Conditions and Privacy Notice to create an account.');
    if (list.length) { setErrs(list); return; }
    setLoading(true);
    try {
      await register({ name: form.name.trim(), email: form.email.trim(), phone: cleanPhone, password: form.pwd, role });
    } catch (e) {
      setErrs([e.message]);
    } finally {
      setLoading(false);
    }
  };

  const submitGoogle = async () => {
    setErrors([]);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      setErrs(['Google sign-in failed: ' + (e.message || 'Try again.')]);
      setGoogleLoading(false);
    }
  };

  const forgotPassword = async () => {
    const email = form.liEmail.trim();
    if (!EMAIL_RE.test(email)) {
      setTouched((t) => ({ ...t, liEmail: true }));
      setErrs(['Enter your email address first, then tap Forgot password.']);
      return;
    }
    try {
      const base = API_BASE || window.location.origin;
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: base + '/' });
      if (error) throw error;
      showToast('📧 Reset email sent — check your inbox.');
    } catch (e) {
      setErrs(['Could not send reset email: ' + e.message]);
    }
  };

  const pwdScore = RULE_KEYS.filter((k) => PWD_RULES[k](form.pwd)).length;
  const strengthColor = STRENGTH_COLORS[pwdScore] || 'transparent';

  return (
    <div className="auth-ov" id="authOv">
      <div className="auth-brand">
        <div className="auth-brand-inner">
          <div className="auth-logo">
            <div className="auth-logo-icon">
              <svg width="18" height="18" viewBox="0 0 36 36" fill="none"><path d="M8 17.5 18 9l10 8.5V28h-6v-6h-8v6H8z" fill="#F5EFE6" /></svg>
            </div>
            <span className="auth-logo-text">nivasa.</span>
          </div>
          <div className="auth-hero-ey">A smarter way to find home</div>
          <div className="auth-hero-h">Rent with <em>confidence.</em><br />Manage with clarity.</div>
          <div className="auth-hero-sub" style={{ marginTop: 6 }}>Transparent costs · Verified listings · Full tenancy protection</div>
        </div>
      </div>

      {step === 1 && (
        <div className="auth-step" id="authStep1">
          <div className="auth-step-title">I am a…</div>
          <div className="auth-step-sub">Choose your role. You can always switch later from your profile settings.</div>
          <div className="role-cards">
            <div className={'role-card' + (role === 'tenant' ? ' selected' : '')} id="roleCardTenant" onClick={() => selectRole('tenant')} role="button" tabIndex={0}>
              <div className="role-card-tick">✓</div>
              <div className="role-card-ico">🏠</div>
              <div className="role-card-title">Tenant</div>
              <div className="role-card-sub">Looking for a home to rent</div>
            </div>
            <div className={'role-card' + (role === 'landlord' ? ' selected' : '')} id="roleCardLandlord" onClick={() => selectRole('landlord')} role="button" tabIndex={0}>
              <div className="role-card-tick">✓</div>
              <div className="role-card-ico">🏢</div>
              <div className="role-card-title">Landlord</div>
              <div className="role-card-sub">I have a property to list</div>
            </div>
          </div>
          <button
            type="button"
            className="btn-primary"
            id="step1Btn"
            disabled={!role}
            style={{ opacity: role ? 1 : 0.5, cursor: role ? 'pointer' : 'not-allowed' }}
            onClick={() => { if (role) setStep(2); }}
          >
            Continue →
          </button>
          <p className="terms-note" style={{ marginTop: 14 }}>
            By continuing you agree to our{' '}
            <a href="#" onClick={(e) => { e.preventDefault(); setLegal('terms'); }}>Terms &amp; Conditions</a> and{' '}
            <a href="#" onClick={(e) => { e.preventDefault(); setLegal('privacy'); }}>Privacy Policy</a>.
          </p>
        </div>
      )}

      {step === 2 && (
        <div className="auth-step" id="authStep2">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <button
              type="button"
              onClick={() => { setStep(1); setErrors([]); }}
              style={{ width: 34, height: 34, border: '1.5px solid var(--cream2)', background: 'var(--cream3)', borderRadius: 10, fontSize: 18, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
              aria-label="Back to role selection"
            >‹</button>
            <div>
              <div className="auth-step-title" style={{ marginBottom: 0 }} id="step2Title">{tab === 'login' ? 'Welcome back' : 'Create account'}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }} id="step2Role">{role === 'tenant' ? '🏠 Tenant' : '🏢 Landlord'} · {role.charAt(0).toUpperCase() + role.slice(1)}</div>
            </div>
          </div>

          <div className="auth-tabs">
            <div className={'auth-tab' + (tab === 'login' ? ' active' : '')} onClick={() => switchTab('login')} role="button" tabIndex={0}>Log in</div>
            <div className={'auth-tab' + (tab === 'register' ? ' active' : '')} onClick={() => switchTab('register')} role="button" tabIndex={0}>Register</div>
          </div>

          <button type="button" className="btn-google" id="googleBtn" onClick={submitGoogle} disabled={googleLoading || loading}>
            {googleLoading ? <div className="auth-loading dark" style={{ display: 'block' }} /> : (<><GoogleIcon /> Continue with Google</>)}
          </button>
          <div className="auth-or"><span>or use email</span></div>

          <div className={'auth-errs' + (errors.length ? ' show' : '')} ref={errBoxRef}>
            {errors.map((e, i) => <div className="auth-err-item" key={i}>{e}</div>)}
          </div>

          {tab === 'login' && (
            <form id="loginForm" onSubmit={(e) => { e.preventDefault(); submitLogin(); }} noValidate>
              <div className="f-group">
                <div className="f-label">Email address</div>
                <div className="f-input-wrap">
                  <input
                    className={fieldClass('liEmail', form.liEmail)} id="li-email" type="email"
                    placeholder="you@example.com" autoComplete="email" inputMode="email"
                    value={form.liEmail} onChange={setField('liEmail')} onBlur={touch('liEmail')} onInput={touch('liEmail')}
                  />
                </div>
                {showErr('liEmail')}
              </div>
              <div className="f-group">
                <div className="f-label">Password</div>
                <div className="f-input-wrap">
                  <input
                    className={fieldClass('liPwd', form.liPwd)} id="li-pwd" type={showPwd.li ? 'text' : 'password'}
                    placeholder="Enter your password" autoComplete="current-password"
                    value={form.liPwd} onChange={setField('liPwd')} onBlur={touch('liPwd')}
                  />
                  <button type="button" className="f-eye" onClick={() => setShowPwd((s) => ({ ...s, li: !s.li }))} aria-label="Show password">{showPwd.li ? '🔒' : '👁'}</button>
                </div>
                {showErr('liPwd')}
              </div>
              <div style={{ textAlign: 'right', marginBottom: 14 }}>
                <a style={{ fontSize: 12.5, color: 'var(--sage)', fontWeight: 600, cursor: 'pointer' }} onClick={forgotPassword}>Forgot password?</a>
              </div>
              <button className="btn-primary" id="loginBtn" type="submit" disabled={loading}>
                {loading ? <div className="auth-loading" style={{ display: 'block' }} /> : <span>Log in →</span>}
              </button>
              <div className="auth-switch">Don't have an account? <a onClick={() => switchTab('register')}>Register free</a></div>
            </form>
          )}

          {tab === 'register' && (
            <form id="registerForm" onSubmit={(e) => { e.preventDefault(); submitRegister(); }} noValidate>
              <div className="f-group">
                <div className="f-label">Full name</div>
                <div className="f-input-wrap">
                  <input
                    className={fieldClass('rgName', form.name)} id="rg-name" type="text"
                    placeholder="Your full name" autoComplete="name"
                    value={form.name} onChange={setField('name')} onBlur={touch('rgName')}
                  />
                </div>
                {showErr('rgName')}
              </div>

              <div className="f-group">
                <div className="f-label">Email address</div>
                <div className="f-input-wrap">
                  <input
                    className={fieldClass('rgEmail', form.email)} id="rg-email" type="email"
                    placeholder="you@example.com" autoComplete="email" inputMode="email"
                    value={form.email} onChange={setField('email')} onBlur={touch('rgEmail')}
                  />
                </div>
                {showErr('rgEmail')}
                <div className="f-hint">Use an email you check regularly — we'll send enquiry confirmations here.</div>
              </div>

              <div className="f-group">
                <div className="f-label">Mobile number <span style={{ color: 'var(--muted)', fontWeight: 400, fontSize: 10 }}>(Indian, 10 digits)</span></div>
                <div className="f-input-wrap" style={{ display: 'flex', gap: 8 }}>
                  <div style={{ background: 'var(--cream3)', border: '1.5px solid var(--cream2)', borderRadius: 'var(--r-sm)', padding: '12px 10px', font: "500 14px 'Inter',sans-serif", color: 'var(--muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>🇮🇳 +91</div>
                  <input
                    className={fieldClass('rgPhone', cleanPhone)} id="rg-phone" type="tel"
                    placeholder="98765 43210" maxLength={10} autoComplete="tel" inputMode="numeric" style={{ flex: 1 }}
                    value={form.phone} onChange={setField('phone')} onBlur={touch('rgPhone')}
                  />
                </div>
                {showErr('rgPhone')}
                <div className="f-hint">Must start with 6, 7, 8 or 9. Landlords use this for tenant communication.</div>
              </div>

              <div className="f-group">
                <div className="f-label">Password</div>
                <div className="f-input-wrap">
                  <input
                    className={fieldClass('rgPwd', form.pwd)} id="rg-pwd" type={showPwd.rg ? 'text' : 'password'}
                    placeholder="Create a strong password" autoComplete="new-password"
                    value={form.pwd} onChange={setField('pwd')} onFocus={() => setPwdOpen(true)} onBlur={touch('rgPwd')}
                  />
                  <button type="button" className="f-eye" onClick={() => setShowPwd((s) => ({ ...s, rg: !s.rg }))} aria-label="Show password">{showPwd.rg ? '🔒' : '👁'}</button>
                </div>
                <div className="f-strength"><div className="f-strength-bar" style={{ width: pwdScore * 20 + '%', background: strengthColor }} /></div>
                <div className="f-strength-label" style={{ color: strengthColor }}>{pwdScore > 0 ? STRENGTH_LABELS[pwdScore] : ''}</div>
                <div className={'val-popup' + (pwdOpen ? ' open' : '')} id="pwdPopup">
                  {RULE_KEYS.map((k) => {
                    const ok = PWD_RULES[k](form.pwd);
                    const cls = form.pwd.length > 0 ? (ok ? ' ok' : ' fail') : '';
                    return (
                      <div className={'val-rule' + cls} key={k}>
                        <div className="val-rule-dot" />
                        {k === 'len' ? 'At least 8 characters'
                          : k === 'upper' ? 'At least 1 uppercase letter (A–Z)'
                            : k === 'lower' ? 'At least 1 lowercase letter (a–z)'
                              : k === 'digit' ? 'At least 1 number (0–9)'
                                : 'At least 1 special character (!@#$%^&*)'}
                      </div>
                    );
                  })}
                </div>
                {showErr('rgPwd')}
              </div>

              <div className="f-group">
                <div className="f-label">Confirm password</div>
                <div className="f-input-wrap">
                  <input
                    className={fieldClass('rgCpwd', form.cpwd)} id="rg-cpwd" type={showPwd.cpwd ? 'text' : 'password'}
                    placeholder="Re-enter password" autoComplete="new-password"
                    value={form.cpwd} onChange={setField('cpwd')} onBlur={touch('rgCpwd')}
                  />
                  <button type="button" className="f-eye" onClick={() => setShowPwd((s) => ({ ...s, cpwd: !s.cpwd }))} aria-label="Show password">{showPwd.cpwd ? '🔒' : '👁'}</button>
                </div>
                {showErr('rgCpwd')}
              </div>

              <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 12, lineHeight: 1.5, color: 'var(--ink2)', margin: '0 0 14px' }}>
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
                <span>
                  I agree to the <a href="#" onClick={(e) => { e.preventDefault(); setLegal('terms'); }}>Terms &amp; Conditions</a> and acknowledge the{' '}
                  <a href="#" onClick={(e) => { e.preventDefault(); setLegal('privacy'); }}>Privacy Notice</a>.
                </span>
              </label>

              <button className="btn-primary" id="registerBtn" type="submit" disabled={loading}>
                {loading ? <div className="auth-loading" style={{ display: 'block' }} /> : <span>Create account →</span>}
              </button>
              <div className="auth-switch">Already have an account? <a onClick={() => switchTab('login')}>Log in</a></div>
              <p className="terms-note">Nivasa does not provide legal advice, guarantee listings, or independently verify payments, ownership, or condition unless explicitly stated.</p>
            </form>
          )}
        </div>
      )}

      <LegalModal kind={legal} onClose={() => setLegal(null)} />
    </div>
  );
}
