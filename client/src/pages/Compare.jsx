import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { inr, TI } from '../lib/format.js';
import { Photo } from '../components/ui.jsx';

const ROWS = [
  ['Rent /mo', (l) => l.rent, 'min', inr],
  ['Est. total /mo', (l) => l.dealGuard?.monthly?.estimatedTotal, 'min', inr],
  ['Upfront', (l) => l.dealGuard?.upfront?.total, 'min', inr],
  ['Commute', (l) => l.commuteMins, 'min', (v) => v + ' min'],
  ['Area', (l) => l.carpetArea, 'max', (v) => v + ' sqft'],
  ['Amenities', (l) => (l.amenities || []).length, 'max', (v) => v],
  ['Rating', (l) => l.rating || 0, 'max', (v) => v || 'N/A'],
  ['Flags', (l) => (l.flags || []).length, 'min', (v) => (v === 0 ? '✓ None' : v)],
  ['Brokerage', (l) => l.brokerage || 0, 'min', inr],
];

export default function Compare() {
  const { picked, known, listings, togglePicked, showToast } = useApp();
  const navigate = useNavigate();
  const items = [...picked].map((id) => known.get(id)).filter(Boolean);
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const pool = useMemo(() => {
    const map = new Map();
    listings.forEach((l) => { if (l && l.id != null) map.set(l.id, l); });
    known.forEach((l, id) => { if (!map.has(id) && l && l.id != null) map.set(id, l); });
    const arr = [...map.values()];
    const term = q.trim().toLowerCase();
    if (!term) return arr;
    return arr.filter((l) => [l.title, l.locality, l.type].join(' ').toLowerCase().includes(term));
  }, [listings, known, q]);

  const add = (l) => {
    if (picked.has(l.id)) { togglePicked(l.id); return; }
    if (picked.size >= 4) { showToast('Max 4 homes'); return; }
    togglePicked(l.id);
  };

  return (
    <div id="view-compare" className="view active">
      <div className="tab-hdr" style={{ background: 'var(--forest)' }}>
        <div className="hdr-inner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="hdr-page-badge" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" />
              </svg>
            </span>
            <div className="tab-ttl" style={{ fontSize: 22 }}>Side-by-side<br /><strong>comparison</strong></div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ background: 'rgba(127,185,154,.25)', color: 'var(--mint)', font: "700 12px 'Inter',sans-serif", padding: '5px 11px', borderRadius: 999 }}>{picked.size} selected</div>
            <button type="button" className="cmp-add-top" onClick={() => setPicking((v) => !v)}>{picking ? 'Close' : '＋ Add home'}</button>
          </div>
        </div>
      </div>
      <div style={{ padding: 14 }} id="cmpBody">
        {(picking || !items.length) && (
          <div className="cmp-picker">
            <div className="cmp-picker-hdr">➕ Choose homes to compare <span>{picked.size}/4</span></div>
            <input
              className="f-input" type="search" placeholder="Search by name, area or type…"
              value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }}
            />
            {!pool.length ? (
              <div className="cmp-pick-empty">No homes available yet.</div>
            ) : pool.map((l) => {
              const on = picked.has(l.id);
              return (
                <div className={'cmp-pick-row' + (on ? ' on' : '')} key={l.id}>
                  <div className="cmp-pick-thumb">{TI[l.type] || '🏠'}<Photo src={l.photoUrls && l.photoUrls[0]} alt={l.title} /></div>
                  <div className="cmp-pick-info">
                    <div className="cmp-pick-name">{l.title}</div>
                    <div className="cmp-pick-sub">📍 {l.locality} · {inr(l.rent)}/mo{l.bhk ? ` · ${l.bhk} BHK` : ''}</div>
                  </div>
                  <button
                    type="button" className={'cmp-pick-btn' + (on ? ' on' : '')}
                    onClick={() => add(l)}
                  >{on ? '✓ Added' : '＋ Add'}</button>
                </div>
              );
            })}
          </div>
        )}

        {!items.length ? (
          <div className="cmp-hint" style={{ marginTop: 12 }}>
            <div style={{ fontSize: 34, marginBottom: 8 }}>⚖️</div>
            <p style={{ fontSize: 13, color: 'var(--cream)', opacity: 0.85, lineHeight: 1.6 }}>Tap <strong>＋ Add</strong> above to pick homes. You can compare up to 4.</p>
          </div>
        ) : (
          <>
            <div className="cmp-table-wrap">
              <table className="cmp-table">
                <thead>
                  <tr>
                    <th>Attribute</th>
                    {items.map((l) => (
                      <th key={l.id}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 }}>
                          <span>{l.title}<br /><span style={{ opacity: 0.7, fontWeight: 400, fontSize: 10 }}>{l.locality}</span></span>
                          <button type="button" className="cmp-col-x" onClick={() => togglePicked(l.id)} aria-label={`Remove ${l.title}`}>✕</button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map(([name, get, dir, fmt]) => {
                    const vals = items.map(get);
                    const valid = vals.filter((v) => v != null);
                    const best = valid.length ? (dir === 'min' ? Math.min(...valid) : Math.max(...valid)) : null;
                    return (
                      <tr key={name}>
                        <td>{name}</td>
                        {vals.map((v, i) => (
                          <td key={items[i].id} className={items.length > 1 && v != null && v === best ? 'best' : ''}>
                            {v == null ? '?' : fmt(v)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <button type="button" className="cmp-add-btn" onClick={() => setPicking(true)}>＋ Add another home</button>
            </div>
            <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8, padding: '0 2px' }}>🟢 Green = best value. Verify all figures with the landlord.</p>
          </>
        )}
      </div>
    </div>
  );
}
