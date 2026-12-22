import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { useBackHandler } from '../components/ui.jsx';

function Chips({ options, value, onChange }) {
  return (
    <div className="chip-grp">
      {options.map((o) => (
        <div key={o.value} className={'chip-opt' + (value === o.value ? ' active' : '')} onClick={() => onChange(o.value)}>{o.label}</div>
      ))}
    </div>
  );
}

export default function FilterDrawer() {
  const { applied, applyFilters } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [loc, setLoc] = useState(applied.loc || '');
  const [maxRent, setMaxRent] = useState(applied.maxRent || '');
  const [bhk, setBhk] = useState(String(applied.bhk || ''));
  const [type, setType] = useState(applied.type || '');
  const [furn, setFurn] = useState(applied.furn || '');
  const [noBrok, setNoBrok] = useState(!!applied.noBrok);
  const [shown, setShown] = useState(false);

  const close = () => {
    if (location.state?.backgroundLocation) navigate(-1);
    else navigate('/discover', { replace: true });
  };

  useBackHandler(true, close);

  useEffect(() => {
    const t = setTimeout(() => setShown(true), 10);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apply = () => {
    applyFilters({ ...applied, loc: loc.trim(), maxRent: String(maxRent).trim(), bhk, type, furn, noBrok });
    close();
  };

  const clear = () => {
    setLoc(''); setMaxRent(''); setBhk(''); setType(''); setFurn(''); setNoBrok(false);
    applyFilters({ ...applied, loc: '', maxRent: '', bhk: '', type: '', furn: '', noBrok: false });
    close();
  };

  return (
    <>
      <div className={'drawer-ov' + (shown ? ' open' : '')} id="filterOv" onClick={close} />
      <div className={'drawer' + (shown ? ' open' : '')} id="filterDrawer" role="dialog" aria-label="Filter homes">
        <div className="d-handle" />
        <div className="drawer-hdr">
          <div className="drawer-title" style={{ marginBottom: 0 }}>Filter homes</div>
          <button type="button" className="drawer-close" onClick={close} aria-label="Close filters">✕</button>
        </div>
        <div className="f-group">
          <div className="f-label">📍 Location</div>
          <input
            className="f-input" id="f-loc" type="text" placeholder="Locality, city or PIN code (e.g. Gachibowli or 500032)"
            value={loc} onChange={(e) => setLoc(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') apply(); }}
          />
          <div className="loc-fld-hint">If no homes match this place, we show the nearest homes in the same state. If the state has no rooms, we tell you.</div>
        </div>
        <div className="f-group">
          <div className="f-label">Max monthly rent (₹)</div>
          <input className="f-input" id="f-rent" type="number" inputMode="numeric" placeholder="e.g. 30,000" value={maxRent} onChange={(e) => setMaxRent(e.target.value)} />
        </div>
        <div className="f-group">
          <div className="f-label">BHK</div>
          <Chips
            options={[{ value: '', label: 'Any' }, { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]}
            value={bhk} onChange={setBhk}
          />
        </div>
        <div className="f-group">
          <div className="f-label">Type</div>
          <Chips
            options={[{ value: '', label: 'Any' }, { value: 'Apartment', label: '🏢 Apt' }, { value: 'Villa', label: '🏡 Villa' }, { value: 'PG', label: '🛏 PG' }, { value: 'Building', label: '🏙️ Building' }]}
            value={type} onChange={setType}
          />
        </div>
        <div className="f-group">
          <div className="f-label">Furnishing</div>
          <Chips
            options={[{ value: '', label: 'Any' }, { value: 'Furnished', label: 'Furnished' }, { value: 'Semi-furnished', label: 'Semi' }, { value: 'Unfurnished', label: 'Unfurnished' }]}
            value={furn} onChange={setFurn}
          />
        </div>
        <div className="toggle-row">
          <span className="toggle-label">✓ No brokerage only</span>
          <label className="toggle">
            <input type="checkbox" id="f-nobrok" checked={noBrok} onChange={(e) => setNoBrok(e.target.checked)} />
            <div className="toggle-sl" />
          </label>
        </div>
        <button type="button" className="btn-primary" onClick={apply} style={{ marginTop: 14 }}>Apply filters</button>
        <button type="button" className="btn-ghost" onClick={clear} style={{ marginTop: 8 }}>Clear all</button>
      </div>
    </>
  );
}
