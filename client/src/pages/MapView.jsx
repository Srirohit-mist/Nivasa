import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import L from 'leaflet';
import { useApp } from '../state/AppContext.jsx';
import { inr, TI } from '../lib/format.js';
import { Photo } from '../components/ui.jsx';

export default function MapView() {
  const { listings, addRecent } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const mapRef = useRef(null);
  const mapElRef = useRef(null);
  const markersRef = useRef([]);
  const navRef = useRef({ navigate, location });
  navRef.current = { navigate, location };
  const [activeId, setActiveId] = useState(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => {
    if (mapRef.current || !mapElRef.current) return undefined;
    const map = L.map(mapElRef.current, { zoomControl: false }).setView([17.4431, 78.3756], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '' }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);
    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 120);
    return () => {
      clearTimeout(t);
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    listings.forEach((l) => {
      if (!l.lat) return;
      const icon = L.divIcon({
        className: '',
        html: `<div class="price-pin" style="position:relative">₹${Math.round(l.rent / 1000)}k</div>`,
        iconSize: [60, 30],
        iconAnchor: [30, 30],
      });
      const m = L.marker([l.lat, l.lng], { icon }).addTo(map);
      m.on('click', () => {
        setActiveId(l.id);
        addRecent(l.id);
        const { navigate: nav, location: loc } = navRef.current;
        nav(`/property/${l.id}`, { state: { backgroundLocation: loc } });
      });
      markersRef.current.push(m);
    });
  }, [listings, addRecent]);

  return (
    <div id="view-map" className="view active" style={{ paddingBottom: 0 }}>
      <div className="tab-hdr" style={{ background: 'linear-gradient(160deg,var(--forest2),var(--forest3))', padding: '48px 20px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div><div className="tab-ey">Hyderabad</div><div className="tab-ttl"><strong>Map</strong> view</div></div>
          <div style={{ background: 'rgba(127,185,154,.25)', color: 'var(--mint)', font: "700 12px 'Inter',sans-serif", padding: '5px 11px', borderRadius: 999 }}>{listings.length} homes</div>
        </div>
      </div>
      <div id="mapview" ref={mapElRef} />
      <div className="map-list-strip" id="mapListStrip">
        {listings.map((l) => (
          <div
            className={'map-mini-card' + (activeId === l.id ? ' active' : '')}
            key={l.id}
            onClick={() => {
              if (mapRef.current && l.lat) mapRef.current.flyTo([l.lat, l.lng], 15, { duration: 0.8 });
              setActiveId(l.id);
            }}
          >
            <div className="map-mini-thumb">{TI[l.type] || '🏠'}<Photo src={l.photoUrls && l.photoUrls[0]} alt={l.title} /></div>
            <div className="map-mini-name">{l.title}</div>
            <div className="map-mini-loc">📍 {l.locality}</div>
            <div className="map-mini-price">{inr(l.rent)}/mo</div>
          </div>
        ))}
      </div>
    </div>
  );
}
