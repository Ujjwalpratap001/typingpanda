import { cloud } from '../backend.js';
import { h } from '../util.js';
import { navigate } from '../router.js';

const fmt = n => Number(n || 0).toLocaleString('en-IN');
const dateLabel = value => new Date(value + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export async function render(root) {
  root.innerHTML = '<section class="wrap pad"><div class="card"><p>Checking secure admin access…</p></div></section>';
  await cloud.ready;
  if (!cloud.user) {
    root.innerHTML = '<section class="wrap pad"><div class="card"><h1>Admin sign-in required</h1><p>Sign in with the authorized owner account to view private analytics.</p><a class="btn primary" href="/login">Sign in</a></div></section>';
    return;
  }

  const shell = h('section', { class: 'wrap pad tp-admin' });
  const header = h('div', { class: 'tp-admin-head' },
    h('div', {}, h('span', { class: 'tp-admin-kicker' }, 'TYPING PANDA / PRIVATE'), h('h1', {}, 'Analytics & Growth'), h('p', { class: 'muted' }, 'A clear view of your community, practice activity and growth.')),
    h('button', { class: 'btn sm', type: 'button', onClick: load }, 'Refresh data'));
  const status = h('p', { class: 'tp-admin-status muted', role: 'status' }, 'Loading analytics…');
  const grid = h('div', { class: 'tp-admin-grid' });
  const chart = h('section', { class: 'card tp-admin-chart' });
  const insights = h('div', { class: 'tp-admin-grid tp-admin-grid-two' });
  const links = h('section', { class: 'card tp-admin-links' },
    h('h2', {}, 'Detailed reports'),
    h('a', { href: 'https://analytics.google.com/analytics/web/#/p/', target: '_blank', rel: 'noopener noreferrer' }, 'Open Google Analytics ↗'),
    h('a', { href: 'https://search.google.com/search-console', target: '_blank', rel: 'noopener noreferrer' }, 'Open Google Search Console ↗'),
    h('p', { class: 'muted' }, 'GA4 is the source for unique visitors, live users, traffic channels, countries and device reports.'));
  shell.append(header, status, grid, chart, insights, links);
  root.replaceChildren(shell);

  async function load() {
    status.textContent = 'Loading secured Firebase metrics…';
    grid.replaceChildren(); chart.replaceChildren(); insights.replaceChildren();
    try {
      const data = await cloud.getAdminAnalytics();
      const cards = [
        ['Registered accounts', data.registeredUsers, 'Firebase Authentication'],
        ['Member profiles', data.profileCount, 'Completed profiles in Firestore'],
        ['All typing tests', data.totalTests, 'Saved test records'],
        ['Tests today', data.todayTests, 'Since local midnight (server timezone)'],
        ['Last 7 days', data.tests7d, 'Completed test records'],
        ['Last 30 days', data.tests30d, 'Completed test records'],
        ['Valid ranked tests', data.validTests, 'Passed result validation'],
        ['Average WPM', data.averageWpm30d, 'Recent 30-day sample']
      ];
      cards.forEach(([label, value, note]) => grid.append(h('article', { class: 'card tp-admin-stat' }, h('span', { class: 'muted' }, label), h('strong', {}, fmt(value)), h('small', {}, note))));

      const max = Math.max(1, ...data.dailyTests.map(x => x.tests));
      chart.append(h('div', { class: 'tp-admin-chart-head' }, h('div', {}, h('h2', {}, 'Typing activity'), h('p', { class: 'muted' }, 'Saved tests per day · last 30 days')), h('strong', {}, fmt(data.tests30d))));
      const bars = h('div', { class: 'tp-admin-bars', role: 'img', 'aria-label': 'Daily typing test counts over the last 30 days' });
      data.dailyTests.forEach(day => {
        const bar = h('div', { class: 'tp-admin-bar-wrap', title: dateLabel(day.date) + ': ' + fmt(day.tests) + ' tests' });
        bar.append(h('span', { class: 'tp-admin-bar', style: 'height:' + Math.max(3, day.tests / max * 100) + '%' }));
        bars.append(bar);
      });
      chart.append(bars, h('div', { class: 'tp-admin-chart-axis' }, h('span', {}, dateLabel(data.dailyTests[0].date)), h('span', {}, 'Today')));

      insights.append(
        h('article', { class: 'card tp-admin-stat' }, h('h2', {}, 'Average accuracy'), h('strong', {}, fmt(data.averageAccuracy30d) + '%'), h('p', { class: 'muted' }, 'Calculated from ' + fmt(data.averageSampleSize) + ' recent tests.')),
        h('article', { class: 'card tp-admin-stat' }, h('h2', {}, 'Visitor analytics'), h('p', {}, 'Unique visitors and live active users are measured in Google Analytics, not inferred from Firestore typing tests.'), h('a', { href: 'https://analytics.google.com/analytics/web/#/p/', target: '_blank', rel: 'noopener noreferrer' }, 'View GA4 Realtime ↗'))
      );
      status.textContent = 'Updated ' + new Date(data.generatedAt).toLocaleString('en-IN') + '. Data is private to the authorized owner account.';
    } catch (error) {
      status.textContent = error?.code === 'functions/permission-denied' ? 'Access denied. This account is not authorized for the private dashboard.' : (error.message || 'Could not load analytics.');
      grid.append(h('article', { class: 'card tp-admin-stat' }, h('h2', {}, 'Dashboard unavailable'), h('p', { class: 'muted' }, status.textContent)));
    }
  }
  await load();
}
