// Clean URL router for Firebase Hosting, with hash-route compatibility for the GitHub Pages mirror.
import { $ } from './util.js';

const IS_GITHUB_PAGES = location.hostname.endsWith('github.io');
const GITHUB_BASE = IS_GITHUB_PAGES && location.pathname.startsWith('/typingpanda') ? '/typingpanda' : '';
const CANONICAL_ORIGIN = 'https://typing-panda.web.app';

const routes = [
  [/^\/$/, () => import('./pages/home.js?v=seo-clean-20261227'), 'home'],
  [/^\/home$/, () => import('./pages/home.js?v=seo-clean-20261227'), 'home'],
  [/^\/practice$/, () => import('./pages/test.js?v=result-dashboard-1.0.74'), 'practice'],
  [/^\/learn$/, () => import('./pages/learn.js?v=seo-clean-20261227'), 'learn'],
  [/^\/leaderboards$/, () => import('./pages/leaderboards.js?v=seo-clean-20261227'), 'leaderboards'],
  [/^\/about$/, () => import('./pages/about.js?v=seo-clean-20261227'), 'about'],
  [/^\/settings$/, () => import('./pages/settings-page.js'), 'settings'],
  [/^\/login$/, () => import('./pages/login.js?leaderboard-fixes-20261219'), 'login'],
  [/^\/account$/, () => import('./pages/account.js?activity-365d-20261223'), 'account'],
  [/^\/account-settings$/, () => import('./pages/account-settings.js'), 'account'],
  [/^\/profile$/, () => import('./pages/profile.js?activity-365d-20261223'), 'profile'],
  [/^\/profile\/([^/]+)$/, () => import('./pages/profile.js?activity-365d-20261223'), 'profile'],
  [/^\/friends$/, () => import('./pages/friends.js'), 'friends'],
  [/^\/admin-analytics$/, () => import('./pages/admin-analytics.js?v=admin-analytics-20270102'), 'admin-analytics']
];

const PAGE_SEO = {
  home: {
    title: 'Typing Panda – Free Typing Practice & Online Typing Speed Test',
    description: 'Typing Panda is a free typing practice website for students and beginners. Take an online typing speed test, check WPM and accuracy, learn touch typing, and compare results. No signup needed.'
  },
  practice: {
    title: 'Free Typing Speed Test Online | WPM & Accuracy | Typing Panda',
    description: 'Take a free online typing test on Typing Panda. Measure typing speed (WPM), accuracy and consistency with timed tests, words, quotes and custom text. Start without signing up.'
  },
  learn: {
    title: 'Free Touch Typing Lessons for Beginners | Typing Panda',
    description: 'Learn touch typing online with free beginner lessons on Typing Panda. Practise the home row, finger placement, and full words, sentences and paragraphs step by step.'
  },
  leaderboards: {
    title: 'Typing Leaderboard – Compare WPM & Results | Typing Panda',
    description: 'Explore Typing Panda typing leaderboards, compare WPM and accuracy with other typists, and stay motivated by tracking your best typing test results.'
  },
  about: {
    title: 'About Typing Panda | Free Online Typing Practice Platform',
    description: 'Learn about Typing Panda, a free online typing test and practice platform created to help students and beginners improve typing speed, accuracy and consistency.'
  },
  settings: {
    title: 'Settings | Typing Panda',
    description: 'Manage your Typing Panda typing test preferences and experience.'
  },
  login: {
    title: 'Sign In | Typing Panda',
    description: 'Sign in to Typing Panda to sync your typing progress and use optional account features.'
  },
  account: {
    title: 'Your Typing Dashboard | Typing Panda',
    description: 'Review your saved typing results, personal records and progress on Typing Panda.'
  },
  profile: {
    title: 'Typing Profile | Typing Panda',
    description: 'View a Typing Panda member profile and public typing achievements.'
  },
  friends: {
    title: 'Friends | Typing Panda',
    description: 'Manage your Typing Panda friends and community connections.'
  },
  'admin-analytics': {
    title: 'Analytics | Typing Panda',
    description: 'Private Typing Panda analytics dashboard.'
  }
};

const PRIVATE_PAGES = new Set(['settings', 'login', 'account', 'profile', 'friends', 'admin-analytics']);

function normalizePath(path) {
  let value = path || '/';
  value = value.replace(/\/+$/, '') || '/';
  if (value === '/home') return '/';
  return value;
}

function splitRoute(value) {
  const url = new URL(value || '/', location.origin);
  return {
    path: normalizePath(url.pathname),
    query: Object.fromEntries(url.searchParams.entries())
  };
}

function pathFromLegacyHash() {
  const raw = location.hash.slice(1);
  const [pathPart, queryPart = ''] = raw.split('?');
  let path = normalizePath(pathPart || '/');
  // Older in-app links used #/ for Practice and #/home for the Home page.
  if (path === '/') path = '/practice';
  if (path === '/home') path = '/';
  return path + (queryPart ? '?' + queryPart : '');
}

function stripGithubBase(path) {
  let value = path || '/';
  if (GITHUB_BASE && value.startsWith(GITHUB_BASE)) value = value.slice(GITHUB_BASE.length) || '/';
  if (value === '/index.html') value = '/';
  return value;
}

function publicUrl(path) {
  const parsed = new URL(path || '/', location.origin);
  const pathname = normalizePath(parsed.pathname);
  const base = GITHUB_BASE;
  return (base + (pathname === '/' ? '/' : pathname)) + parsed.search;
}

function normalizeLegacyHref(anchor) {
  const href = anchor.getAttribute('href');
  if (!href || !href.startsWith('#/')) return;
  const next = pathFromLegacyHref(href.slice(1));
  anchor.setAttribute('href', publicUrl(next));
}

function pathFromLegacyHref(value) {
  const parsed = new URL(value || '/', location.origin);
  let path = normalizePath(parsed.pathname);
  if (path === '/') path = '/practice';
  if (path === '/home') path = '/';
  return path + parsed.search;
}

function normalizeRouteLinks(root = document) {
  if (IS_GITHUB_PAGES) return;
  if (root.matches && root.matches('a[href^="#/"]')) normalizeLegacyHref(root);
  root.querySelectorAll?.('a[href^="#/"]').forEach(normalizeLegacyHref);
}

function isAppPath(path) {
  const clean = normalizePath(path);
  return clean === '/' || clean === '/home' || clean === '/practice' ||
    clean === '/learn' || clean === '/leaderboards' || clean === '/about' ||
    clean === '/settings' || clean === '/login' || clean === '/account' ||
    clean === '/account-settings' || clean === '/friends' ||
    clean === '/profile' || clean === '/admin-analytics' || /^\/profile\/[^/]+$/.test(clean);
}

export const navigate = (path) => {
  const parsed = new URL(path || '/', location.origin);
  const targetPath = normalizePath(parsed.pathname);
  const target = targetPath + parsed.search;
  if (IS_GITHUB_PAGES) {
    const hashPath = targetPath === '/' ? '/home' : targetPath;
    location.hash = '#' + hashPath + parsed.search;
    return;
  }
  history.pushState(null, '', target);
  resolve();
};

export const currentRoute = () => {
  if (IS_GITHUB_PAGES) {
    if (location.hash.startsWith('#/')) return splitRoute(pathFromLegacyHash());
    return splitRoute(stripGithubBase(location.pathname));
  }
  if (location.hash.startsWith('#/')) {
    const target = pathFromLegacyHash();
    history.replaceState(null, '', target);
  }
  return splitRoute(location.pathname + location.search);
};

export function setQuery(obj) {
  const { path } = currentRoute();
  const query = new URLSearchParams(obj).toString();
  const target = path + (query ? '?' + query : '');
  if (IS_GITHUB_PAGES) location.hash = '#' + (path === '/' ? '/home' : path) + (query ? '?' + query : '');
  else history.replaceState(null, '', target);
}

function applyPageSEO(id, path) {
  const meta = PAGE_SEO[id] || {
    title: 'Page Not Found | Typing Panda',
    description: 'The requested page could not be found on Typing Panda.'
  };
  document.title = meta.title;
  const set = (selector, value) => {
    const element = document.querySelector(selector);
    if (element) element.setAttribute('content', value);
  };
  set('meta[name="description"]', meta.description);
  set('meta[property="og:title"]', meta.title);
  set('meta[property="og:description"]', meta.description);
  set('meta[name="twitter:title"]', meta.title);
  set('meta[name="twitter:description"]', meta.description);

  const indexable = id && !PRIVATE_PAGES.has(id);
  const robots = document.querySelector('meta[name="robots"]');
  if (robots) robots.setAttribute('content', indexable ? 'index, follow, max-image-preview:large' : 'noindex, follow');
  const canonicalPath = normalizePath(path || '/');
  let canonical = document.querySelector('link[rel="canonical"]');
  const canonicalUrl = CANONICAL_ORIGIN + (canonicalPath === '/' ? '/' : canonicalPath);
  if (indexable) {
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.append(canonical);
    }
    canonical.setAttribute('href', canonicalUrl);
  } else if (canonical) canonical.remove();
  set('meta[property="og:url"]', indexable ? canonicalUrl : CANONICAL_ORIGIN + '/');
}

let cleanup = null, token = 0, firstResolve = true;

export async function resolve() {
  const my = ++token;
  const { path, query } = currentRoute();
  if (!IS_GITHUB_PAGES && path === '/home') {
    history.replaceState(null, '', '/');
  }
  if (cleanup) { try { cleanup(); } catch (error) { console.error(error); } cleanup = null; }
  const app = $('#app');
  document.body.classList.remove('typing-active');
  app.innerHTML = '<div class="spinner" role="status" aria-label="Loading"></div>';

  let hit = null;
  for (const [pattern, load, id] of routes) {
    const match = path.match(pattern);
    if (match) { hit = { load, id, params: match.slice(1).map(v => { try { return decodeURIComponent(v); } catch { return v; } }) }; break; }
  }
  applyPageSEO(hit ? hit.id : '', hit ? path : '/');
  if (hit) { try { const { track } = await import('./analytics.js'); track('page_view', { page_path: path, page_title: document.title }); } catch { /* analytics is optional */ } }
  document.dispatchEvent(new CustomEvent('route', { detail: { path, id: hit ? hit.id : '' } }));
  try {
    if (!hit) { app.innerHTML = ''; app.append(notFound(path)); return; }
    const module = await hit.load();
    if (my !== token) return;
    app.innerHTML = '';
    app.classList.remove('page'); void app.offsetWidth; app.classList.add('page');
    const renderedCleanup = (await module.render(app, hit.params, query, path)) || null;
    if (my !== token) { if (renderedCleanup) { try { renderedCleanup(); } catch { /* stale page */ } } return; }
    cleanup = renderedCleanup;
    normalizeRouteLinks(app);
    window.scrollTo(0, 0);
    if (!firstResolve) app.focus({ preventScroll: true });
    firstResolve = false;
  } catch (error) {
    console.error(error);
    app.innerHTML = '<div class="wrap pad"><div class="card empty"><h3>Something went wrong</h3><p>' +
      String(error.message || error).replace(/[<>&]/g, '') +
      '</p><a class="btn primary" href="/practice">Back to typing</a></div></div>';
  }
}

function notFound(path) {
  const element = document.createElement('div');
  element.className = 'wrap pad';
  element.innerHTML = '<div class="card empty"><h1>404 — page not found</h1><p>There is no page at this address.</p><a class="btn primary" href="/">Go to Home</a></div>';
  return element;
}

if (!IS_GITHUB_PAGES) {
  const observer = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node.nodeType === 1) normalizeRouteLinks(node);
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target.closest?.('a[href]');
    if (!anchor || anchor.target && anchor.target !== '_self' || anchor.hasAttribute('download')) return;
    const href = anchor.getAttribute('href');
    if (href && href.startsWith('#/')) {
      const target = pathFromLegacyHref(href.slice(1));
      event.preventDefault();
      navigate(target);
      return;
    }
    let url;
    try { url = new URL(href, location.href); } catch { return; }
    if (url.origin !== location.origin || !isAppPath(url.pathname)) return;
    event.preventDefault();
    navigate(url.pathname + url.search);
  });
}
window.addEventListener('popstate', resolve);
if (IS_GITHUB_PAGES) window.addEventListener('hashchange', resolve);
