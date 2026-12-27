// Hash router: #/path?query. Pages are lazy-loaded modules exporting render(container, params, query) -> optional cleanup().
import { $ } from './util.js';

const routes = [
  [/^\/$/, () => import('./pages/test.js?v=seo-copy-move-20261222'), 'practice'],
  [/^\/learn$/, () => import('./pages/learn.js'), 'learn'],
  [/^\/leaderboards$/, () => import('./pages/leaderboards.js'), 'leaderboards'],
  [/^\\/home$/, () => import('./pages/about.js?v=home-hub-20261227'), 'home'],
  // Keep the previous About URL working for bookmarks and older links.
  [/^\\/about$/, () => import('./pages/about.js?v=home-hub-20261227'), 'home'],
  [/^\/settings$/, () => import('./pages/settings-page.js'), 'settings'],
  [/^\/login$/, () => import('./pages/login.js?leaderboard-fixes-20261219'), 'login'],
  [/^\/account$/, () => import('./pages/account.js?activity-365d-20261223'), 'account'],
  [/^\/account-settings$/, () => import('./pages/account-settings.js'), 'account'],
  [/^\/profile$/, () => import('./pages/profile.js?activity-365d-20261223'), 'profile'],
  [/^\/profile\/([^/]+)$/, () => import('./pages/profile.js?activity-365d-20261223'), 'profile'],
  [/^\/friends$/, () => import('./pages/friends.js'), 'friends']
];

const PAGE_SEO = {
  practice: {
    title: 'Typing Panda – Free Online Typing Test, Speed Test & Practice',
    description: 'Typing Panda is a free online typing test and practice website. Check your typing speed (WPM) and accuracy, learn touch typing with guided lessons, and track your progress — no sign-up needed to start.'
  },
  learn: {
    title: 'Learn Touch Typing Online | Typing Panda',
    description: 'Learn touch typing with guided beginner lessons, home-row exercises, finger guidance and paragraph practice on Typing Panda.'
  },
  home: {
    title: 'Typing Panda Home | Free Typing Test, Practice & Learn',
    description: 'Welcome to Typing Panda — learn touch typing, take a free online typing test, check WPM and accuracy, and compare results on the leaderboard. Start practising without sign-up.'
  },
  leaderboards: {
    title: 'Typing Leaderboards | Typing Panda',
    description: 'Compare typing test results and typing speeds with the Typing Panda community leaderboard.'
  }
};
const DEFAULT_SEO = {
  title: 'Typing Panda – Free Online Typing Test, Speed Test & Practice',
  description: 'Typing Panda is a free online typing test and practice website. Check your typing speed (WPM) and accuracy, learn touch typing with guided lessons, and track your progress — no sign-up needed to start.'
};
function applyPageSEO(id) {
  const meta = PAGE_SEO[id] || DEFAULT_SEO;
  document.title = meta.title;
  const set = (selector, value) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute('content', value);
  };
  set('meta[name="description"]', meta.description);
  set('meta[property="og:title"]', meta.title);
  set('meta[property="og:description"]', meta.description);
  set('meta[name="twitter:title"]', meta.title);
  set('meta[name="twitter:description"]', meta.description);
  // Hash routes are client-side views of one document, so keep the canonical URL at the real page URL.
}

let cleanup = null, token = 0;
export const navigate = (path) => { location.hash = '#' + path; };
export const currentRoute = () => { const [p, q] = (location.hash.slice(1) || '/').split('?'); return { path: p || '/', query: Object.fromEntries(new URLSearchParams(q || '')) }; };
export function setQuery(obj) { const { path } = currentRoute(); const q = new URLSearchParams(obj).toString(); history.replaceState(null, '', '#' + path + (q ? '?' + q : '')); }

export async function resolve() {
  const my = ++token;
  const { path, query } = currentRoute();
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  const app = $('#app');
  document.body.classList.remove('typing-active');
  app.innerHTML = '<div class="spinner" role="status" aria-label="Loading"></div>';
  let hit = null;
  for (const [re, load, id] of routes) { const m = path.match(re); if (m) { hit = { load, id, params: m.slice(1).map(decodeURIComponent) }; break; } }
  applyPageSEO(hit ? hit.id : '');
  document.dispatchEvent(new CustomEvent('route', { detail: { path, id: hit ? hit.id : '' } }));
  try {
    if (!hit) { app.innerHTML = ''; app.append(notFound(path)); return; }
    const mod = await hit.load();
    if (my !== token) return;
    app.innerHTML = '';
    app.classList.remove('page'); void app.offsetWidth; app.classList.add('page');
    cleanup = (await mod.render(app, hit.params, query, path)) || null;
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="wrap pad"><div class="card empty"><h3>Something went wrong</h3><p>${String(e.message || e).replace(/[<>&]/g, '')}</p><a class="btn primary" href="#/">Back to typing</a></div></div>`;
  }
}
function notFound(path) {
  const d = document.createElement('div'); d.className = 'wrap pad';
  d.innerHTML = '<div class="card empty"><h2>404 — page not found</h2><p>There is no page at this address.</p><a class="btn primary" href="#/">Back to typing</a></div>';
  return d;
}
window.addEventListener('hashchange', resolve);
