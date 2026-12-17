import { useEffect } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { inr } from '../lib/format.js';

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
  const { picked, known } = useApp();
  const items = [...picked].map((id) => known.get(id)).filter(Boolean);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div id="view-compare" className="view active">
      <div style={{ background: 'var(--forest)', padding: '48px 20px 22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="tab-ttl" style={{ fontSize: 22 }}>Side-by-side<br /><strong>comparison</strong></div>
          <div style={{ background: 'rgba(127,185,154,.25)', color: 'var(--mint)', font: "700 12px 'Inter',sans-serif", padding: '5px 11px', borderRadius: 999 }}>{picked.size} selected</div>
        </div>
      </div>
      <div style={{ padding: 14 }} id="cmpBody">
        {!items.length ? (
          <div className="cmp-hint">
            <div style={{ fontSize: 34, marginBottom: 8 }}>⚖️</div>
            <p style={{ fontSize: 13, color: 'var(--cream)', opacity: 0.85, lineHeight: 1.6 }}>Select homes from <strong>Discover</strong> to compare them side by side.</p>
          </div>
        ) : (
          <>
            <div className="cmp-table-wrap">
              <table className="cmp-table">
                <thead>
                  <tr>
                    <th>Attribute</th>
                    {items.map((l) => (
                      <th key={l.id}>{l.title}<br /><span style={{ opacity: 0.7, fontWeight: 400, fontSize: 10 }}>{l.locality}</span></th>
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
            <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8, padding: '0 2px' }}>🟢 Green = best value. Verify all figures with the landlord.</p>
          </>
        )}
      </div>
    </div>
  );
}
