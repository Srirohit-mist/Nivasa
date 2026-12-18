import { useEffect, useRef, useState } from 'react';
import { useBackHandler } from './ui.jsx';

export default function PhotoViewer({ photos = [], index = null, title = '', onClose }) {
  const open = index != null && photos.length > 0;
  const [cur, setCur] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const touchX = useRef(null);
  const lastTap = useRef(0);

  useBackHandler(open, onClose);

  useEffect(() => {
    if (open) {
      setCur(Math.max(0, Math.min(photos.length - 1, index || 0)));
      setZoomed(false);
    }
  }, [open, index, photos.length]);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      else if (e.key === 'ArrowRight') setCur((c) => Math.min(photos.length - 1, c + 1));
      else if (e.key === 'ArrowLeft') setCur((c) => Math.max(0, c - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, photos.length, onClose]);

  if (!open) return null;

  const go = (next) => {
    setZoomed(false);
    setCur(Math.max(0, Math.min(photos.length - 1, next)));
  };

  const onImgTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 300) setZoomed((z) => !z);
    lastTap.current = now;
  };

  return (
    <div
      className="pv-ov"
      role="dialog"
      aria-modal="true"
      aria-label={title ? `${title} photo viewer` : 'Photo viewer'}
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div className="pv-top">
        <div className="pv-meta">
          <span className="pv-count">{cur + 1} / {photos.length}</span>
          {title ? <span className="pv-title">{title}</span> : null}
        </div>
        <div className="pv-actions">
          <button
            type="button"
            className="pv-btn"
            onClick={() => setZoomed((z) => !z)}
            title={zoomed ? 'Reset zoom' : 'Zoom'}
          >
            {zoomed ? '1×' : '🔍'}
          </button>
          <button type="button" className="pv-btn" onClick={onClose} aria-label="Close photo viewer">✕</button>
        </div>
      </div>

      <div
        className={'pv-stage' + (zoomed ? ' zoomed' : '')}
        onTouchStart={(e) => {
          if (zoomed) return;
          touchX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (zoomed || touchX.current == null) return;
          const dx = touchX.current - e.changedTouches[0].clientX;
          if (Math.abs(dx) > 45) go(cur + (dx > 0 ? 1 : -1));
          touchX.current = null;
        }}
        onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
      >
        <img
          key={photos[cur]}
          src={photos[cur]}
          alt={`${title || 'Photo'} ${cur + 1}`}
          className={'pv-img' + (zoomed ? ' zoomed' : '')}
          onClick={onImgTap}
          draggable={false}
        />
        {photos.length > 1 && cur > 0 && (
          <button type="button" className="pv-nav pv-prev" onClick={() => go(cur - 1)} aria-label="Previous photo">‹</button>
        )}
        {photos.length > 1 && cur < photos.length - 1 && (
          <button type="button" className="pv-nav pv-next" onClick={() => go(cur + 1)} aria-label="Next photo">›</button>
        )}
      </div>

      {photos.length > 1 && (
        <div className="pv-thumbs">
          {photos.map((src, i) => (
            <button
              type="button"
              key={src + i}
              className={'pv-thumb' + (i === cur ? ' active' : '')}
              onClick={() => go(i)}
              aria-label={`View photo ${i + 1}`}
            >
              <img src={src} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
