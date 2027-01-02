// Google Analytics 4 via the existing Firebase measurementId. Guarded: any
// failure here must never break typing. No personal data is sent.
import { firebaseConfig } from './firebase-config.js';
let started = false;
export function initAnalytics() {
  if (started || !firebaseConfig.measurementId) return;
  started = true;
  try {
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', firebaseConfig.measurementId, { anonymize_ip: true, send_page_view: false });
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(firebaseConfig.measurementId);
    s.onerror = () => {};
    document.head.append(s);
  } catch { /* analytics is optional */ }
}
export function track(name, params = {}) {
  try {
    initAnalytics();
    if (window.gtag) window.gtag('event', name, params);
  } catch { /* never break the app for analytics */ }
}
