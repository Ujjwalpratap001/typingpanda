import { h, debounce } from '../util.js';
import { cloud } from '../backend.js?leaderboard-fixes-20261219';
import { notConfigured } from './login.js';
import { setQuery } from '../router.js';
import { formatSpeed, unitLabel } from '../settings.js';
import { WORDSETS } from '../data.js';
import { DEFAULT_AVATAR } from '../avatar.js';

const VALUES = { time: [15, 30, 60, 120], words: [10, 25, 50, 100], quote: ['all', 'short', 'medium', 'long', 'very long'] };
const LANGS = [['english', 'English'], ...WORDSETS.filter(w => w.lang === 'Code').map(w => [w.id, w.name])];
const PER = 20;

const formatActive = value => {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours ? `${hours}h ${minutes}m` : minutes ? `${minutes}m ${remainder}s` : `${remainder}s`;
};

function avatar(user) {
  return h('img', {
    class: 'avatar',
    src: user.avatar || DEFAULT_AVATAR,
    alt: '',
    loading: 'lazy',
    style: 'width:30px;height:30px;object-fit:cover;flex:0 0 30px'
  });
}

export async function render(root, params, query) {
  root.append(h('section', { class: 'band band-hero', style: 'padding:2.4rem 0' },
    h('div', { class: 'wrap' },
      h('h1', {}, 'Leaderboards'),
      h('p', {}, 'Celebrate consistent practice, typing volume and verified speed.'))));
  const wrap = h('div', { class: 'wrap pad' });
  root.append(wrap);
  if (!cloud.enabled) return wrap.append(notConfigured());
  wrap.append(h('div', { class: 'spinner' }));
  await cloud.ready;
  wrap.innerHTML = '';
  if (!cloud.enabled) return wrap.append(notConfigured());

  const f = {
    category: ['active', 'typed', 'speed'].includes(query.category) ? query.category : 'active',
    period: query.period || 'alltime',
    mode: query.mode || 'time',
    value: query.value || '60',
    language: query.language || 'english',
    difficulty: query.difficulty || 'any',
    friends: query.friends === '1',
    page: Math.max(1, +query.page || 1)
  };
  let rows = [], jump = '';
  const bar = h('div', { class: 'card', style: 'margin-bottom:1rem' });
  const out = h('div');
  wrap.append(bar, out);

  function sync() {
    setQuery({
      category: f.category,
      period: f.period,
      mode: f.mode,
      value: f.value,
      language: f.language,
      difficulty: f.difficulty,
      friends: f.friends ? 1 : 0,
      page: f.page
    });
  }

  const sel = (key, options, label) => h('label', { class: 'f', style: 'margin:0' },
    label,
    h('select', {
      value: String(f[key]),
      onChange: event => {
        f[key] = event.target.value;
        if (key === 'category') {
          f.page = 1;
          if (f.category !== 'speed' && f.period === 'weekly') f.period = 'alltime';
          if (f.category === 'speed' && !['alltime', 'weekly', 'daily'].includes(f.period)) f.period = 'alltime';
        }
        if (key === 'mode') f.value = String(VALUES[f.mode][0]);
        f.page = 1;
        sync();
        build();
        load();
      }
    }, options.map(([value, title]) => h('option', {
      value,
      selected: String(f[key]) === String(value)
    }, title))));

  function build() {
    bar.innerHTML = '';
    const periodOptions = f.category === 'speed'
      ? [['alltime', 'All-time'], ['weekly', 'This week'], ['daily', 'Today']]
      : [['alltime', 'All-time'], ['daily', 'Today']];
    const controls = [
      sel('category', [['active', 'Most Active'], ['typed', 'Most Typed'], ['speed', 'Speed']], 'Category'),
      sel('period', periodOptions, 'Period')
    ];

    if (f.category === 'speed') {
      controls.push(
        sel('mode', [['time', 'Time'], ['words', 'Words'], ['quote', 'Quote']], 'Mode'),
        sel('value', VALUES[f.mode].map(value => [
          value,
          f.mode === 'time' ? value + ' s' : f.mode === 'words' ? value + ' words' : value
        ]), f.mode === 'quote' ? 'Length' : f.mode === 'time' ? 'Duration' : 'Word count'),
        sel('language', LANGS, 'Language'),
        sel('difficulty', [['any', 'Any'], ['normal', 'Normal'], ['expert', 'Expert'], ['master', 'Master']], 'Difficulty'),
        h('label', { class: 'row', style: 'margin-bottom:.5rem' },
          h('span', { class: 'switch' },
            h('input', {
              type: 'checkbox',
              checked: f.friends,
              onChange: event => {
                if (event.target.checked && !cloud.user) {
                  event.target.checked = false;
                  out.prepend(h('p', { class: 'field-err' }, 'Sign in to see friends only.'));
                  return;
                }
                f.friends = event.target.checked;
                f.page = 1;
                sync();
                load();
              }
            }),
            h('i')),
          'Friends only')
      );
    }

    const jumpIn = h('input', {
      type: 'search',
      placeholder: 'Jump to username…',
      value: jump,
      'aria-label': 'Jump to username',
      style: 'min-width:180px',
      onInput: debounce(event => {
        jump = event.target.value.trim().toLowerCase();
        const index = rows.findIndex(row => String(row.username || '').toLowerCase() === jump);
        if (index >= 0) {
          f.page = Math.floor(index / PER) + 1;
          sync();
          draw();
        } else if (jump) draw(jump);
        else draw();
      }, 300)
    });
    controls.push(jumpIn, h('button', { class: 'btn sm', onClick: load }, '↻ Refresh'));
    bar.append(h('div', { class: 'row', style: 'align-items:flex-end' }, controls));
  }

  async function load() {
    out.innerHTML = '';
    out.append(h('div', { class: 'spinner', role: 'status' }));
    try {
      if (f.category === 'speed') {
        rows = await cloud.getLeaderboard({
          period: f.period,
          mode: f.mode,
          value: f.value,
          language: f.language,
          difficulty: f.difficulty,
          friendsOnly: f.friends,
          limit: 100
        });
      } else {
        rows = await cloud.getActivityLeaderboard({
          period: f.period === 'daily' ? 'daily' : 'alltime',
          category: f.category,
          limit: 100
        });
      }
      draw();
    } catch (error) {
      out.innerHTML = '';
      out.append(h('div', { class: 'card empty' },
        h('h3', {}, 'Could not load the leaderboard'),
        h('p', {}, cloud.errText(error)),
        h('p', { class: 'muted' }, 'Activity boards need the Firebase Functions and Firestore indexes from the latest main branch deployment.'),
        h('button', { class: 'btn primary', onClick: load }, 'Try again')));
    }
  }

  function draw(highlight) {
    out.innerHTML = '';
    if (!rows.length) {
      const message = f.category === 'active'
        ? 'No verified typing activity has been recorded for this period yet.'
        : f.category === 'typed'
          ? 'No verified typing volume has been recorded for this period yet.'
          : f.friends
            ? 'None of your friends have a result in this category.'
            : 'Nobody has a valid result in this category — you could be first!';
      return out.append(h('div', { class: 'card empty' },
        h('h3', {}, 'No results yet'),
        h('p', {}, message),
        h('a', { class: 'btn primary', href: '#/' }, 'Take a test')));
    }

    const mineIdx = cloud.user ? rows.findIndex(row => row.userId === cloud.user.uid) : -1;
    if (cloud.user) {
      const rankText = mineIdx >= 0
        ? `#${mineIdx + 1} in the ${f.category === 'active' ? 'Most Active' : f.category === 'typed' ? 'Most Typed' : 'Speed'} board`
        : 'Not currently in the top ' + rows.length;
      out.append(h('div', { class: 'card flat', style: 'margin-bottom:.8rem' },
        h('b', {}, 'Your rank: '), rankText));
    }

    const pages = Math.ceil(rows.length / PER);
    f.page = Math.min(Math.max(1, f.page), pages);
    const start = (f.page - 1) * PER;
    const slice = rows.slice(start, start + PER);
    let headers, rowViews;

    if (f.category === 'active') {
      headers = ['#', 'User', 'Active time', 'Active days', 'Sessions'];
      rowViews = slice.map((row, index) => h('tr', {
        class: (cloud.user && row.userId === cloud.user.uid) || (highlight && String(row.username || '').toLowerCase().includes(highlight)) ? 'me' : ''
      },
        h('td', {}, start + index + 1),
        h('td', {}, h('span', { class: 'row', style: 'flex-wrap:nowrap;align-items:center' },
          avatar(row), h('a', { href: '#/profile/' + row.username }, row.username || 'user'))),
        h('td', {}, h('b', {}, formatActive(row.activeSeconds))),
        h('td', {}, Number(row.activeDays || 0).toLocaleString()),
        h('td', {}, Number(row.activeSessions || 0).toLocaleString())));
    } else if (f.category === 'typed') {
      headers = ['#', 'User', 'Words', 'Characters', 'Keystrokes', 'Sessions'];
      rowViews = slice.map((row, index) => h('tr', {
        class: (cloud.user && row.userId === cloud.user.uid) || (highlight && String(row.username || '').toLowerCase().includes(highlight)) ? 'me' : ''
      },
        h('td', {}, start + index + 1),
        h('td', {}, h('span', { class: 'row', style: 'flex-wrap:nowrap;align-items:center' },
          avatar(row), h('a', { href: '#/profile/' + row.username }, row.username || 'user'))),
        h('td', {}, h('b', {}, Number(row.wordsTyped || 0).toLocaleString())),
        h('td', {}, Number(row.charactersTyped || 0).toLocaleString()),
        h('td', {}, Number(row.keystrokes || 0).toLocaleString()),
        h('td', {}, Number(row.activeSessions || 0).toLocaleString())));
    } else {
      headers = ['#', 'User', unitLabel(), 'Accuracy', 'Test', 'Date'];
      rowViews = slice.map((row, index) => h('tr', {
        class: (cloud.user && row.userId === cloud.user.uid) || (highlight && String(row.username || '').toLowerCase().includes(highlight)) ? 'me' : ''
      },
        h('td', {}, start + index + 1),
        h('td', {}, h('span', { class: 'row', style: 'flex-wrap:nowrap;align-items:center' },
          avatar(row), h('a', { href: '#/profile/' + row.username }, row.username || 'user'))),
        h('td', {}, h('b', {}, formatSpeed(row.wpm))),
        h('td', {}, Number(row.accuracy || 0).toFixed(1) + '%'),
        h('td', {}, `${row.mode} ${row.modeValue}${row.punctuation ? ' @' : ''}${row.numbers ? ' #' : ''}${row.difficulty !== 'normal' ? ' · ' + row.difficulty : ''}`),
        h('td', {}, new Date(row.createdAt).toLocaleDateString())));
    }

    out.append(h('div', { class: 'table-wrap' },
      h('table', {},
        h('thead', {}, h('tr', {}, headers.map(title => h('th', {}, title)))),
        h('tbody', {}, rowViews))));

    if (pages > 1) {
      out.append(h('div', { class: 'row', style: 'justify-content:center;margin-top:1rem' },
        h('button', { class: 'btn sm', disabled: f.page <= 1, onClick: () => { f.page--; sync(); draw(); } }, '← Prev'),
        h('span', { class: 'muted' }, `Page ${f.page} of ${pages}`),
        h('button', { class: 'btn sm', disabled: f.page >= pages, onClick: () => { f.page++; sync(); draw(); } }, 'Next →')));
    }
  }

  build();
  load();
}
