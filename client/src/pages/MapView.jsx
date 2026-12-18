import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import L from 'leaflet';
import { useApp } from '../state/AppContext.jsx';
import { inr, TI } from '../lib/format.js';
import { Photo } from '../components/ui.jsx';

/* Remember the last map position so that Back from a listing returns to the same view. */
let savedView = null;

export default function MapView() {
  const { listings, addRecent } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const mapRef = useRef(null);
  const mapElRef = useRef(null);
  const markersRef = useRef([]);
  const [activeId, setActiveId] = useState(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => {
    if (mapRef.current || !mapElRef.current) return undefined;
    const map = L.map(mapElRef.current, { zoomControl: false })
      .setView(savedView ? [savedView.lat, savedView.lng] : [17.4431, 78.3756], savedView ? savedView.zoom : 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '' }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);
    map.on('moveend', () => {
      const c = map.getCenter();
      savedView = { lat: c.lat, lng: c.lng, zoom: map.getZoom() };
    });
    mapRef.current = map;
    const t1 = setTimeout(() => map.invalidateSize(), 80);
    const t2 = setTimeout(() => map.invalidateSize(), 320);
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => map.invalidateSize());
      ro.observe(mapElRef.current);
    }
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (ro) ro.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  /* Open the listing as a full page. Back (button or Android back) returns to the map. */
  const openListing = (l) => {
    setActiveId(l.id);
    addRecent(l.id);
    navigate(`/property/${l.id}`, { state: { from: location.pathname } });
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    listings.forEach((l) => {
      if (!l.lat) return;
      const icon = L.divIcon({
        className: '',
        html: `<div class="price-pin${activeId === l.id ? ' sel' : ''}" style="position:relative">₹${Math.round(l.rent / 1000)}k</div>`,
        iconSize: [60, 30],
        iconAnchor: [30, 30],
      });
      const m = L.marker([l.lat, l.lng], { icon }).addTo(map);
      m.on('click', () => openListing(l));
      markersRef.current.push(m);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings, activeId]);

  return (
    <div id="view-map" className="view active map-locked">
      <div className="tab-hdr" style={{ background: 'linear-gradient(160deg,var(--forest2),var(--forest3))', paddingBottom: 14, flexShrink: 0 }}>
        <div className="hdr-inner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="hdr-page-badge" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </span>
            <div><div className="tab-ey" style={{ marginBottom: 2 }}>Hyderabad</div><div className="tab-ttl" style={{ fontSize: 22 }}><strong>Map</strong> view</div></div>
          </div>
          <div style={{ background: 'rgba(127,185,154,.25)', color: 'var(--mint)', font: "700 12px var(--font-sans)", padding: '5px 11px', borderRadius: 999, flexShrink: 0 }}>{listings.length} homes</div>
        </div>
      </div>
      <div className="map-body">
        <div id="mapview" ref={mapElRef} />
        <div className="map-list-strip" id="mapListStrip">
          {listings.map((l) => (
            <div
              className={'map-mini-card' + (activeId === l.id ? ' active' : '')}
              key={l.id}
              onClick={() => openListing(l)}
            >
              <div className="map-mini-thumb">{TI[l.type] || '🏠'}<Photo src={l.photoUrls && l.photoUrls[0]} alt={l.title} /></div>
              <div className="map-mini-body">
                <div className="map-mini-name">{l.title}</div>
                <div className="map-mini-loc">📍 {l.locality} · {l.bhk} BHK</div>
                <div className="map-mini-price">{inr(l.rent)}/mo</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
