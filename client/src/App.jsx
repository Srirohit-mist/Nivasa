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
import Split, { SplitJoin } from './pages/Split.jsx';
import Agreement from './pages/Agreement.jsx';
import Condition from './pages/Condition.jsx';
import Workspace from './pages/Workspace.jsx';
import Admin from './pages/Admin.jsx';
import { LandlordAdd, LandlordEnquiries, LandlordHome, LandlordListings, LandlordRent } from './pages/Landlord.jsx';
import PropertySheet from './components/PropertySheet.jsx';
import EnquiryModal from './components/EnquiryModal.jsx';
import doorwayImg from './assets/doorway.webp';

/* Cinematic entry: the vintage doorway is drawn in, lit, then its doors open
   into warm ivory light before the app is revealed. Plays on a fresh open,
   refresh or app launch — never on internal route changes. */
function BrandSplash({ mode = 'launch', ready = true, onDone }) {
  const [phase, setPhase] = useState(1);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const [reduce] = useState(() => (
    typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ));

  useEffect(() => {
    if (reduce) return undefined;
    const times = mode === 'login' ? [380, 800, 1220] : [780, 1460, 2120];
    const timers = [
      setTimeout(() => setPhase(2), times[0]),
      setTimeout(() => setPhase(3), times[1]),
      setTimeout(() => setPhase(4), times[2]),
    ];
    return () => timers.forEach(clearTimeout);
  }, [mode, reduce]);

  useEffect(() => {
    if (!ready) return undefined;
    if (reduce) {
      const t = setTimeout(() => doneRef.current?.(), 120);
      return () => clearTimeout(t);
    }
    if (phase !== 4) return undefined;
    const t = setTimeout(() => doneRef.current?.(), mode === 'login' ? 420 : 560);
    return () => clearTimeout(t);
  }, [ready, phase, mode, reduce]);

  return (
    <div className={'cine-fx phase-' + phase + ' mode-' + mode + (reduce ? ' cine-static' : '')} aria-hidden="true">
      <div className="cine-bg" />
      <div className="cine-glow" />
      <div className="cine-frame">
        <svg className="cine-arch" viewBox="0 0 420 420" fill="none" aria-hidden="true">
          <path className="cine-arch-line" d="M126 344V206a84 84 0 0 1 168 0v138" />
          <path className="cine-arch-line delay" d="M104 344V206a106 106 0 0 1 212 0v138" />
          <path className="cine-arch-base" d="M86 344h248M104 360h212" />
          <path className="cine-arch-keystone" d="M196 122h28l-6 22h-16z" />
        </svg>
        <div className="cine-art">
          <img src={doorwayImg} alt="" className="cine-doorway" draggable="false" />
          <div className="cine-lantern" />
          <div className="cine-doorway-light" />
          <div className="cine-door cine-door-l" />
          <div className="cine-door cine-door-r" />
        </div>
        <div className="cine-brand">
          <div className="cine-word">nivasa<span className="cine-dot">.</span></div>
          <div className="cine-tag">{mode === 'login' ? 'Welcome home' : 'A smarter way to find home'}</div>
        </div>
      </div>
      <div className="cine-veil" />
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
  const { user, authLoading, needsProfile, authOpen, showToast, mode } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const locRef = useRef(location);
  locRef.current = location;
  const userRef = useRef(user);
  userRef.current = user;
  const modeRef = useRef(mode);
  modeRef.current = mode;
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
      const home = u && modeRef.current === 'landlord' ? '/landlord' : '/discover';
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

  /* One account can use both modes. The saved mode decides which navigation
     shows; landlord-only URLs also switch to landlord mode. */
  const isLandlord = !!user && mode === 'landlord';
  const fallback = isLandlord ? '/landlord' : '/discover';
  const home = user ? (mode === 'landlord' ? '/landlord' : '/discover') : '/discover';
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
              <Route path="/split/join/:token" element={<SplitJoin />} />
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
