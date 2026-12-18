import { useCallback, useEffect, useRef, useState } from 'react';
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

function BootSplash() {
  return (
    <div className="boot">
      <div className="boot-logo">nivasa.</div>
      <div className="boot-spin" />
      <div className="boot-sub">Preparing your home search…</div>
    </div>
  );
}

/* Welcome animation after a successful log in / sign up.
   The logo starts in the middle of the screen, then glides to the top-left
   header spot while the backdrop fades out. Works in the app and the browser. */
function LoginIntro({ onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 1900);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="login-fx" aria-hidden="true">
      <div className="login-fx-bg" />
      <div className="login-fx-ring" />
      <div className="login-fx-check">✓</div>
      <div className="login-fx-logo">
        <div className="login-fx-icon">
          <svg width="26" height="26" viewBox="0 0 36 36" fill="none"><path d="M8 17.5 18 9l10 8.5V28h-6v-6h-8v6H8z" fill="#F5EFE6" /></svg>
        </div>
        <span className="login-fx-text">nivasa.</span>
      </div>
      <div className="login-fx-msg">Welcome home</div>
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
  if (authLoading) return <BootSplash />;
  if (user) return children;
  return <LoginGate />;
}

function AdminOnly({ children }) {
  const { user, authLoading } = useApp();
  if (authLoading) return <BootSplash />;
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

  /* Show the welcome animation only on a fresh login, not on app boot.
     A web Google sign-in returns to /auth/google, so that counts as a login too. */
  const [showIntro, setShowIntro] = useState(false);
  const prevUserRef = useRef(user);
  const prevLoadingRef = useRef(authLoading);
  const bootOAuthRef = useRef(
    typeof window !== 'undefined' && (window.location.pathname === '/auth/google' || /(?:^|[#?&])(access_token|code)=/.test(window.location.search + window.location.hash)),
  );
  const closeIntro = useCallback(() => setShowIntro(false), []);
  useEffect(() => {
    const wasLoading = prevLoadingRef.current;
    const hadUser = prevUserRef.current;
    if (!hadUser && user && (!wasLoading || bootOAuthRef.current)) {
      bootOAuthRef.current = false;
      setShowIntro(true);
    }
    prevUserRef.current = user;
    prevLoadingRef.current = authLoading;
  }, [user, authLoading]);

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

  if (authLoading) return <BootSplash />;

  /* One account can use both modes. The URL decides the active mode:
     /landlord* is landlord mode, every other path is tenant mode. */
  const isLandlord = !!user && location.pathname.startsWith('/landlord');
  const fallback = isLandlord ? '/landlord' : '/discover';
  const lastMode = (() => { try { return localStorage.getItem('niv_last_mode'); } catch { return null; } })();
  const home = user ? ((lastMode || user.role) === 'landlord' ? '/landlord' : '/discover') : '/discover';
  const bg = location.state?.backgroundLocation;

  return (
    <>
      <Routes location={bg || location}>
        <Route path="/" element={<Navigate to={home} replace />} />
        <Route path="/discover" element={<Discover />} />
        <Route path="/discover/filters" element={<><Discover /><FilterDrawer /></>} />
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
      {showIntro && <LoginIntro onDone={closeIntro} />}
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
