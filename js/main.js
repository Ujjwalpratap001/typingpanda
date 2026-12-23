// App shell: header, footer, global shortcuts, cloud wiring.
import { $, h, store, toast, debounce, modalState } from './util.js';
import { settings, setSetting, applySettings, onSettings } from './settings.js';
import { resolve, navigate } from './router.js?seo-copy-move-20261222';
import { cloud } from './backend.js?leaderboard-fixes-20261219';
import { levelInfo, flushPending, migrateLocalResultsToCloud } from './results.js';
import { getLocalNotifs, notifBus, seedWelcome } from './notify.js';
import { pullAndMerge, stopSync } from './sync.js';
import { openPalette } from './commands.js';
import * as M from './modals.js';
import { site } from './site-config.js';
import { DEFAULT_AVATAR } from './avatar.js';

applySettings();
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => settings.theme === 'auto' && applySettings());
seedWelcome();

let cloudUnread = 0, currentId = 'practice';
const initials = () => ((cloud.profile && cloud.profile.username) || (cloud.user && (cloud.user.displayName || cloud.user.email)) || '?')[0].toUpperCase();

function renderHeader() {
  const hd = $('#header'), open = hd.classList.contains('nav-open');
  hd.innerHTML = '';
  const lv = levelInfo();
  const unread = cloud.user ? getLocalNotifs().filter(n => !n.isRead).length + cloudUnread : 0;
  const icon = (name, extra = '') => {
    const paths = {
      keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M8 13h.01M12 13h.01M16 13h.01M7 16h10"/>',
      book: '<path d="M12 7v14"/><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H12v17H5.5A2.5 2.5 0 0 0 3 23z"/><path d="M21 6.5A2.5 2.5 0 0 0 18.5 4H12v17h6.5a2.5 2.5 0 0 1 2.5 2z"/>',
      trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
      chevron: '<path d="m7 10 5 5 5-5"/>',
      settings: '<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/><path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.3a1.7 1.7 0 0 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 0 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9h-.3a1.7 1.7 0 0 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 0 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2v-.3a1.7 1.7 0 0 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 0 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.3a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
      moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',
      bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
      command: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M17.5 14v7m-3.5-3.5h7"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>'
    };
    return h('span', { class: 'nav-icon ' + extra, 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (paths[name] || '') + '</svg>' });
  };
  const link = (href, label, id, glyph) => h('a', {
    href: '#' + href,
    class: 'nav-link' + (currentId === id ? ' active' : ''),
    'aria-current': currentId === id ? 'page' : null,
    onClick: () => hd.classList.remove('nav-open')
  }, icon(glyph), h('span', {}, label));
  const nav = h('nav', { class: 'nav-links', 'aria-label': 'Main navigation' },
    link('/', 'Practice', 'practice', 'keyboard'),
    link('/learn', 'Learn', 'learn', 'book'),
    link('/leaderboards', 'Leaderboard', 'leaderboards', 'trophy'),
    link('/about', 'About', 'about', 'info'));
  const controls = h('div', { class: 'nav-end' });

  if (cloud.user && cloud.profile) {
    controls.append(h('span', { class: 'nav-level', title: `${lv.xp} XP — ${lv.pct}% to next level` }, 'Lv ' + lv.level));
  }

  // The account menu stays the single source of truth for profile and account actions.
  const profile = h('div', { class: 'nav-profile-wrap' });
  let profilePopover = null;
  let closeProfileMenu = null;
  if (cloud.user) {
    const profileButton = h('button', {
      class: 'nav-profile-trigger',
      type: 'button',
      'aria-label': 'Profile and account menu',
      'aria-haspopup': 'true',
      'aria-expanded': 'false',
      onClick: e => { e.stopPropagation(); toggleProfile(); }
    }, h('img', { class: 'avatar nav-avatar', src: (cloud.details && cloud.details.avatar) || DEFAULT_AVATAR, alt: '', style: 'object-fit:cover' }),
      h('span', { class: 'nav-profile-label' }, 'Profile'), icon('chevron', 'nav-chevron'));
    profile.append(profileButton);
    const toggleProfile = () => {
      if (profilePopover) { closeProfileMenu && closeProfileMenu(); return; }
      const pop = h('div', { class: 'popover nav-profile-popover' },
        h('div', { class: 'who' }, cloud.profile ? '@' + cloud.profile.username : cloud.user.email),
        h('a', { href: '#/account' }, 'Account overview'),
        h('a', { href: '#/profile' + (cloud.profile ? '/' + cloud.profile.username : '') }, 'Public profile'),
        h('a', { href: '#/friends' }, 'Friends'),
        h('a', { href: '#/account-settings' }, 'Account settings'),
        !settings.hideNotif && h('button', { type: 'button', onClick: () => { closeProfileMenu && closeProfileMenu(); M.notificationsModal(refreshUnread); } }, 'Notifications'),
        h('button', { type: 'button', onClick: () => { closeProfileMenu && closeProfileMenu(); cloud.signOut().then(() => { stopSync(); toast('Signed out'); navigate('/'); }); } }, 'Sign out'));
      profilePopover = pop;
      document.body.append(pop);
      profileButton.setAttribute('aria-expanded', 'true');

      const positionProfileMenu = () => {
        if (!pop.isConnected) return;
        const rect = profileButton.getBoundingClientRect();
        const gutter = 12;
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        const viewportHeight = window.innerHeight;
        const width = Math.min(260, Math.max(1, viewportWidth - gutter * 2));
        const maxHeight = Math.max(1, viewportHeight - gutter * 2);

        pop.style.position = 'fixed';
        pop.style.width = width + 'px';
        pop.style.minWidth = '0';
        pop.style.maxWidth = 'calc(100vw - 24px)';
        pop.style.maxHeight = maxHeight + 'px';
        pop.style.overflowY = 'auto';
        pop.style.overscrollBehavior = 'contain';
        pop.style.zIndex = '1000';

        const menuHeight = Math.min(pop.scrollHeight, maxHeight);
        const left = Math.max(gutter, Math.min(rect.right - width, viewportWidth - width - gutter));
        let top = rect.bottom + 8;
        if (top + menuHeight > viewportHeight - gutter) top = rect.top - menuHeight - 8;
        top = Math.max(gutter, Math.min(top, viewportHeight - menuHeight - gutter));

        pop.style.left = left + 'px';
        pop.style.right = 'auto';
        pop.style.top = top + 'px';
      };

      positionProfileMenu();
      window.addEventListener('resize', positionProfileMenu, { passive: true });
      window.addEventListener('scroll', positionProfileMenu, true);

      const dismiss = () => {
        if (!pop.isConnected) return;
        pop.remove();
        if (profilePopover === pop) profilePopover = null;
        profileButton.setAttribute('aria-expanded', 'false');
        window.removeEventListener('resize', positionProfileMenu);
        window.removeEventListener('scroll', positionProfileMenu, true);
        if (closeProfileClick) document.removeEventListener('click', closeProfileClick);
        if (closeProfileMenu === dismiss) closeProfileMenu = null;
      };
      closeProfileMenu = dismiss;

      const closeProfileClick = ev => {
        const target = ev.target;
        if ((!profile.contains(target) && !pop.contains(target)) || target.closest?.('a,button')) dismiss();
      };
      setTimeout(() => {
        if (pop.isConnected) document.addEventListener('click', closeProfileClick);
      }, 0);
    };
  } else {
    profile.append(h('a', { href: '#/profile', class: 'nav-profile-link', title: 'Public profiles' }, icon('user'), h('span', { class: 'nav-profile-label' }, 'Profile')));
  }
  controls.append(h('span', { class: 'nav-divider', 'aria-hidden': 'true' }));

  const isLight = document.documentElement.dataset.theme === 'light';
  const themeToggle = h('button', {
    class: 'nav-utility-btn theme-toggle',
    type: 'button',
    'data-tooltip': isLight ? 'Switch to dark theme' : 'Switch to light theme',
    'aria-label': isLight ? 'Switch to dark theme' : 'Switch to light theme',
    title: isLight ? 'Switch to dark theme' : 'Switch to light theme',
    onClick: () => {
      const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
      setSetting('theme', next);
      renderHeader();
    }
  }, icon(isLight ? 'moon' : 'sun'));
  const settingsLink = h('a', {
    href: '#/settings',
    class: 'nav-utility-btn settings-link',
    'data-tooltip': 'Settings',
    'aria-label': 'Settings',
    title: 'Settings'
  }, icon('settings'));
  controls.append(themeToggle, settingsLink);

  const commandButton = h('button', {
    class: 'nav-utility-btn command-button',
    type: 'button',
    'data-tooltip': 'Command palette (Ctrl+K)',
    'aria-label': 'Command palette (Ctrl+K)',
    title: 'Command palette (Ctrl+K)',
    onClick: openPalette
  }, icon('command'));
  const notificationButton = !settings.hideNotif && h('button', {
    class: 'nav-utility-btn notification-button',
    type: 'button',
    'data-tooltip': unread ? `Notifications, ${unread} unread` : 'Notifications',
    'aria-label': unread ? `Notifications, ${unread} unread` : 'Notifications',
    title: unread ? `Notifications, ${unread} unread` : 'Notifications',
    onClick: () => M.notificationsModal(refreshUnread)
  }, icon('bell'), unread > 0 && h('span', { class: 'badge' }, unread > 9 ? '9+' : unread));
  controls.append(commandButton, notificationButton, profile);

  if (!cloud.user) {
    controls.append(h('a', {
      href: '#/login',
      class: 'btn primary sm nav-sign-in',
      'aria-label': 'Sign in with Google',
      title: 'Sign in'
    }, h('span', { class: 'google-g', 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" width="17" height="17"><path fill="#4285F4" d="M23.5 12.3c0-.8-.07-1.55-.2-2.3H12v4.35h6.45a5.5 5.5 0 0 1-2.4 3.6v2.8h3.85c2.25-2.05 3.6-5.05 3.6-8.45Z"/><path fill="#34A853" d="M12 24c3.25 0 5.98-1.08 7.97-2.95l-3.86-2.99c-1.07.72-2.43 1.14-4.11 1.14-3.16 0-5.84-2.13-6.8-5H1.2v3.08A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.2 14.2a7.2 7.2 0 0 1 0-4.4V6.72H1.2a12 12 0 0 0 0 11.06Z"/><path fill="#EA4335" d="M12 4.8c1.78 0 3.38.61 4.63 1.82l3.46-3.46C17.97 1.17 15.25 0 12 0A12 12 0 0 0 1.2 6.72l4 3.08c.96-2.87 3.64-5 6.8-5Z"/></svg>' }), h('span', { class: 'nav-sign-in-label' }, 'Sign In')));
  }

  const mobileToggle = h('button', {
    class: 'nav-utility-btn menu-toggle',
    type: 'button',
    'aria-label': 'Toggle navigation menu',
    'aria-expanded': String(open),
    title: 'Menu',
    onClick: () => {
      hd.classList.toggle('nav-open');
      mobileToggle.setAttribute('aria-expanded', String(hd.classList.contains('nav-open')));
    }
  }, icon('menu'));

  hd.append(h('div', { class: 'wrap nav' },
    h('a', {
      href: '#/',
      class: 'brand-wordmark',
      'aria-label': 'Typing Panda — Practice',
      title: 'Go to Practice',
      onClick: e => {
        hd.classList.remove('nav-open');
        if (currentId === 'practice') {
          e.preventDefault();
          document.dispatchEvent(new Event('panda:restart'));
          window.scrollTo({ top: 0, behavior: settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        }
      }
    }, 'TYPINGPANDA'),
    nav, controls, mobileToggle));
  if (open) hd.classList.add('nav-open');
}

function renderFooter() {
  $('#footer').append(h('div', { class: 'wrap row spread' },
    h('div', {}, h('b', { style: 'color:#fff;font-family:var(--font-head)' }, 'Typing Panda'), ' — Practice. Improve. Type Faster.'),
    h('div', {}, h('a', { href: 'terms-of-service.html' }, 'Terms'), h('a', { href: 'privacy-policy.html' }, 'Privacy'), h('a', { href: 'security-policy.html' }, 'Security'),
      h('a', { href: '#', onClick: e => { e.preventDefault(); M.shortcutsModal(); } }, 'Shortcuts'), h('a', { href: '#', onClick: e => { e.preventDefault(); M.contactModal(); } }, 'Contact'),
      h('a', { href: '#', onClick: e => { e.preventDefault(); M.cookieModal(); } }, 'Cookies'), h('a', { href: '#', onClick: e => { e.preventDefault(); M.versionModal(); } }, 'v' + site.version))));
}

function cookieBar() {
  if (store.get('cookieAck')) return;
  const bar = h('div', { class: 'cookie-bar', role: 'region', 'aria-label': 'Storage notice' }, h('span', {}, 'This site stores your settings and results in your browser. No ads or tracking cookies.'),
    h('button', { class: 'btn sm', onClick: () => M.cookieModal() }, 'Details'), h('button', { class: 'btn sm primary', onClick: () => { store.set('cookieAck', true); bar.remove(); } }, 'OK'));
  document.body.append(bar);
}

const refreshUnread = async () => {
  if (cloud.user) { try { cloudUnread = (await cloud.getNotifications()).filter(n => !n.isRead).length; } catch { cloudUnread = 0; } } else cloudUnread = 0;
  renderHeader();
};
notifBus.addEventListener('change', renderHeader);
onSettings(k => { if (k === 'hideNotif' || k === '*') renderHeader(); });
document.addEventListener('route', e => {
  currentId = e.detail.id;
  renderHeader();
  $('#header').classList.remove('nav-open');
  // Route changes can happen just after OAuth completes. Never leave a signed-in
  // user without a profile on a protected account page.
  if (cloud.user && cloud.profileLoaded && !cloud.profile && !cloud.profileError && !location.hash.startsWith('#/login')) {
    navigate('/login?mode=complete');
  }
});

// Global shortcuts. They never run while a test is actively being typed.
document.addEventListener('keydown', e => {
  const typing = document.body.classList.contains('typing-active');
  if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || (e.shiftKey && e.key.toLowerCase() === 'p'))) { e.preventDefault(); if (!typing && !modalState.open) openPalette(); return; }
  if (typing || modalState.open) return;
  const tag = (e.target.tagName || '').toLowerCase();
  if (e.altKey && e.key.toLowerCase() === 'p') { e.preventDefault(); setSetting('punctuation', !settings.punctuation); }
  else if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); setSetting('numbers', !settings.numbers); }
  else if (e.key === '?' && tag !== 'input' && tag !== 'textarea') { M.shortcutsModal(); }
  else if (e.key === 'Escape' && settings.quickRestart !== 'esc' && location.hash.length <= 2) { openPalette(); }
});

// cloud wiring
let lastUid = null;
cloud.onChange(async () => {
  renderHeader();
  if (cloud.user && cloud.user.uid !== lastUid) {
    lastUid = cloud.user.uid;
    if (cloud.profile) {
      store.set('profileDone:' + cloud.user.uid, true);
      await pullAndMerge();
      await migrateLocalResultsToCloud();
      cloud.refreshLeaderboardEntries().catch(e => console.warn('Leaderboard migration could not complete', e));
      cloud.backfillActivityStats().catch(e => console.warn('Activity leaderboard backfill could not complete', e));
      flushPending();
      try { await cloud.loadApprovedQuotes(); } catch { /* optional */ }
      refreshUnread();
    } else if (cloud.profileLoaded && cloud.profileError) {
      toast('Your profile could not be loaded. Please retry from the login page.', 'err');
    } else if (cloud.profileLoaded && !location.hash.startsWith('#/login')) {
      navigate('/login?mode=complete');
    }
  } else if (!cloud.user) {
    lastUid = null;
    cloudUnread = 0;
    renderHeader();
  } else if (cloud.profile && !store.get('profileDone:' + cloud.user.uid)) {
    store.set('profileDone:' + cloud.user.uid, true);
    await pullAndMerge();
    await migrateLocalResultsToCloud();
    cloud.backfillActivityStats().catch(e => console.warn('Activity leaderboard backfill could not complete', e));
    flushPending();
  }
});
window.addEventListener('online', () => flushPending());
setInterval(() => { if (cloud.user) refreshUnread(); }, 120000);

renderHeader(); renderFooter(); cookieBar();
resolve();
