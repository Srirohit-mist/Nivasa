import { useEffect, useRef } from 'react';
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

function Shell() {
  const { user, authLoading, needsProfile, showToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const locRef = useRef(location);
  locRef.current = location;
  const userRef = useRef(user);
  userRef.current = user;
  const lastBack = useRef(0);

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
      if (!u) {
        if (now - lastBack.current < 2000) CapApp.minimizeApp();
        else { lastBack.current = now; showToast('Press back again to go home'); }
        return;
      }
      const path = locRef.current.pathname;
      const home = u.role === 'landlord' ? '/landlord' : '/discover';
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

  if (!user) {
    return (
      <>
        {needsProfile ? <GoogleFinish /> : <AuthScreen />}
        <Toast />
      </>
    );
  }

  const isLandlord = user.role === 'landlord';
  const fallback = isLandlord ? '/landlord' : '/discover';
  const bg = location.state?.backgroundLocation;

  return (
    <>
      <Routes location={bg || location}>
        <Route path="/" element={<Navigate to={fallback} replace />} />
        {isLandlord ? (
          <>
            <Route path="/landlord" element={<LandlordHome />} />
            <Route path="/landlord/listings" element={<LandlordListings />} />
            <Route path="/landlord/enquiries" element={<LandlordEnquiries />} />
            <Route path="/landlord/add" element={<LandlordAdd />} />
            <Route path="/landlord/rent" element={<LandlordRent />} />
            <Route path="/condition" element={<Condition />} />
            <Route path="/property/:id" element={<PropertySheet />} />
            <Route path="/property/:id/enquire" element={<><PropertySheet /><EnquiryModal /></>} />
          </>
        ) : (
          <>
            <Route path="/discover" element={<Discover />} />
            <Route path="/discover/filters" element={<><Discover /><FilterDrawer /></>} />
            <Route path="/map" element={<MapView />} />
            <Route path="/match" element={<Match />} />
            <Route path="/compare" element={<Compare />} />
            <Route path="/split" element={<Split />} />
            <Route path="/agreement" element={<Agreement />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/condition" element={<Condition />} />
            <Route path="/property/:id" element={<PropertySheet />} />
            <Route path="/property/:id/enquire" element={<><PropertySheet /><EnquiryModal /></>} />
          </>
        )}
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
