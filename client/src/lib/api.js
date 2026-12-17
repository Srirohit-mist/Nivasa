import { Capacitor } from '@capacitor/core';

const envBase = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');

// The website calls its own origin. The Android app bundles the React build,
// so it talks to the deployed Node API.
export const API_BASE = envBase || (Capacitor.isNativePlatform() ? 'https://nivasa-tau.vercel.app' : '');

let tokenGetter = () => null;
export function setTokenGetter(fn) {
  tokenGetter = fn || (() => null);
}

export async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  const token = tokenGetter();
  if (token && !headers.Authorization) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(API_BASE + path, { ...opts, headers });
  } catch {
    throw new Error('Network error. Check your internet connection and try again.');
  }
  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  if (!res.ok) {
    const list = data?.errors || [data?.error || `Request failed (${res.status})`];
    throw new Error(Array.isArray(list) ? list.join('; ') : String(list));
  }
  return data;
}

export const apij = (path, body, method = 'POST') =>
  api(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
