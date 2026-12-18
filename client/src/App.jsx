import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { AppProvider, useApp } from './state/AppContext.jsx';
import { runBackHandler } from './lib/backStack.js';
import AuthScreen from './components/AuthScreen.jsx';
import GoogleFinish from './components/GoogleFinish.jsx';
import { CompareBar, LandlordNav, TenantNav } from './components/Nav.jsx';
import { Toast } from './components/ui.jsx';
import Discover from './pages/Discover.jsx';
import FilterDrawer from './pages/FilterDrawer.jsx';
import MapView from './pages/MapView.jsx';
import Match from './pages/Match.jsx';
import Compare from './pages/Compare.jsx';
import Profile from './pages/Profile.jsx';
import Split from './pages/Split.jsx';
import Agreement from './pages/Agreement.jsx';
import Condition from './pages/Condition.jsx';
import Workspace from './pages/Workspace.jsx';
import Admin from './pages/Admin.jsx';
import { LandlordAdd, LandlordEnquiries, LandlordHome, LandlordListings, LandlordRent } from './pages/Landlord.jsx';
import PropertySheet from './components/PropertySheet.jsx';
import EnquiryModal from './components/EnquiryModal.jsx';

function BrandSplash({ mode = 'launch', ready = true, onDone }) {
  const [phase, setPhase] = useState('enter');
  const [glideStyle, setGlideStyle] = useState(null);
  const [irisVars, setIrisVars] = useState({ '--tx': '14%', '--ty': '10%' });
  const logoRef = useRef(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const t0 = requestAnimationFrame(() => setPhase('hold'));
    return () => cancelAnimationFrame(t0);
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    const holdMs = mode === 'login' ? 720 : 880;
    const t1 = setTimeout(() => {
      const candidates = [...document.querySelectorAll('.logo-row, .nav-brand, .hdr-home-btn')];
      const target = candidates.find((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      const rect = target?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = cx - (window.innerWidth / 2);
        const dy = cy - (window.innerHeight / 2);
        setIrisVars({ '--tx': `${Math.round(cx)}px`, '--ty': `${Math.round(cy)}px` });
        setGlideStyle({
          transform: `translate3d(calc(-50% + ${dx}px), calc(-50% + ${dy}px), 0) scale(1)`,
        });
      } else {
        setIrisVars({ '--tx': '68px', '--ty': '62px' });
        setGlideStyle({
          transform: 'translate3d(calc(-50vw + 68px), calc(-50vh + 62px), 0) scale(1)',
        });
      }
      setPhase('glide');
    }, holdMs);

    const t2 = setTimeout(() => setPhase('fade'), holdMs + 420);
    const t3 = setTimeout(() => doneRef.current?.(), holdMs + 560);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [ready, mode]);

  return (
    <div className={'launch-fx phase-' + phase} style={irisVars} aria-hidden="true">
      <div className="launch-bg">
        <div className="launch-orb orb-mint" />
        <div className="launch-orb orb-gold" />
        <div className="launch-grid-lines" />
      </div>
      <div className="launch-ring ring-outer" />
      <div className="launch-ring ring-orbit" />
      <div className="launch-ring ring-pulse" />
      {mode === 'login' && <div className="launch-check">✓</div>}
      <div
        ref={logoRef}
        className="launch-logo"
        style={phase === 'glide' || phase === 'fade' ? glideStyle || undefined : undefined}
      >
        <div className="logo-icon launch-icon">
          <span className="launch-shimmer" />
          <svg width="20" height="20" viewBox="0 0 36 36" fill="none">
            <path className="launch-house-stroke" d="M8 17.5 18 9l10 8.5V28h-6v-6h-8v6H8z" />
            <path className="launch-house-fill" d="M8 17.5 18 9l10 8.5V28h-6v-6h-8v6H8z" fill="#F5EFE6" />
          </svg>
        </div>
        <span className="logo-text launch-text">
          nivasa<span className="launch-dot">.</span>
        </span>
      </div>
      <div className="launch-caption">
        <div className="launch-msg">{mode === 'login' ? 'Welcome home' : 'Apna ghar · Bilkul set hai'}</div>
        <div className="launch-bar"><span className="launch-bar-fill" /></div>
      </div>
    </div>
  );
}

/* Browsing is free. This gate shows only on pages that need an account. */
function LoginGate() {
  const { openAuth } = useApp();
  const navigate = useNavigate();
  return (
    <div className="gate-wrap">
      <div className="gate-card">
        <div style={{ fontSize: 42, marginBottom: 8 }}>🔐</div>
        <div className="gate-ttl">Log in to continue</div>
        <p className="gate-sub">
          Searching homes is free. Log in only when you want to enquire, open a property workspace, or list your property.
        </p>
        <button type="button" className="btn-primary" onClick={() => openAuth()}>Log in or create account</button>
        <button type="button" className="btn-ghost" style={{ marginTop: 8 }} onClick={() => navigate('/discover')}>← Continue browsing</button>
      </div>
    </div>
  );
}

function Authed({ children }) {
  const { user, authLoading } = useApp();
  if (authLoading) return null;
  if (user) return children;
  return <LoginGate />;
}

function AdminOnly({ children }) {
  const { user, authLoading } = useApp();
  if (authLoading) return null;
  if (!user) return <LoginGate />;
  if (!user.isAdmin) return <Navigate to="/discover" replace />;
  return children;
}

function Shell() {
  const { user, authLoading, needsProfile, authOpen, showToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const locRef = useRef(location);
  locRef.current = location;
  const userRef = useRef(user);
  userRef.current = user;
  const lastBack = useRef(0);

  const [showLaunch, setShowLaunch] = useState(true);
  const [showIntro, setShowIntro] = useState(false);
  const prevUserRef = useRef(user);
  const prevLoadingRef = useRef(authLoading);
  const bootOAuthRef = useRef(
    typeof window !== 'undefined' && (window.location.pathname === '/auth/google' || /(?:^|[#?&])(access_token|code)=/.test(window.location.search + window.location.hash)),
  );
  const closeLaunch = useCallback(() => setShowLaunch(false), []);
  const closeIntro = useCallback(() => setShowIntro(false), []);
  useEffect(() => {
    const wasLoading = prevLoadingRef.current;
    const hadUser = prevUserRef.current;
    if (!hadUser && user && (!wasLoading || bootOAuthRef.current)) {
      bootOAuthRef.current = false;
      if (!showLaunch) setShowIntro(true);
    }
    prevUserRef.current = user;
    prevLoadingRef.current = authLoading;
  }, [user, authLoading, showLaunch]);

  /* Android hardware back button:
     - close a modal first
     - otherwise go back through in-app history
     - on the home screen, press back twice to go to the phone home screen */
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let handle = null;
    let cancelled = false;
    const listening = CapApp.addListener('backButton', () => {
      if (runBackHandler()) return;
      const u = userRef.current;
      const now = Date.now();
      const path = locRef.current.pathname;
      const home = u && path.startsWith('/landlord') ? '/landlord' : '/discover';
      if (!u && path === '/discover') {
        if (now - lastBack.current < 2000) CapApp.minimizeApp();
        else { lastBack.current = now; showToast('Press back again to go home'); }
        return;
      }
      if (path !== home) {
        if (window.history.state?.idx > 0) navigate(-1);
        else navigate(home, { replace: true });
        return;
      }
      if (now - lastBack.current < 2000) CapApp.minimizeApp();
      else { lastBack.current = now; showToast('Press back again to go home'); }
    });
    listening.then((h) => {
      if (cancelled) h.remove();
      else handle = h;
    });
    return () => {
      cancelled = true;
      if (handle) handle.remove();
    };
  }, [navigate, showToast]);

  /* One account can use both modes. The URL decides the active mode:
     /landlord* is landlord mode, every other path is tenant mode. */
  const isLandlord = !!user && location.pathname.startsWith('/landlord');
  const fallback = isLandlord ? '/landlord' : '/discover';
  const lastMode = (() => { try { return localStorage.getItem('niv_last_mode'); } catch { return null; } })();
  const home = user ? ((lastMode || user.role) === 'landlord' ? '/landlord' : '/discover') : '/discover';
  const bg = location.state?.backgroundLocation;
  const routeKey = bg ? bg.pathname : location.pathname;

  useLayoutEffect(() => {
    if (!bg) window.scrollTo(0, 0);
  }, [location.pathname, bg]);

  return (
    <>
      {!authLoading && (
        <>
          <div key={routeKey} className="route-stage">
            <Routes location={bg || location}>
              <Route path="/" element={<Navigate to={home} replace />} />
              <Route path="/discover" element={<Discover splashBusy={showLaunch || showIntro} />} />
              <Route path="/discover/filters" element={<><Discover splashBusy={showLaunch || showIntro} /><FilterDrawer /></>} />
              <Route path="/map" element={<MapView />} />
              <Route path="/match" element={<Match />} />
              <Route path="/compare" element={<Compare />} />
              <Route path="/split" element={<Split />} />
              <Route path="/agreement" element={<Agreement />} />
              <Route path="/profile" element={<Authed><Profile /></Authed>} />
              <Route path="/condition" element={<Authed><Condition /></Authed>} />
              <Route path="/workspace" element={<Authed><Workspace /></Authed>} />
              <Route path="/admin" element={<AdminOnly><Admin /></AdminOnly>} />
              <Route path="/landlord" element={<Authed><LandlordHome /></Authed>} />
              <Route path="/landlord/listings" element={<Authed><LandlordListings /></Authed>} />
              <Route path="/landlord/enquiries" element={<Authed><LandlordEnquiries /></Authed>} />
              <Route path="/landlord/add" element={<Authed><LandlordAdd /></Authed>} />
              <Route path="/landlord/rent" element={<Authed><LandlordRent /></Authed>} />
              <Route path="/landlord/workspace" element={<Authed><Workspace /></Authed>} />
              <Route path="/property/:id" element={<PropertySheet />} />
              <Route path="/property/:id/enquire" element={<Authed><PropertySheet /><EnquiryModal /></Authed>} />
              <Route path="*" element={<Navigate to={fallback} replace />} />
            </Routes>
          </div>

          {bg && (
            <Routes>
              <Route path="/property/:id" element={<PropertySheet />} />
              <Route path="/property/:id/enquire" element={<><PropertySheet /><EnquiryModal /></>} />
              <Route path="/discover/filters" element={<FilterDrawer />} />
            </Routes>
          )}

          {isLandlord ? <LandlordNav /> : <TenantNav />}
          {!isLandlord && <CompareBar />}
          {needsProfile && <GoogleFinish />}
          {!user && authOpen && <AuthScreen />}
        </>
      )}
      {showLaunch && <BrandSplash mode="launch" ready={!authLoading} onDone={closeLaunch} />}
      {!showLaunch && showIntro && <BrandSplash mode="login" ready onDone={closeIntro} />}
      <Toast />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
