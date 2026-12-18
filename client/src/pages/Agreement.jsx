import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { api } from '../lib/api.js';
import { inr, digits } from '../lib/format.js';

const BLANK = '________________';

export default function Agreement() {
  const { user, showToast } = useApp();
  const [d, setD] = useState({
    llName: '', llAddr: '', llPhone: '',
    tenName: '', tenAddr: '', tenPhone: '',
    propAddr: '', rent: '', deposit: '', start: '', end: '',
    notice: '2 months', due: '1st of every month',
  });
  const [disclaimer, setDisclaimer] = useState(false);
  const [msg, setMsg] = useState({ text: '', color: 'var(--muted)' });
  const [saving, setSaving] = useState(false);
  const docRef = useRef(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    setD((prev) => ({
      ...prev,
      tenName: prev.tenName || user?.name || '',
      tenPhone: prev.tenPhone || digits(user?.phone || '').slice(-10),
    }));
  }, [user]);

  const set = (key) => (e) => setD((prev) => ({ ...prev, [key]: e.target.value }));
  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const val = (x) => (String(x || '').trim() ? x : BLANK);
  const rentTxt = d.rent ? inr(+d.rent) : '₹' + BLANK;
  const depositTxt = d.deposit ? inr(+d.deposit) : '₹' + BLANK;

  const printAgreement = () => {
    const content = docRef.current?.innerHTML || '';
    const win = window.open('', '_blank');
    if (!win) { showToast('Allow pop-ups to print or save as PDF'); return; }
    win.document.write(`<!DOCTYPE html><html><head><title>Rental Agreement — Nivasa</title>
  <style>body{font-family:Georgia,serif;max-width:800px;margin:40px auto;padding:0 20px;font-size:13px;line-height:1.8;color:#222}
  .agree-doc-ttl{font-size:20px;font-weight:700;text-align:center;margin-bottom:4px}
  .agree-doc-sub{font-size:11px;color:#666;text-align:center;margin-bottom:20px;padding-bottom:14px;border-bottom:2px solid #ccc}
  .agree-clause{margin-bottom:14px;padding-left:14px;border-left:3px solid #ddd}
  .agree-clause strong{display:block;font-weight:700;color:#1B3A2F;margin-bottom:3px}
  .agree-sign-row{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px;padding-top:20px;border-top:2px solid #ccc}
  .agree-sign-box{text-align:center}
  .agree-sign-spacer{height:50px}
  .agree-sign-line{height:1px;background:#333;margin-bottom:6px}
  .agree-sign-lbl{font-size:11px;color:#666}
  @media print{body{margin:20px}}</style></head>
  <body>${content}</body></html>`);
    win.document.close();
    setTimeout(() => win.print(), 500);
  };

  const shareAgreement = () => {
    if (navigator.share) navigator.share({ title: 'Rental Agreement — Nivasa', text: 'Rental agreement generated via Nivasa' }).catch(() => {});
    else showToast('Use Print → Save as PDF to share');
  };

  const saveDraft = async () => {
    if (!disclaimer) { setMsg({ text: 'Please acknowledge the draft disclaimer before saving.', color: 'var(--err)' }); return; }
    if (!user) { setMsg({ text: 'Log in to save a private draft.', color: 'var(--err)' }); return; }
    setSaving(true);
    try {
      const r = await api('/api/agreements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ details: d, disclaimerAccepted: true }),
      });
      setMsg({ text: 'Draft saved securely on ' + new Date(r.created_at).toLocaleDateString('en-IN') + '.', color: 'var(--ok)' });
    } catch (e) {
      setMsg({ text: e.message, color: 'var(--err)' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div id="view-agreement" className="view active">
      <div className="agree-hdr">
        <div className="hdr-inner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <div className="agree-ttl">📄 Rental Agreement</div>
            <div className="agree-sub">Create a rental-agreement draft</div>
          </div>
        </div>
      </div>

      <div className="agree-grid">
        <div className="agree-form-col">
          <div className="section-box">
            <div className="sb-title">🏢 Landlord details</div>
            <div className="f-group"><div className="f-label">Landlord name</div><input className="f-input" id="ag-ll-name" placeholder="e.g. Ramesh Kumar" value={d.llName} onChange={set('llName')} /></div>
            <div className="f-group"><div className="f-label">Landlord address</div><input className="f-input" id="ag-ll-addr" placeholder="Permanent address" value={d.llAddr} onChange={set('llAddr')} /></div>
            <div className="f-group"><div className="f-label">Contact number</div><input className="f-input" id="ag-ll-phone" type="tel" inputMode="numeric" placeholder="9876543210" value={d.llPhone} onChange={set('llPhone')} /></div>
          </div>
          <div className="section-box">
            <div className="sb-title">🏠 Tenant details</div>
            <div className="f-group"><div className="f-label">Tenant name</div><input className="f-input" id="ag-ten-name" placeholder="e.g. Rahul Sharma" value={d.tenName} onChange={set('tenName')} /></div>
            <div className="f-group"><div className="f-label">Tenant permanent address</div><input className="f-input" id="ag-ten-addr" placeholder="Home town address" value={d.tenAddr} onChange={set('tenAddr')} /></div>
            <div className="f-group"><div className="f-label">Tenant contact number</div><input className="f-input" id="ag-ten-phone" type="tel" inputMode="numeric" placeholder="9876543210" value={d.tenPhone} onChange={set('tenPhone')} /></div>
          </div>
          <div className="section-box">
            <div className="sb-title">🔑 Property &amp; Terms</div>
            <div className="f-group"><div className="f-label">Property address</div><input className="f-input" id="ag-prop-addr" placeholder="Full address of the rental property" value={d.propAddr} onChange={set('propAddr')} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
              <div className="f-group"><div className="f-label">Monthly rent (₹)</div><input className="f-input" id="ag-rent" type="number" inputMode="numeric" placeholder="28000" value={d.rent} onChange={set('rent')} /></div>
              <div className="f-group"><div className="f-label">Security deposit (₹)</div><input className="f-input" id="ag-deposit" type="number" inputMode="numeric" placeholder="100000" value={d.deposit} onChange={set('deposit')} /></div>
              <div className="f-group"><div className="f-label">Lease start date</div><input className="f-input" id="ag-start" type="date" value={d.start} onChange={set('start')} /></div>
              <div className="f-group"><div className="f-label">Lease end date</div><input className="f-input" id="ag-end" type="date" value={d.end} onChange={set('end')} /></div>
            </div>
            <div className="f-group">
              <div className="f-label">Notice period</div>
              <select className="f-input" id="ag-notice" value={d.notice} onChange={set('notice')}>
                <option value="1 month">1 month</option><option value="2 months">2 months</option><option value="3 months">3 months</option>
              </select>
            </div>
            <div className="f-group">
              <div className="f-label">Rent payment due date</div>
              <select className="f-input" id="ag-due" value={d.due} onChange={set('due')}>
                <option>1st of every month</option><option>5th of every month</option><option>10th of every month</option>
              </select>
            </div>
          </div>

          <div className="agree-disc" style={{ margin: '0 0 12px' }}>⚠️ <strong>Important:</strong> This is a drafting tool, not a legal certificate, legal advice, identity verification, e-stamp, or notarisation. Laws and required clauses vary by state. Review it with a qualified lawyer before signing.</div>

          <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 12, lineHeight: 1.5, color: 'var(--ink2)', margin: '10px 0 14px' }}>
            <input type="checkbox" checked={disclaimer} onChange={(e) => setDisclaimer(e.target.checked)} style={{ marginTop: 3 }} />
            <span>I understand this is only a saved draft, not legal advice or a legally valid certificate.</span>
          </label>
          <button type="button" className="btn-primary" onClick={saveDraft} disabled={saving}>{saving ? 'Saving…' : 'Save draft securely'}</button>
          <p id="ag-save-msg" style={{ fontSize: 12, color: msg.color, marginTop: 8 }}>{msg.text}</p>
        </div>

        <div className="agree-preview-wrap">
        <div className="agree-preview-hdr">
          <div className="agree-preview-ttl">📄 Live document preview</div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="agree-print-btn" onClick={printAgreement}>🖨 Print / Save PDF</button>
            <button type="button" className="agree-print-btn" onClick={shareAgreement}>↑ Share</button>
          </div>
        </div>
        <div className="agree-doc" id="agreementDoc" ref={docRef}>
          <div className="agree-doc-ttl">RESIDENTIAL RENTAL AGREEMENT</div>
          <div className="agree-doc-sub">This agreement is made on {today} between the parties named below.</div>

          <div className="agree-clause"><strong>1. PARTIES</strong>
            <b>Landlord:</b> {val(d.llName)}<br />{val(d.llAddr)} · 📞 {val(d.llPhone)}<br /><br />
            <b>Tenant:</b> {val(d.tenName)}<br />{val(d.tenAddr)} · 📞 {val(d.tenPhone)}
          </div>

          <div className="agree-clause"><strong>2. RENTAL PROPERTY</strong>
            The Landlord agrees to rent the following property to the Tenant:<br />
            <b>{val(d.propAddr)}</b>
          </div>

          <div className="agree-clause"><strong>3. TERM OF TENANCY</strong>
            The tenancy shall commence on <b>{val(d.start)}</b> and end on <b>{val(d.end)}</b>, unless terminated earlier in accordance with this agreement. Either party must provide <b>{val(d.notice)}</b> written notice before vacating.
          </div>

          <div className="agree-clause"><strong>4. RENT &amp; PAYMENT</strong>
            Monthly rent: <b>{rentTxt}</b>. Payable on the <b>{val(d.due)}</b>, in advance. Late payment beyond 5 days will attract a penalty of 2% per month on the outstanding amount.
          </div>

          <div className="agree-clause"><strong>5. SECURITY DEPOSIT</strong>
            A refundable security deposit of <b>{depositTxt}</b> is to be paid before occupancy. This will be refunded within 30 days of vacating, after deducting any dues or damages.
          </div>

          <div className="agree-clause"><strong>6. MAINTENANCE &amp; UTILITIES</strong>
            The Tenant shall pay all electricity, water, gas, and internet charges separately. Minor maintenance (below ₹500) shall be the Tenant's responsibility. Major structural repairs are the Landlord's responsibility.
          </div>

          <div className="agree-clause"><strong>7. USE OF PROPERTY</strong>
            The property shall be used exclusively for residential purposes. Sub-letting is strictly prohibited without prior written consent. Pets are not allowed without explicit Landlord permission.
          </div>

          <div className="agree-clause"><strong>8. INSPECTION &amp; ACCESS</strong>
            The Landlord or their representative may inspect the property with 24 hours prior notice. Emergency access may be required without notice to address safety concerns.
          </div>

          <div className="agree-clause"><strong>9. CONDITION OF PROPERTY</strong>
            The Tenant agrees to maintain the property in good condition and return it in the same state, subject to normal wear and tear. A property condition report will be documented with photos at entry and exit.
          </div>

          <div className="agree-clause"><strong>10. TERMINATION</strong>
            This agreement may be terminated by either party with <b>{val(d.notice)}</b> written notice. Breach of terms may result in immediate termination with forfeiture of deposit.
          </div>

          <div className="agree-clause"><strong>11. GOVERNING LAW</strong>
            This agreement is governed by the laws of India and the applicable State Rent Control Act. Disputes shall be resolved through mutual discussion, failing which through appropriate legal forums in the jurisdiction where the property is situated.
          </div>

          <div className="agree-clause"><strong>12. DRAFT STATUS</strong>
            This document is a user-generated draft. It is not identity verification, an e-stamp, notarisation, legal advice, or proof that either party has agreed to these terms. The parties should obtain appropriate legal and registration advice before signing.
          </div>

          <div className="agree-sign-row">
            <div className="agree-sign-box"><div className="agree-sign-spacer" /><div className="agree-sign-line" /><div className="agree-sign-lbl">Landlord signature<br />{val(d.llName)}</div></div>
            <div className="agree-sign-box"><div className="agree-sign-spacer" /><div className="agree-sign-line" /><div className="agree-sign-lbl">Tenant signature<br />{val(d.tenName)}</div></div>
          </div>
          <div style={{ textAlign: 'center', fontSize: 10, color: 'var(--muted)', marginTop: 12 }}>Generated by Nivasa · {today} · For legal validity, this must be stamped and notarised.</div>
        </div>
      </div>
      </div>

      <div style={{ height: 30 }} />
    </div>
  );
}
