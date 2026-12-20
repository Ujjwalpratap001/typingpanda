// Account / statistics dashboard. Uses cloud results when signed in, otherwise this device's results.
import { h, fmt, fmtDate, download, confirmModal, toast, dayKey, store, esc } from '../util.js';
import { cloud } from '../backend.js?leaderboard-fixes-20261219';
import { loadAllResults, computeStats, xpFor, xpForLevel, deleteLocalResult } from '../results.js';
import { chart } from '../charts.js';
import { ACHIEVEMENTS } from '../data.js';
import { settings, formatSpeed, unitLabel } from '../settings.js';
import { renderResult } from '../result-view.js';
import { openModal } from '../util.js';
import { DEFAULT_AVATAR } from '../avatar.js';

const MODES = { time: 'time', words: 'words', quote: 'quote', zen: 'zen', custom: 'custom' };
const statTile = (value, label, icon) => h('article', { class: 'account-stat-card' },
  h('span', { class: 'account-stat-icon', 'aria-hidden': 'true' }, icon),
  h('div', { class: 'account-stat-copy' },
    h('div', { class: 'account-stat-value' }, value),
    h('div', { class: 'account-stat-label' }, label)));

const statGroup = (title, note, items) => h('section', { class: 'card account-stat-group' },
  h('div', { class: 'account-stat-group-head' },
    h('h3', { class: 'account-stat-group-title' }, title),
    h('span', { class: 'account-stat-group-note' }, note)),
  h('div', { class: 'account-stat-grid' }, items.map(item => statTile(...item))));

const dayLabel = value => `${value} ${Number(value) === 1 ? 'day' : 'days'}`;
const formatDuration = value => {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  return `${Number(seconds.toFixed(2))}s`;
};

export async function render(root) {
  root.append(h('div', { class: 'spinner' }));
  await cloud.ready;
  const results = await loadAllResults();
  root.innerHTML = '';
  const st = computeStats(results), signed = !!(cloud.user && cloud.profile);
  const name = signed ? cloud.profile.displayName || cloud.profile.username : 'Guest';
  const friendCount = signed ? h('span', { class: 'account-friend-count' }, 'Loading friends…') : null;
  const profileMeta = signed
    ? h('div', { class: 'account-profile-meta' },
        h('span', { class: 'account-profile-username' }, `@${cloud.profile.username}`),
        h('a', { class: 'account-friends-link', href: '#/friends', 'aria-label': 'View your friends' }, friendCount))
    : h('p', { class: 'account-profile-meta' }, 'Statistics from this device. Sign in to sync them to your account.');
  const lo = xpForLevel(st.level), hi = xpForLevel(st.level + 1), pct = Math.max(0, Math.min(100, Math.round(((st.xp - lo) / (hi - lo)) * 100)));
  const levelFill = h('i', { style: 'width:0%' });
  const levelCounter = h('strong', { class: 'level-progress-percent' }, '0%');
  const levelTrack = h('div', {
    class: 'level-progress-track', role: 'progressbar', 'aria-label': 'Progress to next level',
    'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct)
  }, levelFill);
  const levelPanel = h('div', { class: 'level-progress-panel' },
    h('div', { class: 'level-progress-top' },
      h('div', { class: 'level-progress-heading' },
        h('span', { class: 'level-progress-icon', 'aria-hidden': 'true' }, '✦'),
        h('div', {}, h('span', { class: 'level-progress-kicker' }, 'YOUR JOURNEY'), h('strong', { class: 'level-progress-level' }, 'Level ' + st.level))),
      h('span', { class: 'level-progress-xp' }, st.xp.toLocaleString() + ' XP')),
    levelTrack,
    h('div', { class: 'level-progress-bottom' },
      h('div', { class: 'level-progress-footnote' }, levelCounter,
        h('small', {}, `${(st.xp - lo).toLocaleString()} / ${(hi - lo).toLocaleString()} XP · ${(hi - st.xp).toLocaleString()} XP to go`)),
      h('span', { class: 'level-progress-tag' }, 'NEXT · LV ' + (st.level + 1))));
  root.append(h('section', { class: 'band band-hero account-hero' }, h('div', { class: 'wrap row spread account-hero-inner' },
    h('div', { class: 'row account-profile-row', style: 'flex-wrap:nowrap' }, h('img', { class: 'avatar lg', src: (signed && cloud.details && cloud.details.avatar) || DEFAULT_AVATAR, alt: 'Profile picture', style: 'object-fit:cover' }), h('div', { class: 'account-profile-identity' }, h('h1', { class: 'account-profile-name' }, name), profileMeta)),
    levelPanel,
    h('div', { class: 'row' }, signed ? h('a', { class: 'btn', style: 'color:#fff;border-color:#fff55', href: '#/account-settings' }, 'Account settings') : h('a', { class: 'btn primary', href: '#/login' }, 'Sign in / Register')))));
  if (signed) {
    cloud.getFriends()
      .then(data => {
        if (friendCount) friendCount.textContent = `${data.friends.length} ${data.friends.length === 1 ? 'friend' : 'friends'}`;
      })
      .catch(() => {
        if (friendCount) friendCount.textContent = 'Friends';
      });
  }

  const animateLevelProgress = () => {
    const reduced = settings.reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      levelFill.style.width = pct + '%';
      levelCounter.textContent = pct + '%';
      return;
    }
    requestAnimationFrame(() => {
      levelFill.style.width = pct + '%';
      const start = performance.now(), duration = 1050;
      const step = now => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        levelCounter.textContent = Math.round(pct * eased) + '%';
        if (progress < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  };
  animateLevelProgress();
  const wrap = h('div', { class: 'wrap pad account-page' }); root.append(wrap);
  if (cloud.enabled && cloud.user && !cloud.user.emailVerified) wrap.append(h('div', { class: 'card flat', style: 'margin-bottom:1rem' }, 'Your email is not verified yet. ', h('button', { class: 'btn sm', onClick: () => cloud.resendVerification().then(() => toast('Verification email sent')).catch(e => toast(cloud.errText(e), 'err')) }, 'Resend email')));
  if (!results.length) { wrap.append(h('div', { class: 'card empty' }, h('h3', {}, 'No tests yet'), h('p', {}, 'Finish a test and your statistics will appear here.'), h('a', { class: 'btn primary', href: '#/' }, 'Take a test'))); }
  const accountStats = h('section', { class: 'account-stats-dashboard', 'aria-label': 'Typing statistics' },
    statGroup('Performance Overview', 'Your complete typing performance', [
      [st.tests, 'Tests completed', '⌨'],
      [fmt(st.typingTime / 60, 1) + ' min', 'Typing time', '◷'],
      [formatSpeed(st.avgWpm), 'Average ' + unitLabel(), '↗'],
      [formatSpeed(st.bestWpm), 'Best ' + unitLabel(), '★'],
      [fmt(st.words), 'Words typed', 'Aa'],
      [fmt(st.chars), 'Characters typed', '#'],
      [fmt(st.keystrokes), 'Keystrokes', '⌨']
    ]));
  wrap.append(accountStats);

  const ok = results.filter(r => !r.failed).slice().sort((a, b) => a.createdAt - b.createdAt);

  const now = new Date();

  // Annual typing activity and monthly contribution breakdown, placed directly below Performance Overview.
  if (ok.length) {
    // GitHub-style annual contribution graph.
    const availableYears = [...new Set([now.getFullYear(), ...Object.keys(st.days).map(k => Number(k.slice(0, 4)))])].sort((a, b) => b - a);
    const calendar = h('section', { class: 'card activity-calendar-card', style: 'margin-top:1rem' });
    const calendarHead = h('div', { class: 'activity-calendar-head' });
    const calendarSummary = h('div', { class: 'activity-calendar-summary' });
    const yearSelect = h('select', { class: 'activity-year-select', 'aria-label': 'Select activity year' },
      availableYears.map(y => h('option', { value: String(y) }, 'Year: ' + y)));
    const graphWrap = h('div', { class: 'activity-graph-scroll', tabindex: '0', 'aria-label': 'Scrollable annual typing activity graph' });
    const feed = h('div', { class: 'activity-feed' });
    calendarHead.append(h('div', {}, h('h3', {}, 'Typing activity'), calendarSummary), yearSelect);
    calendar.append(calendarHead, graphWrap,
      h('div', { class: 'activity-legend' }, h('span', {}, 'Less'), ...[0,1,2,3,4].map(level => h('i', { class: level ? 'l' + level : '' })), h('span', {}, 'More')),
      h('div', { class: 'activity-feed-heading' }, h('h3', {}, 'Contribution activity'), h('span', { class: 'muted' }, 'Monthly breakdown')),
      feed);
    wrap.append(calendar);

    function drawAnnualActivity(year) {
      const startDate = new Date(year, 0, 1);
      startDate.setDate(startDate.getDate() - startDate.getDay());
      const endDate = new Date(year, 11, 31);
      const weekCount = Math.floor((endDate - startDate) / 86400000 / 7) + 1;
      const yearDays = Object.entries(st.days).filter(([key]) => key.startsWith(year + '-'));
      const totalTests = yearDays.reduce((sum, [, value]) => sum + (value.tests || 0), 0);
      const totalWords = yearDays.reduce((sum, [, value]) => sum + (value.words || 0), 0);
      const activeDays = yearDays.filter(([, value]) => value.tests > 0).length;
      calendarSummary.textContent = totalTests.toLocaleString() + ' typing tests · ' + totalWords.toLocaleString() + ' words typed · ' + activeDays + ' active days';
      graphWrap.innerHTML = '';

      const monthLabels = h('div', { class: 'activity-month-labels', style: 'grid-template-columns:repeat(' + weekCount + ', 13px)' });
      for (let month = 0; month < 12; month++) {
        const first = new Date(year, month, 1);
        const week = Math.floor((first - startDate) / 86400000 / 7);
        monthLabels.append(h('span', { style: 'grid-column:' + (week + 1) }, first.toLocaleDateString(undefined, { month: 'short' })));
      }
      const graphBody = h('div', { class: 'activity-graph-body' });
      const weekdayLabels = h('div', { class: 'activity-weekday-labels' });
      ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach((day, index) => weekdayLabels.append(h('span', {}, [1,3,5].includes(index) ? day : '')));
      const grid = h('div', { class: 'activity-year-grid', style: 'grid-template-columns:repeat(' + weekCount + ', 13px)' });
      const todayKey = dayKey(now);
      for (let offset = 0; offset < weekCount * 7; offset++) {
        const date = new Date(startDate); date.setDate(startDate.getDate() + offset);
        const key = dayKey(date), inYear = date.getFullYear() === year;
        const entry = inYear ? (st.days[key] || {}) : {};
        const tests = entry.tests || 0, words = entry.words || 0;
        const count = tests;
        const level = count ? Math.min(4, Math.ceil(count / 2)) : 0;
        const week = Math.floor(offset / 7), weekday = date.getDay();
        const cell = h('span', {
          class: 'activity-year-cell' + (level ? ' l' + level : '') + (!inYear ? ' outside-year' : ''),
          title: inYear ? (tests + ' typing tests · ' + words.toLocaleString() + ' words on ' + date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })) : '',
          'aria-label': inYear ? (tests + ' typing tests and ' + words + ' words on ' + key) : '',
          style: 'grid-column:' + (week + 1) + ';grid-row:' + (weekday + 1) + ';--cell-index:' + offset
        });
        grid.append(cell);
      }
      graphBody.append(weekdayLabels, grid);
      graphWrap.append(monthLabels, graphBody);

      const monthRows = [];
      for (let month = 11; month >= 0; month--) {
        const prefix = year + '-' + String(month + 1).padStart(2, '0');
        const entries = yearDays.filter(([key]) => key.startsWith(prefix));
        const tests = entries.reduce((sum, [, value]) => sum + (value.tests || 0), 0);
        const words = entries.reduce((sum, [, value]) => sum + (value.words || 0), 0);
        const active = entries.filter(([, value]) => value.tests > 0).length;
        const best = ok.filter(r => new Date(r.createdAt).getFullYear() === year && new Date(r.createdAt).getMonth() === month).reduce((max, r) => Math.max(max, r.wpm || 0), 0);
        if (tests) monthRows.push({ month, tests, words, active, best });
      }
      feed.innerHTML = '';
      if (!monthRows.length) feed.append(h('p', { class: 'muted activity-empty' }, 'No typing activity recorded for ' + year + ' yet. Complete a test and your activity will appear here.'));
      monthRows.forEach(row => {
        const label = new Date(year, row.month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
        feed.append(h('article', { class: 'activity-feed-month' },
          h('div', {}, h('strong', {}, label), h('small', {}, row.active + ' active days')),
          h('div', { class: 'activity-feed-stats' },
            h('span', {}, row.tests.toLocaleString() + ' tests'),
            h('span', {}, row.words.toLocaleString() + ' words'),
            h('span', {}, row.best ? 'Best ' + formatSpeed(row.best) : '—'))));
      });
    }
    yearSelect.value = String(now.getFullYear());
    yearSelect.addEventListener('change', () => drawAnnualActivity(Number(yearSelect.value)));
    drawAnnualActivity(now.getFullYear());
  }
  if (ok.length) {
    const rec = ok.slice(-60);
    const c1 = h('div', { class: 'card account-chart-card' }, h('h3', {}, 'WPM progress (last ' + rec.length + ' tests)')), c2 = h('div', { class: 'card account-chart-card' }, h('h3', {}, 'Accuracy progress'));
    wrap.append(h('div', { class: 'two account-chart-grid', style: 'margin-top:1rem' }, c1, c2));
    chart(c1, { labels: rec.map((_, i) => i + 1), xTitle: 'test', series: [{ name: 'WPM', data: rec.map(r => r.wpm), color: '--main' }] });
    chart(c2, { labels: rec.map((_, i) => i + 1), xTitle: 'test', series: [{ name: 'Accuracy', data: rec.map(r => r.accuracy), color: '#6F8BFF', unit: '%' }] });
    // activity: last 14 days, 12 weeks, 12 months
    const days = [], now = new Date();
    for (let i = 13; i >= 0; i--) { const d = new Date(now); d.setDate(d.getDate() - i); const k = dayKey(d); days.push([k.slice(5), st.days[k] || { tests: 0, time: 0 }]); }
    const weeks = [], months = [];
    for (let i = 11; i >= 0; i--) { const e = new Date(now); e.setDate(e.getDate() - i * 7); const s = new Date(e); s.setDate(s.getDate() - 6); let n = 0; for (const [k, v] of Object.entries(st.days)) { const d = new Date(k + 'T00:00:00'); if (d >= new Date(dayKey(s) + 'T00:00:00') && d <= new Date(dayKey(e) + 'T23:59:59')) n += v.tests; } weeks.push([dayKey(e).slice(5), n]); }
    for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); const pre = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); months.push([pre, Object.entries(st.days).filter(([k]) => k.startsWith(pre)).reduce((a, [, v]) => a + v.tests, 0)]); }
    const a1 = h('div', { class: 'card account-chart-card' }, h('h3', {}, 'Daily activity (tests)')), a2 = h('div', { class: 'card account-chart-card' }, h('h3', {}, 'Weekly activity')), a3 = h('div', { class: 'card account-chart-card' }, h('h3', {}, 'Monthly activity'));
    wrap.append(h('div', { class: 'two account-chart-grid', style: 'margin-top:1rem' }, a1, a2, a3));
    chart(a1, { labels: days.map(d => d[0]), series: [{ name: 'Tests', data: days.map(d => d[1].tests), color: '--main', kind: 'bars', digits: 0 }] });
    chart(a2, { labels: weeks.map(d => d[0]), series: [{ name: 'Tests', data: weeks.map(d => d[1]), color: '#6F8BFF', kind: 'bars', digits: 0 }] });
    chart(a3, { labels: months.map(d => d[0]), series: [{ name: 'Tests', data: months.map(d => d[1]), color: '--main', kind: 'bars', digits: 0 }] });

    // Compact breakdowns. A zero-speed result is counted as a test, but not as a valid speed sample.
    const by = f => {
      const groups = {};
      ok.forEach(r => {
        const key = f(r);
        const group = groups[key] || (groups[key] = { n: 0, best: 0, sum: 0, speedCount: 0 });
        group.n++;
        const speed = Number(r.wpm);
        if (Number.isFinite(speed) && speed > 0) {
          group.sum += speed;
          group.speedCount++;
          group.best = Math.max(group.best, speed);
        }
      });
      return groups;
    };
    const tableOf = (groups, heading) => h('div', { class: 'table-wrap account-breakdown-table' },
      h('table', {},
        h('thead', {}, h('tr', {}, ['', 'Tests', 'Avg', 'Best'].map((label, i) => h('th', {}, i ? label : heading)))),
        h('tbody', {}, Object.entries(groups).sort((a, b) => b[1].n - a[1].n).map(([key, value]) =>
          h('tr', {},
            h('td', {}, key),
            h('td', {}, value.n),
            h('td', {}, value.speedCount ? formatSpeed(value.sum / value.speedCount) : '—'),
            h('td', {}, value.best ? formatSpeed(value.best) : '—'))))));
    const personalBests = by(r => (r.mode === 'time' ? 'time ' + r.modeValue + 's' : r.mode === 'words' ? r.modeValue + ' words' : r.mode));
    const languageStats = by(r => r.language || 'english');
    const modeStats = by(r => MODES[r.mode] || r.mode);
    const breakdownCards = [
      h('section', { class: 'card account-breakdown-card' }, h('h3', {}, 'Personal bests'), tableOf(personalBests, 'Test')),
      h('section', { class: 'card account-breakdown-card' }, h('h3', {}, 'Modes'), tableOf(modeStats, 'Mode'))
    ];
    if (Object.keys(languageStats).length > 1) {
      breakdownCards.push(h('section', { class: 'card account-breakdown-card' }, h('h3', {}, 'Languages'), tableOf(languageStats, 'Language')));
    }
    wrap.append(h('div', { class: 'grid account-breakdowns ' + (breakdownCards.length === 3 ? 'g3' : 'g2'), style: 'margin-top:1rem' }, ...breakdownCards));
    if (Object.keys(languageStats).length === 1) {
      const [language, stats] = Object.entries(languageStats)[0];
      wrap.append(h('p', { class: 'account-breakdown-note' }, 'Language: ' + language + ' · ' + stats.n.toLocaleString() + ' tests'));
    }
  }

  if (!ok.length) {
    wrap.append(h('section', { class: 'card account-insights-empty' },
      h('h3', {}, 'Progress insights'),
      h('p', { class: 'muted' }, 'Complete a successful typing test to unlock your speed, accuracy, and activity charts.')));
  }

  // Achievements: concise grid with an overall progress indicator.
  const achievementCount = ACHIEVEMENTS.length;
  const achievementPercent = achievementCount ? Math.round(st.achievements.length / achievementCount * 100) : 0;
  wrap.append(h('section', { class: 'card account-achievements-card' },
    h('div', { class: 'account-achievements-heading' },
      h('div', {}, h('h3', {}, 'Achievements'), h('p', { class: 'muted' }, 'Small milestones that track your progress.')),
      h('strong', { class: 'account-achievements-count' }, st.achievements.length + ' / ' + achievementCount + ' unlocked')),
    h('div', { class: 'account-achievements-track', role: 'progressbar', 'aria-label': 'Achievement completion', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(achievementPercent) },
      h('i', { style: 'width:' + achievementPercent + '%' })),
    h('div', { class: 'account-achievement-grid' }, ACHIEVEMENTS.map(a => {
      const unlocked = st.achievements.includes(a.id);
      return h('article', { class: 'account-achievement' + (unlocked ? ' is-unlocked' : '') },
        h('span', { class: 'account-achievement-icon', 'aria-hidden': 'true' }, unlocked ? '🏆' : '🔒'),
        h('div', { class: 'account-achievement-copy' },
          h('strong', {}, a.name),
          h('small', {}, a.desc)),
        h('span', { class: 'account-achievement-status' }, unlocked ? 'Unlocked' : 'Locked'));
    }))));

  // Test history
  if (results.length) {
    let sortKey = 'createdAt', dir = -1, q = '', mode = 'all', from = '', page = 1;
    const per = 15;
    const tbody = h('tbody');
    const info = h('span', { class: 'muted account-history-info' });
    const more = h('div', { class: 'account-history-more' });
    const cols = [
      ['createdAt', 'Date'],
      ['wpm', 'WPM'],
      ['accuracy', 'Acc %'],
      ['mode', 'Mode'],
      ['duration', 'Time'],
      ['language', 'Language'],
      ['personalBest', 'PB']
    ];

    const search = h('input', {
      type: 'search',
      placeholder: 'Search mode, language, tag or result ID…',
      'aria-label': 'Search test history',
      onInput: e => { q = e.target.value.toLowerCase(); page = 1; draw(); }
    });
    const modeFilter = h('select', {
      'aria-label': 'Filter by mode',
      onChange: e => { mode = e.target.value; page = 1; draw(); }
    }, ['all', ...Object.keys(MODES)].map(value => h('option', { value }, value === 'all' ? 'All modes' : value)));
    const dateFilter = h('input', {
      type: 'date',
      'aria-label': 'Filter from date',
      title: 'Show tests from this date onward',
      onChange: e => { from = e.target.value; page = 1; draw(); }
    });
    const resetFilters = h('button', {
      type: 'button',
      class: 'btn sm account-filter-reset',
      onClick: () => {
        q = ''; mode = 'all'; from = ''; page = 1;
        search.value = ''; modeFilter.value = 'all'; dateFilter.value = '';
        draw();
      }
    }, 'Reset filters');
    const exportCsv = h('button', {
      type: 'button',
      class: 'btn sm account-export-button',
      onClick: () => {
        const headers = ['id', 'date', 'mode', 'modeValue', 'language', 'wpm', 'rawWpm', 'accuracy', 'consistency', 'burst', 'duration', 'personalBest', 'validationStatus', 'tags'];
        const csv = [headers.join(',')].concat(results.map(r => headers.map(key =>
          key === 'date'
            ? new Date(r.createdAt).toISOString()
            : JSON.stringify(Array.isArray(r[key]) ? r[key].join(';') : r[key] ?? '')
        ).join(','))).join('\n');
        download('typing-panda-history.csv', csv, 'text/csv');
      }
    }, 'Export CSV');

    let head;
    function updateSortHeaders() {
      if (!head) return;
      Array.from(head.children).forEach((cell, index) => {
        const [key, label] = cols[index];
        cell.setAttribute('aria-sort', key === sortKey ? (dir === 1 ? 'ascending' : 'descending') : 'none');
        const arrow = cell.querySelector('.account-sort-arrow');
        if (arrow) arrow.textContent = key === sortKey ? (dir === 1 ? '↑' : '↓') : '';
        const button = cell.querySelector('button');
        if (button) button.setAttribute('aria-label', 'Sort by ' + label + (key === sortKey ? (dir === 1 ? ', ascending' : ', descending') : ''));
      });
    }

    function draw() {
      const rows = results.filter(r =>
        (mode === 'all' || r.mode === mode) &&
        (!from || r.createdAt >= new Date(from + 'T00:00:00').getTime()) &&
        (!q || [r.mode, r.language, r.id, (r.tags || []).join(' '), r.failed ? 'failed' : ''].join(' ').toLowerCase().includes(q))
      );
      rows.sort((a, b) => {
        const left = a[sortKey] ?? '';
        const right = b[sortKey] ?? '';
        return (left > right ? 1 : left < right ? -1 : 0) * dir;
      });
      const shown = rows.slice(0, page * per);
      tbody.innerHTML = '';
      shown.forEach(r => {
        const row = h('tr', {
          class: 'account-history-row',
          tabindex: '0',
          title: 'Open details for this typing test',
          onClick: () => openResult(r),
          onKeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openResult(r); } }
        },
          h('td', { 'data-label': 'Date' }, fmtDate(r.createdAt)),
          h('td', { 'data-label': 'WPM', class: 'account-number-cell' }, formatSpeed(r.wpm)),
          h('td', { 'data-label': 'Acc %', class: 'account-number-cell' }, Number.isFinite(Number(r.accuracy)) ? Number(r.accuracy).toFixed(1) : '—'),
          h('td', { 'data-label': 'Mode' }, r.mode + (r.modeValue ? ' ' + r.modeValue : '') + (r.failed ? ' · failed' : '')),
          h('td', { 'data-label': 'Time', class: 'account-number-cell' }, formatDuration(r.duration)),
          h('td', { 'data-label': 'Language' }, r.language || 'english'),
          h('td', { 'data-label': 'PB', class: 'account-pb-cell' }, r.personalBest ? '★' : '—')
        );
        tbody.append(row);
      });
      if (!rows.length) {
        tbody.append(h('tr', {}, h('td', { colspan: cols.length, class: 'empty' }, 'No results match these filters.')));
      }
      info.textContent = shown.length + ' of ' + rows.length + ' results';
      more.innerHTML = '';
      if (shown.length < rows.length) more.append(h('button', { class: 'btn', onClick: () => { page++; draw(); } }, 'Load more'));
      updateSortHeaders();
    }

    async function openResult(r) {
      let full = r;
      if (cloud.user && !r.events) {
        try {
          const details = await cloud.getResultEvents(r.id);
          if (details) full = { ...r, ...details };
        } catch { /* Detailed replay data is optional. */ }
      }
      const body = h('div', { class: 'account-result-details' });
      const resultId = String(r.id || '');
      const copyId = h('button', {
        type: 'button',
        class: 'btn sm',
        onClick: async () => {
          try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(resultId);
            toast('Result ID copied');
          } catch {
            toast('Could not copy the result ID', 'err');
          }
        }
      }, 'Copy ID');
      body.append(h('div', { class: 'account-result-id' }, h('code', {}, resultId || 'ID unavailable'), copyId));
      const modal = openModal({
        title: 'Test details',
        wide: true,
        content: body,
        actions: [{
          label: 'Delete result',
          kind: 'danger',
          close: false,
          onClick: async () => {
            if (await confirmModal('Delete this result?', 'This permanently removes it from your history.', 'Delete')) {
              try {
                if (cloud.user) await cloud.deleteResult(r.id);
                deleteLocalResult(r.id);
                results.splice(results.indexOf(r), 1);
                modal.close();
                draw();
                toast('Result deleted');
              } catch (error) {
                toast(error.message, 'err');
              }
            }
          }
        }, { label: 'Close' }]
      });
      renderResult(body, full, { saved: true });
    }

    head = h('tr', {}, cols.map(([key, label]) => h('th', { 'aria-sort': 'none' },
      h('button', {
        type: 'button',
        class: 'account-sort-button',
        onClick: () => { dir = sortKey === key ? -dir : -1; sortKey = key; draw(); }
      }, label, h('span', { class: 'account-sort-arrow', 'aria-hidden': 'true' }, '')))));

    const toolbar = h('div', { class: 'account-history-toolbar' },
      h('div', { class: 'account-history-search' }, search),
      h('div', { class: 'account-history-filters' }, modeFilter, dateFilter, resetFilters),
      h('div', { class: 'account-history-actions' }, exportCsv));
    const historyCard = h('section', { class: 'card account-history-card' },
      h('div', { class: 'account-history-heading' },
        h('div', {}, h('h3', {}, 'Test history'), h('p', { class: 'muted' }, 'Select a row to view the full test breakdown.')),
        exportCsv),
      toolbar,
      h('div', { class: 'table-wrap account-history-table' }, h('table', {}, h('thead', {}, head), tbody)),
      info,
      more);
    wrap.append(historyCard);
    draw();
  }
}