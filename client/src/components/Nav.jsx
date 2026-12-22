import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';
import { pushBackHandler } from '../lib/backStack.js';
import { Avatar } from './ui.jsx';
import doorwayImg from '../assets/doorway.webp';

const svgProps = {
  width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
};

const ICONS = {
  match: <svg {...svgProps}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>,
  workspace: <svg {...svgProps}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>,
  split: <svg {...svgProps}><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>,
  rent: <svg {...svgProps}><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>,
  menu: <svg {...svgProps}><line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="20" y2="17" /></svg>,
  logout: <svg {...svgProps}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>,
  login: <svg {...svgProps}><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><polyline points="10 17 15 12 10 7" /><line x1="15" y1="12" x2="3" y2="12" /></svg>,
  admin: <svg {...svgProps}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>,
  switchMode: <svg {...svgProps}><polyline points="16 3 21 3 21 8" /><line x1="4" y1="20" x2="21" y2="3" /><polyline points="21 16 21 21 16 21" /><line x1="15" y1="15" x2="21" y2="21" /><line x1="4" y1="4" x2="9" y2="9" /></svg>,
};

function NavItem({ id, active, badge, label, onClick, children, isAdd }) {
  return (
    <button type="button" id={id} className={'nav-item' + (active ? ' active' : '') + (isAdd ? ' is-add' : '')} onClick={onClick}>
      <div className="nav-icon">
        {children}
      </div>
      <span className="nav-label">{label}</span>
      {badge ? <div className="nav-badge show">{badge}</div> : null}
    </button>
  );
}

/* Bottom sheet with the links that do not fit in the main bottom bar. */
function MoreMenu({ open, onClose, items }) {
  useEffect(() => {
    if (!open) return undefined;
    const y = window.scrollY || window.pageYOffset || 0;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOv = html.style.overflow;
    const prevBodyOv = body.style.overflow;
    const prevBodyPos = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyW = body.style.width;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${y}px`;
    body.style.width = '100%';
    const unback = pushBackHandler(onClose);
    return () => {
      unback();
      html.style.overflow = prevHtmlOv;
      body.style.overflow = prevBodyOv;
      body.style.position = prevBodyPos;
      body.style.top = prevBodyTop;
      body.style.width = prevBodyW;
      window.scrollTo(0, y);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="more-ov"
      onClick={onClose}
      onWheel={(e) => { if (e.target === e.currentTarget) e.preventDefault(); }}
      onTouchMove={(e) => { if (e.target === e.currentTarget) e.preventDefault(); }}
    >
      <div className="more-sheet" role="menu" onClick={(e) => e.stopPropagation()}>
        <div className="more-handle" />
        <div className="more-title">More</div>
        {items.map((it) => (
          <button
            type="button"
            key={it.key}
            className={'more-item' + (it.danger ? ' danger' : '')}
            role="menuitem"
            onClick={() => { onClose(); it.onClick(); }}
          >
            <span className={'more-item-ico' + (it.iconClass ? ' ' + it.iconClass : '')}>{it.icon}</span>
            <span style={{ flex: 1 }}>
              {it.label}
              {it.sub ? <span className="more-item-sub">{it.sub}</span> : null}
            </span>
            {it.badge ? <span className="nav-badge show" style={{ position: 'static', top: 'auto', right: 'auto' }}>{it.badge}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TenantNav() {
  const { user, picked, saved, logout, showToast, openAuth, switchMode } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const is = (p) => pathname === p || pathname.startsWith(p + '/');

  useEffect(() => { setMoreOpen(false); }, [pathname]);

  const onLogout = () => {
    if (window.confirm('Log out of Nivasa?')) logout();
    else showToast('Logout cancelled');
  };

  const moreActive = is('/workspace') || is('/split') || is('/admin') || is('/profile');
  const profileAvatar = <Avatar user={user} className="avatar-circle more-avatar" />;
  const moreItems = [
    { key: 'profile', label: user ? (user.name || 'Profile') : 'Profile', sub: user ? `${saved.size} saved · View details & photo` : 'Log in to save homes & upload photo', icon: profileAvatar, iconClass: 'pfp', onClick: () => navigate('/profile') },
    ...(user?.isAdmin ? [{ key: 'admin', label: 'Admin console', sub: 'Manage users, bans and listings', icon: ICONS.admin, onClick: () => navigate('/admin') }] : []),
    { key: 'landlord', label: 'Switch to Landlord', sub: 'List properties and manage enquiries', icon: ICONS.switchMode, onClick: () => { if (!user) { openAuth('/landlord/add'); return; } switchMode('landlord'); } },
    { key: 'match', label: 'Perfect match', sub: 'AI picks homes for your budget', icon: ICONS.match, onClick: () => navigate('/match') },
    { key: 'workspace', label: 'Workspace', sub: 'Chats, notices and condition reports', icon: ICONS.workspace, onClick: () => navigate('/workspace') },
    { key: 'split', label: 'Rent split', sub: 'Split bills with roommates', icon: ICONS.split, onClick: () => navigate('/split') },
    user
      ? { key: 'logout', label: 'Log out', icon: ICONS.logout, danger: true, onClick: onLogout }
      : { key: 'login', label: 'Log in / Sign up', sub: 'Enquire, save and list homes', icon: ICONS.login, onClick: () => openAuth() },
  ];

  const onProfileClick = () => {
    if (!user) { openAuth('/profile'); return; }
    navigate('/profile');
  };

  return (
    <>
      <nav className="bottom-nav" id="tenant-nav">
        <div className="bottom-nav-inner">
          <button type="button" className="nav-brand" onClick={() => navigate('/discover')} aria-label="Nivasa Home">
            <span className="logo-icon nav-brand-ico">
              <img src={doorwayImg} alt="" className="brand-mark" />
            </span>
            <span className="nav-brand-txt">nivasa<span className="brand-dot">.</span></span>
          </button>
          <div className="nav-links">
            <NavItem id="nav-home" active={is('/discover')} label="Discover" onClick={() => navigate('/discover')}>
              <svg {...svgProps}><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
            </NavItem>
            <NavItem id="nav-map" active={is('/map')} label="Map" onClick={() => navigate('/map')}>
              <svg {...svgProps}><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" /><line x1="9" y1="3" x2="9" y2="18" /><line x1="15" y1="6" x2="15" y2="21" /></svg>
            </NavItem>
            <NavItem id="nav-match" active={is('/match')} label="Match" onClick={() => navigate('/match')}>
              {ICONS.match}
            </NavItem>
            <NavItem id="nav-compare" active={is('/compare')} badge={picked.size || ''} label="Compare" onClick={() => navigate('/compare')}>
              <svg {...svgProps}><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>
            </NavItem>
            <NavItem id="nav-ws-desk" active={is('/workspace')} label="Workspace" onClick={() => navigate('/workspace')}>
              {ICONS.workspace}
            </NavItem>
            <NavItem id="nav-split-desk" active={is('/split')} label="Split" onClick={() => navigate('/split')}>
              {ICONS.split}
            </NavItem>
            <NavItem id="nav-more" active={moreActive || moreOpen} label="Menu" onClick={() => setMoreOpen(true)}>
              {ICONS.menu}
            </NavItem>
          </div>
          <div className="nav-right">
            {user?.isAdmin && (
              <button type="button" className={'nav-capsule' + (is('/admin') ? ' solid' : '')} onClick={() => navigate('/admin')}>
                Admin
              </button>
            )}
            <button
              type="button"
              className="nav-capsule"
              onClick={() => { if (!user) { openAuth('/landlord/add'); return; } switchMode('landlord'); }}
            >
              Landlord
            </button>
            {user ? (
              <button type="button" className="nav-capsule" onClick={onLogout}>Log out</button>
            ) : (
              <button type="button" className="nav-capsule solid" onClick={() => openAuth()}>Log in</button>
            )}
            <button
              type="button"
              id="nav-profile-right"
              className={'nav-avatar-btn' + (is('/profile') ? ' active' : '')}
              onClick={onProfileClick}
              aria-label="Profile"
              title={user ? `${user.name || 'Profile'} — View profile` : 'Profile & Sign in'}
            >
              <Avatar user={user} className="avatar-circle nav-avatar-img" />
              {saved.size > 0 && <span className="nav-avatar-dot">{saved.size}</span>}
            </button>
          </div>
        </div>
      </nav>
      <MoreMenu open={moreOpen} onClose={() => setMoreOpen(false)} items={moreItems} />
    </>
  );
}

export function LandlordNav() {
  const { user, llEnquiries, logout, showToast, switchMode } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const pending = llEnquiries.filter((e) => e.status !== 'accepted' && e.status !== 'rejected').length;
  const is = (p) => (p === '/landlord' ? pathname === '/landlord' : pathname === p || pathname.startsWith(p + '/'));

  useEffect(() => { setMoreOpen(false); }, [pathname]);

  const onLogout = () => {
    if (window.confirm('Log out of Nivasa?')) logout();
    else showToast('Logout cancelled');
  };

  const moreActive = is('/landlord/workspace') || is('/landlord/rent') || is('/admin') || is('/profile');
  const moreItems = [
    { key: 'profile', label: user ? (user.name || 'Profile') : 'Profile', sub: user?.avatarUrl ? 'View profile & photo' : 'View profile · add your photo', icon: <Avatar user={user} className="avatar-circle more-avatar" />, iconClass: 'pfp', onClick: () => navigate('/profile') },
    ...(user?.isAdmin ? [{ key: 'admin', label: 'Admin console', sub: 'Manage users, bans and listings', icon: ICONS.admin, onClick: () => navigate('/admin') }] : []),
    { key: 'tenant', label: 'Switch to Tenant', sub: 'Browse homes and map view', icon: ICONS.switchMode, onClick: () => switchMode('tenant') },
    { key: 'workspace', label: 'Workspace', sub: 'Tenant chats and condition reports', icon: ICONS.workspace, onClick: () => navigate('/landlord/workspace') },
    { key: 'rent', label: 'Rent records', sub: 'Expected monthly income', icon: ICONS.rent, onClick: () => navigate('/landlord/rent') },
    { key: 'logout', label: 'Log out', icon: ICONS.logout, danger: true, onClick: onLogout },
  ];

  return (
    <>
      <nav className="bottom-nav" id="landlord-nav">
        <div className="bottom-nav-inner">
          <button type="button" className="nav-brand" onClick={() => navigate('/landlord')} aria-label="Nivasa Landlord Home">
            <span className="logo-icon nav-brand-ico">
              <img src={doorwayImg} alt="" className="brand-mark" />
            </span>
            <span className="nav-brand-txt">nivasa<span className="brand-dot">.</span></span>
          </button>
          <div className="nav-links">
            <NavItem id="nav-ll-home" active={is('/landlord')} label="Dashboard" onClick={() => navigate('/landlord')}>
              <svg {...svgProps}><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></svg>
            </NavItem>
            <NavItem id="nav-ll-listings" active={is('/landlord/listings')} label="Listings" onClick={() => navigate('/landlord/listings')}>
              <svg {...svgProps}><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
            </NavItem>
            <NavItem id="nav-ll-add" isAdd active={is('/landlord/add')} label="Add" onClick={() => navigate('/landlord/add')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            </NavItem>
            <NavItem id="nav-ll-enquiries" active={is('/landlord/enquiries')} badge={pending || ''} label="Enquiries" onClick={() => navigate('/landlord/enquiries')}>
              <svg {...svgProps}><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
            </NavItem>
            <NavItem id="nav-ll-ws-desk" active={is('/landlord/workspace')} label="Workspace" onClick={() => navigate('/landlord/workspace')}>
              {ICONS.workspace}
            </NavItem>
            <NavItem id="nav-ll-rent-desk" active={is('/landlord/rent')} label="Rent" onClick={() => navigate('/landlord/rent')}>
              {ICONS.rent}
            </NavItem>
            <NavItem id="nav-ll-more" active={moreActive || moreOpen} label="Menu" onClick={() => setMoreOpen(true)}>
              {ICONS.menu}
            </NavItem>
          </div>
          <div className="nav-right">
            {user?.isAdmin && (
              <button type="button" className={'nav-capsule' + (is('/admin') ? ' solid' : '')} onClick={() => navigate('/admin')}>
                Admin
              </button>
            )}
            <button type="button" className="nav-capsule" onClick={() => switchMode('tenant')}>
              Tenant
            </button>
            <button type="button" className="nav-capsule" onClick={onLogout}>Log out</button>
            <button
              type="button"
              id="nav-ll-profile-right"
              className={'nav-avatar-btn' + (is('/profile') ? ' active' : '')}
              onClick={() => navigate('/profile')}
              aria-label="Profile"
              title={user ? `${user.name || 'Profile'} — View profile` : 'Profile'}
            >
              <Avatar user={user} className="avatar-circle nav-avatar-img" />
            </button>
          </div>
        </div>
      </nav>
      <MoreMenu open={moreOpen} onClose={() => setMoreOpen(false)} items={moreItems} />
    </>
  );
}

export function CompareBar() {
  const { picked } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (!picked.size || pathname.startsWith('/compare') || pathname.startsWith('/map') || pathname.startsWith('/property/') || pathname.startsWith('/admin')) return null;
  return (
    <div className="cbar show" id="cbar">
      <span style={{ fontSize: 13, fontWeight: 600 }}>{picked.size} home{picked.size !== 1 ? 's' : ''} selected</span>
      <button type="button" className="cbar-btn" onClick={() => navigate('/compare')}>Compare →</button>
    </div>
  );
}
