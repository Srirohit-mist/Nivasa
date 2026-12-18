import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext.jsx';

const svgProps = {
  width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
};

function NavItem({ id, active, badge, label, onClick, children, labelStyle }) {
  return (
    <button type="button" id={id} className={'nav-item' + (active ? ' active' : '')} onClick={onClick}>
      <div className="nav-icon" style={id === 'nav-ll-add' ? { width: 38, height: 38, background: 'var(--gold)', borderRadius: '50%', marginTop: -12, boxShadow: '0 4px 14px rgba(192,155,64,.5)' } : undefined}>
        {children}
      </div>
      <span className="nav-label" style={labelStyle}>{label}</span>
      {badge ? <div className="nav-badge show">{badge}</div> : null}
    </button>
  );
}

export function TenantNav() {
  const { picked, saved } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const is = (p) => pathname === p || pathname.startsWith(p + '/');

  return (
    <nav className="bottom-nav" id="tenant-nav">
      <NavItem id="nav-home" active={is('/discover')} label="Discover" onClick={() => navigate('/discover')}>
        <svg {...svgProps}><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
      </NavItem>
      <NavItem id="nav-map" active={is('/map')} label="Map" onClick={() => navigate('/map')}>
        <svg {...svgProps}><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" /><line x1="9" y1="3" x2="9" y2="18" /><line x1="15" y1="6" x2="15" y2="21" /></svg>
      </NavItem>
      <NavItem id="nav-match" active={is('/match')} label="Match" onClick={() => navigate('/match')}>
        <svg {...svgProps}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>
      </NavItem>
      <NavItem id="nav-compare" active={is('/compare')} badge={picked.size || ''} label="Compare" onClick={() => navigate('/compare')}>
        <svg {...svgProps}><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>
      </NavItem>
      <NavItem id="nav-workspace" active={is('/workspace')} label="Workspace" onClick={() => navigate('/workspace')}>
        <svg {...svgProps}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
      </NavItem>
      <NavItem id="nav-split" active={is('/split')} label="Split" onClick={() => navigate('/split')}>
        <svg {...svgProps}><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
      </NavItem>
      <NavItem id="nav-profile" active={is('/profile')} badge={saved.size || ''} label="Profile" onClick={() => navigate('/profile')}>
        <svg {...svgProps}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
      </NavItem>
    </nav>
  );
}

export function LandlordNav() {
  const { llEnquiries, logout, showToast } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const pending = llEnquiries.filter((e) => e.status !== 'accepted' && e.status !== 'rejected').length;
  const is = (p) => (p === '/landlord' ? pathname === '/landlord' : pathname === p || pathname.startsWith(p + '/'));

  const onLogout = () => {
    if (window.confirm('Log out of Nivasa?')) logout();
    else showToast('Logout cancelled');
  };

  return (
    <nav className="bottom-nav" id="landlord-nav">
      <NavItem id="nav-ll-home" active={is('/landlord')} label="Dashboard" onClick={() => navigate('/landlord')}>
        <svg {...svgProps}><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></svg>
      </NavItem>
      <NavItem id="nav-ll-listings" active={is('/landlord/listings')} label="Listings" onClick={() => navigate('/landlord/listings')}>
        <svg {...svgProps}><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
      </NavItem>
      <NavItem id="nav-ll-add" active={is('/landlord/add')} label="Add" labelStyle={{ marginTop: 4 }} onClick={() => navigate('/landlord/add')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
      </NavItem>
      <NavItem id="nav-ll-enquiries" active={is('/landlord/enquiries')} badge={pending || ''} label="Enquiries" onClick={() => navigate('/landlord/enquiries')}>
        <svg {...svgProps}><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
      </NavItem>
      <NavItem id="nav-ll-workspace" active={is('/landlord/workspace')} label="Workspace" onClick={() => navigate('/landlord/workspace')}>
        <svg {...svgProps}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
      </NavItem>
      <NavItem id="nav-ll-rent" active={is('/landlord/rent')} label="Rent" onClick={() => navigate('/landlord/rent')}>
        <svg {...svgProps}><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
      </NavItem>
      <NavItem id="nav-ll-logout" label="Log out" labelStyle={{ color: 'var(--err)' }} onClick={onLogout}>
        <svg {...svgProps} style={{ color: 'var(--err)' }}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
      </NavItem>
    </nav>
  );
}

export function CompareBar() {
  const { picked } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (!picked.size || pathname.startsWith('/compare')) return null;
  return (
    <div className="cbar show" id="cbar">
      <span style={{ fontSize: 13, fontWeight: 600 }}>{picked.size} home{picked.size !== 1 ? 's' : ''} selected</span>
      <button type="button" className="cbar-btn" onClick={() => navigate('/compare')}>Compare →</button>
    </div>
  );
}
