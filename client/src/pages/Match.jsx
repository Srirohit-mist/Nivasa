import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { apij } from '../lib/api.js';
import { inr } from '../lib/format.js';

function Slider({ label, value, onChange }) {
  const pct = (value / 5) * 100;
  return (
    <div className="pri-row">
      <span className="pri-label">{label}</span>
      <input
        className="pri-slider" type="range" min="0" max="5" value={value}
        style={{ background: `linear-gradient(to right, var(--forest) ${pct}%, var(--cream2) ${pct}%)` }}
        onChange={(e) => onChange(+e.target.value)}
      />
      <span className="pri-val">{value}</span>
    </div>
  );
}

const BHK_OPTS = [{ value: '', label: 'Any' }, { value: 1, label: '1 BHK' }, { value: 2, label: '2 BHK' }, { value: 3, label: '3 BHK' }];
const TYPE_OPTS = [{ value: 'Any', label: 'Any' }, { value: 'Apartment', label: '🏢 Apt' }, { value: 'Villa', label: '🏡 Villa' }, { value: 'PG', label: '🛏 PG' }, { value: 'Building', label: '🏙️ Building' }];
const AMEN_OPTS = [
  { value: 'WiFi', label: '📶 WiFi' }, { value: 'Gym', label: '🏋️ Gym' }, { value: 'Parking', label: '🚗 Parking' },
  { value: 'Lift', label: '🛗 Lift' }, { value: 'Meals', label: '🍱 Meals' }, { value: 'Pool', label: '🏊 Pool' },
];

export default function Match() {
  const { remember, addRecent } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [budget, setBudget] = useState('');
  const [bhk, setBhk] = useState('');
  const [type, setType] = useState('Any');
  const [amen, setAmen] = useState([]);
  const [weights, setWeights] = useState({ affordability: 3, commute: 2, amenities: 2 });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const toggleAmen = (v) => setAmen((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));

  const runMatch = async () => {
    setLoading(true);
    setResult(null);
    try {
      const r = await apij('/api/recommend', {
        budget: budget ? +budget : null,
        bhk: bhk ? +bhk : null,
        type,
        mustAmenities: amen,
        weights,
      });
      remember([...(r.eligible || []), ...(r.ineligible || [])]);
      setResult(r);
    } catch (e) {
      setResult({ error: e.message, eligible: [], ineligible: [] });
    } finally {
      setLoading(false);
    }
  };

  const openProperty = (id) => {
    addRecent(id);
    navigate(`/property/${id}`, { state: { from: location.pathname } });
  };

  return (
    <div id="view-match" className="view active">
      <div className="tab-hdr" style={{ background: 'linear-gradient(160deg,var(--forest),var(--forest3))' }}>
        <div className="hdr-inner" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="hdr-page-badge" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </span>
          <div>
            <div className="tab-ey">AI-powered</div>
            <div className="tab-ttl">Find your<br /><strong>perfect match</strong></div>
          </div>
        </div>
      </div>

      <div className="match-grid">
        <div className="m-form" id="matchForm">
          <div className="f-group">
            <div className="f-label">Monthly budget (₹)</div>
            <input className="f-input" id="m-budget" type="number" inputMode="numeric" placeholder="35,000" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </div>
          <div className="f-group">
            <div className="f-label">BHK</div>
            <div className="chip-grp" id="m-bhk">
              {BHK_OPTS.map((o) => (
                <div key={String(o.value)} className={'chip-opt' + (bhk === o.value ? ' active' : '')} onClick={() => setBhk(o.value)}>{o.label}</div>
              ))}
            </div>
          </div>
          <div className="f-group">
            <div className="f-label">Type</div>
            <div className="chip-grp" id="m-type">
              {TYPE_OPTS.map((o) => (
                <div key={o.value} className={'chip-opt' + (type === o.value ? ' active' : '')} onClick={() => setType(o.value)}>{o.label}</div>
              ))}
            </div>
          </div>
          <div className="f-group">
            <div className="f-label">Must-have amenities</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }} id="m-amen">
              {AMEN_OPTS.map((o) => (
                <div key={o.value} className={'chip-opt' + (amen.includes(o.value) ? ' active' : '')} onClick={() => toggleAmen(o.value)}>{o.label}</div>
              ))}
            </div>
          </div>
          <div className="f-group">
            <div className="f-label">Priorities (0–5)</div>
            <Slider label="💸 Affordability" value={weights.affordability} onChange={(v) => setWeights((w) => ({ ...w, affordability: v }))} />
            <Slider label="🚶 Commute" value={weights.commute} onChange={(v) => setWeights((w) => ({ ...w, commute: v }))} />
            <Slider label="✨ Amenities" value={weights.amenities} onChange={(v) => setWeights((w) => ({ ...w, amenities: v }))} />
          </div>
          <button type="button" className="btn-primary" onClick={runMatch} disabled={loading}>{loading ? 'Finding matches…' : 'Find my matches →'}</button>
        </div>

        {(loading || result) ? (
          <div className="m-form" id="matchResults">
            {loading && (<><div className="skel skel-card" /><div className="skel skel-card" /><div className="skel skel-card" /></>)}
            {result?.error && <p style={{ color: 'var(--muted)', padding: 20 }}>Something went wrong: {result.error}</p>}
            {result && !result.error && (
              <>
                {!result.eligible.length ? (
                  <div className="empty">
                    <div className="empty-ico">🤔</div>
                    <div className="empty-ttl">No exact matches</div>
                    <p className="empty-sub">Try a higher budget or fewer must-haves.</p>
                  </div>
                ) : result.eligible.map((x, i) => (
                  <div className="mcard" key={x.id} onClick={() => openProperty(x.id)}>
                    <div className="mcard-hdr">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="mrank">{i + 1}</div>
                        <div>
                          <div className="mname">{x.title}</div>
                          <div className="mloc">📍 {x.locality} · {x.bhk} BHK · {inr(x.rent)}/mo</div>
                        </div>
                      </div>
                      <div className="mscore">{x.score}<small>/100</small></div>
                    </div>
                    <div className="m-prog"><div className="m-prog-fill" style={{ width: x.score + '%' }} /></div>
                    <ul className="mrlist">
                      {(x.reasons || []).map((s, j) => <li key={j}>{s}</li>)}
                      {(x.tradeoffs || []).map((s, j) => <li className="to" key={j}>{s}</li>)}
                    </ul>
                  </div>
                ))}
                {result.ineligible.length > 0 && (
                  <p style={{ fontSize: 12.5, color: 'var(--muted)', textAlign: 'center', padding: 8 }}>
                    {result.ineligible.length} listing{result.ineligible.length > 1 ? 's' : ''} didn't meet requirements.
                  </p>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="match-placeholder">
            <div style={{ fontSize: 42, marginBottom: 10 }}>✨</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: 'var(--forest)', marginBottom: 6 }}>Set your priorities</div>
            <p style={{ fontSize: 13.5, color: 'var(--muted)', lineHeight: 1.6 }}>Enter your monthly budget, preferred BHK and must-have amenities on the left, then click <strong>Find my matches</strong> to see ranked homes with full DealGuard cost breakdowns.</p>
          </div>
        )}
      </div>
    </div>
  );
}
