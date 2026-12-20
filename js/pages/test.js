// Practice page "/": config bar, live stats, typing surface, result dashboard.
import { h, modalState, toast } from '../util.js';
import { settings, setSetting, setMany, onSettings, formatSpeed, unitLabel } from '../settings.js';
import { buildTest, moreWords, getWordset, getFavs } from '../textgen.js';
import { createTyping } from '../typing-ui.js?progress-sync-6f01a102';
import { makeKeymap } from '../keymap.js';
import { buildResult, saveFinishedResult } from '../results.js';
import { renderResult } from '../result-view.js';
import { FUNBOX } from '../data.js';
import * as M from '../modals.js';

const NON_TEST = new Set(['volume', 'soundOn', 'clickSound', 'errorSound', 'timerWarn', 'theme', 'bgUrl', 'bgOpacity', 'bgBlur', 'cBg', 'cText', 'cSub', 'cMain', 'cErr', 'reduceMotion', 'decimals', 'speedUnit', 'showCharts', 'hideNotif', 'hideTips', 'hideAverage', 'saveResults', 'quickRestart', 'focusMode', 'hideCaps', 'hideOutOfFocus']);
const TIPS = ['Press Tab to restart instantly.', 'Ctrl+K opens the command palette.', 'Accuracy first — speed follows.', 'Try Zen mode to warm up without a timer.', 'Alt+P toggles punctuation, Alt+N toggles numbers.', 'Use Learn mode to build proper finger habits.', 'Save your favourite setups as presets.'];

export function render(root) {
  const wrap = h('div', { class: 'wrap test-page' });
  const cfg = h('div', { class: 'config-bar', role: 'toolbar', 'aria-label': 'Test configuration' });
  const stage = h('div');
  root.append(wrap); wrap.append(cfg, stage);
  let typing = null, test = null, snapshot = null, showingResult = false, capsEl = null, soundBtn = null;

  function buildConfig() {
    cfg.innerHTML = '';
    const s = settings;
    const o = (label, on, fn, title) => h('button', { class: 'opt' + (on ? ' on' : ''), 'aria-pressed': on, title, onClick: fn }, label);
    const sep = () => h('span', { class: 'sep' });
    const times = [15, 30, 60, 120], wordsN = [10, 25, 50, 100];
    if (s.mode === 'time' || s.mode === 'words') cfg.append(o('@ punctuation', s.punctuation, () => setSetting('punctuation', !s.punctuation)), o('# numbers', s.numbers, () => setSetting('numbers', !s.numbers)), sep());
    cfg.append(...['time', 'words', 'quote', 'zen', 'custom'].map(m => o(m, s.mode === m, () => setSetting('mode', m))), sep());
    if (s.mode === 'time') cfg.append(...times.map(t => o(String(t), s.time === t, () => setSetting('time', t))), o('custom', !times.includes(s.time), () => M.customDurationModal(), 'Custom duration'));
    if (s.mode === 'words') cfg.append(...wordsN.map(t => o(String(t), s.words === t, () => setSetting('words', t))), o('custom', !wordsN.includes(s.words), () => M.customWordsModal(), 'Custom word count'));
    if (s.mode === 'quote') cfg.append(...['all', 'short', 'medium', 'long', 'very long'].map(l => o(l, s.quoteLen === l && !s.quoteFav, () => setMany({ quoteLen: l, quoteFav: false, quoteId: '' }))), o('★ favourites', s.quoteFav, () => { if (!getFavs().length) return toast('Favourite some quotes first (search icon).', 'err'); setMany({ quoteFav: !s.quoteFav, quoteId: '' }); }), o('search', false, () => M.quoteModal()));
    if (s.mode === 'custom') cfg.append(o('edit text', false, () => M.customTextModal()), o(s.customLimit === 'text' ? 'whole text' : s.customLimit === 'words' ? s.customLimitValue + ' words' : s.customLimitValue + 's', false, () => M.customTextModal()));
    if (s.mode === 'zen') cfg.append(h('span', { class: 'opt', style: 'cursor:default' }, 'type freely · Shift+Enter to finish'));
    cfg.append(sep(), o(getWordset(s.wordset).name.replace('English — ', '').replace('Code — ', '‹/› '), false, () => M.wordsetModal(), 'Language & wordset'),
      o('presets', false, () => M.presetsModal()), o(s.funbox === 'none' ? 'funbox' : '⚡ ' + FUNBOX.find(f => f.id === s.funbox).name, s.funbox !== 'none', () => M.funboxModal(), 'Experimental modes (not ranked)'));
  }

  function liveRow() {
    const row = h('div', {
      class: 'live-row words-only-live word-count-live' + (settings.hideLive ? ' hidden' : ''),
      'aria-hidden': 'true'
    });
    const initialTotal = test.zen ? null : test.words.length;
    const counter = h('span', {
      class: 'words-odometer',
      'aria-label': initialTotal == null ? '0 words completed' : `0/${initialTotal} words completed`
    });
    const digitsEl = h('span', { class: 'words-odometer-digits' });
    const divider = h('span', { class: 'words-odometer-divider', 'aria-hidden': 'true' }, '/');
    const totalEl = h('span', { class: 'words-odometer-total', 'aria-hidden': 'true' }, initialTotal == null ? '' : String(initialTotal));
    if (initialTotal == null) {
      divider.hidden = true;
      totalEl.hidden = true;
    }
    counter.append(digitsEl, divider, totalEl);
    const columns = [];
    let lastValue = 0;

    const addColumn = () => {
      const viewport = h('span', { class: 'words-odometer-digit', 'aria-hidden': 'true' });
      const strip = h('span', { class: 'words-odometer-strip' });
      for (let i = 0; i < 20; i++) strip.append(h('span', { class: 'words-odometer-number' }, String(i % 10)));
      viewport.append(strip);
      digitsEl.append(viewport);
      strip.style.transform = 'translate3d(0, -10em, 0)';
      strip.getBoundingClientRect();
      const column = { viewport, strip, position: 10 };
      columns.push(column);
      return column;
    };

    const wordCounter = {
      update(nextValue) {
        const value = Math.max(0, Math.floor(Number(nextValue) || 0));
        const digits = String(value).split('').reverse();
        while (columns.length < digits.length) addColumn();
        const movingUp = value >= lastValue;

        columns.forEach((column, index) => {
          if (index >= digits.length) {
            column.viewport.classList.add('is-hidden');
            return;
          }
          column.viewport.classList.remove('is-hidden');
          const digit = Number(digits[index]);
          const currentDigit = ((column.position % 10) + 10) % 10;
          const step = movingUp
            ? (digit - currentDigit + 10) % 10
            : -((currentDigit - digit + 10) % 10);
          const target = column.position + step;

          while (target >= column.strip.children.length - 10) {
            for (let i = 0; i < 10; i++) {
              column.strip.append(h('span', { class: 'words-odometer-number' }, String(i)));
            }
          }
          column.strip.style.transform = `translate3d(0, -${target}em, 0)`;
          column.position = target;
        });

        lastValue = value;
        const currentTotal = test.zen ? null : test.words.length;
        divider.hidden = currentTotal == null;
        totalEl.hidden = currentTotal == null;
        if (currentTotal != null) totalEl.textContent = String(currentTotal);
        counter.setAttribute('aria-label', currentTotal == null
          ? `${value} words completed`
          : `${value}/${currentTotal} words completed`);
      }
    };

    row.append(h('div', { class: 'lv word-count-lv' }, counter, h('small', {}, 'words completed')));
    wordCounter.update(0);

    const tick = live => wordCounter.update(live.words);
    return { row, tick };
  }
  function newTest(repeat) {
    if (typing) { typing.destroy(); typing = null; }
    showingResult = false; wrap.classList.remove('focus-mode-active'); cfg.style.display = '';
    stage.innerHTML = '';
    stage.classList.remove('result-stage');
    if (repeat && snapshot) test = { ...snapshot, words: snapshot.words.slice() };
    else test = buildTest();
    if (settings.mode === 'quote' && test.quote) settings.quoteId = settings.repeatQuotes ? test.quote.id : '';
    snapshot = { ...test, words: test.words.slice() };
    if (test.noQuote) { stage.append(h('div', { class: 'card empty' }, h('h3', {}, 'No quotes match'), h('p', {}, 'Try another length or clear the favourites filter.'), h('button', { class: 'btn primary', onClick: () => setMany({ quoteLen: 'all', quoteFav: false, quoteId: '' }) }, 'Show all quotes'))); return; }
    if (test.noCustom) { stage.append(h('div', { class: 'card empty' }, h('h3', {}, 'No custom text yet'), h('p', {}, 'Paste or type the text you want to practise.'), h('button', { class: 'btn primary', onClick: () => M.customTextModal() }, 'Add custom text'))); return; }
    const live = liveRow();
    const mount = h('div', { class: 'typing-wrap' });
    const km = settings.keymap ? makeKeymap(settings.layout) : null;
    capsEl = h('div', { class: 'caps-warn', 'aria-live': 'polite' });
    stage.append(h('div', { class: 'typing-wrap' }, live.row), mount, capsEl, test.quote && h('div', { class: 'quote-info' }, `${test.quote.author} — ${test.quote.source}`), km && km.el);
    typing = createTyping({
      mount, test, moreWords: test.limitMs ? (settings.mode === 'custom' ? () => test.base : moreWords) : null,
      onTarget: km ? km.highlight : null,
      onStart: () => { if (settings.focusMode) wrap.classList.add('focus-mode-active'); },
      onTick: l => live.tick(l),
      onFinish: (eng, info) => finish(eng, info)
    });
    soundBtn = h('button', { class: 'opt', type: 'button', 'aria-pressed': settings.soundOn, 'aria-label': settings.soundOn ? 'Turn sound off' : 'Turn sound on', onClick: () => setSetting('soundOn', !settings.soundOn) }, settings.soundOn ? '🔊 sound on' : '🔇 sound off');
    const controls = h('div', { class: 'test-controls' },
      h('button', { class: 'opt', onClick: () => newTest(false), 'aria-label': 'Restart test', title: 'Restart (Tab)' }, '↻ restart'),
      h('button', { class: 'opt', onClick: () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => toast('Full screen is not available here', 'err')) }, '⛶ full screen'),
      soundBtn,
      h('button', { class: 'opt', onClick: () => M.focusModal() }, 'focus mode'),
      h('button', { class: 'opt', onClick: () => M.shortcutsModal() }, '⌨ shortcuts'));
    stage.append(controls);
    if (!settings.hideTips) stage.append(h('div', { class: 'tip' }, '💡 ' + TIPS[Math.floor(Math.random() * TIPS.length)]));
    typing.focus();
  }

  async function finish(eng, info) {
    wrap.classList.remove('focus-mode-active');
    if (!eng.summary) return;
    const r = buildResult(eng, test, info.startedAt, info.focusLoss);
    if (!r.failed && settings.minWpm > 0 && r.wpm < settings.minWpm) r.failed = 'minWpm';
    if (!r.failed && settings.minAcc > 0 && r.accuracy < settings.minAcc) r.failed = 'minAcc';
    if (!r.failed && r.duration < 1) { newTest(false); return; }
    const out = await saveFinishedResult(r);
    if (!wrap.isConnected) return;
    showingResult = true; cfg.style.display = 'none'; stage.innerHTML = ''; stage.classList.add('result-stage');
    renderResult(stage, r, { pb: out.pb, saved: out.saved, onNext: () => newTest(false), onRepeat: () => newTest(true) });
    window.scrollTo({ top: 0 });
  }

  function onKey(e) {
    if (modalState.open) return;
    if (e.getModifierState && capsEl && !settings.hideCaps) capsEl.textContent = e.getModifierState('CapsLock') ? '⇪ Caps Lock is on' : '';
    const q = settings.quickRestart;
    if ((q === 'tab' && e.key === 'Tab') || (q === 'esc' && e.key === 'Escape')) { e.preventDefault(); newTest(false); return; }
    if (showingResult) { if (e.key === 'Enter' && document.activeElement.tagName !== 'BUTTON') newTest(false); return; }
    if (typing && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement !== typing.input && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) typing.focus();
  }
  const onMove = () => wrap.classList.remove('focus-mode-active');
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKey);
  wrap.addEventListener('mousemove', onMove);
  const onRestart = () => newTest(false);
  document.addEventListener('panda:restart', onRestart);
  const off = onSettings(k => { if (NON_TEST.has(k)) { if (k === 'soundOn' && soundBtn) { soundBtn.textContent = settings.soundOn ? '🔊 sound on' : '🔇 sound off'; soundBtn.setAttribute('aria-pressed', String(!!settings.soundOn)); soundBtn.setAttribute('aria-label', settings.soundOn ? 'Turn sound off' : 'Turn sound on'); } return; } buildConfig(); if (!showingResult || k === '*' || k === 'mode') newTest(false); });
  buildConfig(); newTest(false);

  // Visible homepage copy gives visitors and search engines a clear explanation of Typing Panda.
  wrap.append(h('section', {
    class: 'card',
    style: 'max-width:900px;margin:3rem auto 1rem;padding:clamp(1.25rem,3vw,2rem);line-height:1.7'
  },
    h('h1', { style: 'font-size:clamp(1.55rem,3vw,2rem);margin:0 0 .75rem' }, 'Typing Panda — Free Online Typing Test & Practice'),
    h('p', {}, 'Typing Panda is a free online typing practice website that helps you measure and improve your typing speed, words per minute (WPM), and accuracy. Start a typing test in your browser, practise at your own pace, and review your performance when you finish.'),
    h('h2', { style: 'margin-top:1.5rem' }, 'Practice and improve with Typing Panda'),
    h('p', {}, 'Choose a timed test, practise with quotes, or use your own text. Typing Panda also includes guided touch-typing lessons and tools to help you build consistent keyboard skills.'),
    h('ul', { style: 'padding-left:1.35rem' },
      h('li', {}, 'Free online typing tests with time and word-count options.'),
      h('li', {}, 'Live typing speed, WPM, accuracy, and detailed result analysis.'),
      h('li', {}, 'Touch-typing lessons for beginners, from the home row to paragraphs.'),
      h('li', {}, 'Quotes, custom text, personal progress, and leaderboards.')),
    h('h2', { style: 'margin-top:1.5rem' }, 'How to use the typing speed test'),
    h('p', {}, 'Choose a test mode and duration above, then start typing the words shown. When the test ends, review your WPM and accuracy to see how you performed. WPM means words per minute; a common calculation treats five correctly typed characters as one word.'),
    h('p', {}, 'Learning touch typing? Open ', h('a', { href: '#/learn' }, 'Typing Panda Learn mode'), ' for guided lessons, or visit the ', h('a', { href: '#/about' }, 'About Typing Panda'), ' page for more details about features and scoring.'),
    h('h2', { style: 'margin-top:1.5rem' }, 'Typing Panda frequently asked questions'),
    h('details', { style: 'margin:.7rem 0' },
      h('summary', { style: 'cursor:pointer;font-weight:700' }, 'Is Typing Panda free?'),
      h('p', {}, 'Yes. You can use the typing test and practise as a guest without creating an account. Signing in adds account features such as cloud sync and leaderboards.')),
    h('details', { style: 'margin:.7rem 0' },
      h('summary', { style: 'cursor:pointer;font-weight:700' }, 'What does WPM mean?'),
      h('p', {}, 'WPM means words per minute. It is a standard way to describe typing speed, with five characters commonly counted as one word.')),
    h('details', { style: 'margin:.7rem 0' },
      h('summary', { style: 'cursor:pointer;font-weight:700' }, 'Can beginners learn typing on Typing Panda?'),
      h('p', {}, 'Yes. Learn mode provides guided touch-typing lessons that start with the home row and progress to full sentences and paragraphs.'))
  ));
  return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKey); document.removeEventListener('panda:restart', onRestart); off(); typing && typing.destroy(); };
}
