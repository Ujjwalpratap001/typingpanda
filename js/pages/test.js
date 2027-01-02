// Practice page "/": config bar, live stats, typing surface, result dashboard.
import { h, modalState, toast } from '../util.js';
import { settings, setSetting, setMany, onSettings, formatSpeed, unitLabel } from '../settings.js';
import { buildTest, moreWords, getWordset, getFavs } from '../textgen.js';
import { createTyping } from '../typing-ui.js';
import { makeKeymap } from '../keymap.js';
import { buildResult, saveFinishedResult } from '../results.js';
import { renderResult } from '../result-view.js?v=result-dashboard-1.0.74';
import { FUNBOX } from '../data.js';
import { pickMotivationalQuote } from '../motivational-quotes.js';
import * as M from '../modals.js';
import { track } from '../analytics.js';

const NON_TEST = new Set(['volume', 'soundOn', 'clickSound', 'errorSound', 'timerWarn', 'theme', 'bgUrl', 'bgOpacity', 'bgBlur', 'cBg', 'cText', 'cSub', 'cMain', 'cErr', 'reduceMotion', 'decimals', 'speedUnit', 'showCharts', 'hideNotif', 'hideTips', 'hideAverage', 'saveResults', 'quickRestart', 'focusMode', 'hideCaps', 'hideOutOfFocus']);

export function render(root) {
  const wrap = h('div', { class: 'wrap test-page' });
  const cfg = h('div', { class: 'config-bar', role: 'toolbar', 'aria-label': 'Test configuration' });
  const stage = h('div');
  root.append(wrap);
  wrap.append(h('h1', { class: 'sr-only' }, 'Free Typing Speed Test Online — check your WPM and accuracy'), cfg, stage);
  let typing = null, test = null, snapshot = null, showingResult = false, capsEl = null, soundBtn = null;
  let focusIdleTimer = 0;
  let lastMotivationalQuote = '';

  function clearTypingFocus() {
    clearTimeout(focusIdleTimer);
    focusIdleTimer = 0;
    wrap.classList.remove('focus-mode-active');
    document.body.classList.remove('typing-focus-active');
  }

  function showTypingFocus() {
    if (!settings.focusMode) return;
    wrap.classList.add('focus-mode-active');
    document.body.classList.add('typing-focus-active');
    clearTimeout(focusIdleTimer);
    focusIdleTimer = setTimeout(clearTypingFocus, 1800);
  }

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
    // Timed tests use an expandable word buffer, not a fixed 100-word target.
    // Word-count, quote, and custom-text tests show their actual selected text length.
    const initialTotal = test.zen || test.limitMs != null
      ? null
      : settings.mode === 'words'
        ? Math.max(1, Number(test.modeValue || settings.words) || test.words.length)
        : test.words.length;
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
        const currentTotal = initialTotal;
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
    const mkStat = (show, label) => {
      if (!show) return null;
      const v = h('span', {}, '0');
      row.append(h('div', { class: 'lv' }, v, h('small', {}, label)));
      return v;
    };
    const timerEl = settings.timerStyle !== 'none' ? mkStat(true, test.limitMs != null ? 'seconds left' : 'seconds') : null;
    if (timerEl && test.limitMs != null) timerEl.textContent = String(Math.ceil(test.limitMs / 1000));
    const wpmEl = mkStat(settings.showWpm, unitLabel().toLowerCase());
    const accEl = mkStat(settings.showAcc, 'accuracy %');
    const errEl = mkStat(settings.showErrors, 'errors');
    const tick = (live, t) => {
      wordCounter.update(live.words);
      if (timerEl) timerEl.textContent = test.limitMs != null ? String(Math.max(0, Math.ceil((test.limitMs - t) / 1000))) : String(Math.floor(t / 1000));
      if (wpmEl) wpmEl.textContent = formatSpeed(live.wpm);
      if (accEl) accEl.textContent = live.acc.toFixed(0);
      if (errEl) errEl.textContent = String(live.errors);
    };
    return { row, tick };
  }
  function newTest(repeat) {
    if (typing) { typing.destroy(); typing = null; }
    showingResult = false; clearTypingFocus(); cfg.style.display = '';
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
      onStart: () => { showTypingFocus(); track('test_start', { mode: settings.mode }); },
      onActivity: showTypingFocus,
      onTick: (l, t) => live.tick(l, t),
      onFinish: (eng, info) => finish(eng, info)
    });
    soundBtn = h('button', { class: 'opt', type: 'button', 'aria-pressed': settings.soundOn, 'aria-label': settings.soundOn ? 'Turn sound off' : 'Turn sound on', onClick: () => setSetting('soundOn', !settings.soundOn) }, settings.soundOn ? '🔊 sound on' : '🔇 sound off');
    const controls = h('div', { class: 'test-controls' },
      h('button', { class: 'opt', onClick: () => newTest(false), 'aria-label': 'Restart test', title: 'Restart (Tab)' }, '↻ restart'),
      h('button', { class: 'opt', onClick: () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => toast('Full screen is not available here', 'err')) }, '⛶ full screen'),
      soundBtn,
      h('button', { class: 'opt', onClick: () => M.focusModal() }, 'focus mode'),
      h('button', { class: 'opt', onClick: () => M.shortcutsModal() }, '⌨ shortcuts'),
      test.zen && h('button', { class: 'opt', onClick: () => typing && typing.finishNow(), 'aria-label': 'Finish zen test' }, '✓ finish'));
    stage.append(controls);
    if (!settings.hideTips) {
      lastMotivationalQuote = pickMotivationalQuote(lastMotivationalQuote);
      stage.append(h('div', { class: 'tip motivation-quote', role: 'note', 'aria-label': 'Motivational quote' },
        h('span', { class: 'motivation-quote-mark', 'aria-hidden': 'true' }, '“'),
        h('span', { class: 'motivation-quote-text' }, lastMotivationalQuote),
        h('span', { class: 'motivation-quote-mark', 'aria-hidden': 'true' }, '”')));
    }
    typing.focus();
  }

  async function finish(eng, info) {
    clearTypingFocus();
    if (!eng.summary) return;
    const r = buildResult(eng, test, info.startedAt, info.focusLoss);
    if (!r.failed && settings.minWpm > 0 && r.wpm < settings.minWpm) r.failed = 'minWpm';
    if (!r.failed && settings.minAcc > 0 && r.accuracy < settings.minAcc) r.failed = 'minAcc';
    if (!r.failed && r.duration < 1) { newTest(false); return; }
    track('test_complete', { mode: r.mode, wpm_bucket: Math.floor(r.wpm / 10) * 10, accuracy: Math.round(r.accuracy) });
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
    if (e.type === 'keydown' && ((q === 'tab' && e.key === 'Tab') || (q === 'esc' && e.key === 'Escape'))) {
      const ae = document.activeElement;
      if (q === 'tab' && ae && ae !== typing?.input && /^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      e.preventDefault(); newTest(false); return;
    }
    if (showingResult) { if (e.key === 'Enter' && document.activeElement.tagName !== 'BUTTON') newTest(false); return; }
    if (typing && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement !== typing.input && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) typing.focus();
  }
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKey);
  const onRestart = () => newTest(false);
  document.addEventListener('panda:restart', onRestart);
  const off = onSettings(k => {
    if (NON_TEST.has(k)) {
      if (k === 'focusMode') {
        if (settings.focusMode && typing && typing.engine.started && !typing.engine.ended) showTypingFocus();
        else clearTypingFocus();
      }
      if (k === 'soundOn' && soundBtn) {
        soundBtn.textContent = settings.soundOn ? '🔊 sound on' : '🔇 sound off';
        soundBtn.setAttribute('aria-pressed', String(!!settings.soundOn));
        soundBtn.setAttribute('aria-label', settings.soundOn ? 'Turn sound off' : 'Turn sound on');
      }
      return;
    }
    buildConfig();
    if (!showingResult || k === '*' || k === 'mode') newTest(false);
  });
  buildConfig(); newTest(false);


  return () => { clearTypingFocus(); document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKey); document.removeEventListener('panda:restart', onRestart); off(); typing && typing.destroy(); };
}
