// The result dashboard shown after a test (and when opening a saved result).
import { h, toast, copyText, download, fmtDate } from './util.js';
import { settings, formatSpeed, unitLabel } from './settings.js';
import { chart } from './charts.js';
import { getPB, addLocalResult, updateLocalResult, uploadResult } from './results.js';
import { getWordset } from './textgen.js';
import { replayModal } from './replay.js';
import { tagsModal, eventHistoryModal, practiceWordsModal } from './modals.js';
import { cloud } from './backend.js';
import { adSlot } from './ads.js';
import { track } from './analytics.js';
import { gradeForResult } from './result-grade.js';

const FAIL = { word: 'Expert difficulty: a word was incorrect', letter: 'Master difficulty: a letter was incorrect', burst: 'A word was slower than your minimum burst', minWpm: 'Below your minimum WPM', minAcc: 'Below your minimum accuracy' };
const modeLabel = r => ({ time: `time ${r.modeValue}s`, words: `${r.modeValue} words`, quote: `quote (${r.modeValue})`, zen: 'zen', custom: 'custom text' }[r.mode] || r.mode);

function keystrokeStats(r) {
  const events = Array.isArray(r.events) ? r.events : null;
  const fallback = (Number(r.correctKeys) || 0) + (Number(r.wrongKeys) || 0);
  return {
    total: events ? events.length : fallback,
    spaces: events ? events.filter(e => e && e[1] === 's').length : null,
    corrections: events ? events.filter(e => e && (e[1] === 'b' || e[1] === 'w')).length : null
  };
}

export function resultText(r) {
  const grade = gradeForResult(r), keys = keystrokeStats(r);
  const spaces = keys.spaces == null ? 'spaces included' : `${keys.spaces} spaces included`;
  return `Typing Panda — Grade ${grade.grade} (${grade.score}/100) · ${formatSpeed(r.wpm)} ${unitLabel()} · ${r.accuracy.toFixed(0)}% accuracy · ${r.consistency.toFixed(0)}% consistency · ${modeLabel(r)} · ${keys.total} keystrokes (${spaces})${r.punctuation ? ' · punctuation' : ''}${r.numbers ? ' · numbers' : ''} (raw ${formatSpeed(r.rawWpm)}, ${Number(r.duration).toFixed(2)}s)`;
}

function resultImage(r) {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 630;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 1200, 630);
  g.addColorStop(0, '#1A4DFF'); g.addColorStop(0.55, '#0c2bb5'); g.addColorStop(1, '#050D2E');
  x.fillStyle = g; x.fillRect(0, 0, 1200, 630);
  const rg = x.createRadialGradient(1050, 60, 10, 1050, 60, 380); rg.addColorStop(0, 'rgba(198,255,0,.55)'); rg.addColorStop(1, 'rgba(198,255,0,0)'); x.fillStyle = rg; x.fillRect(0, 0, 1200, 630);
  x.fillStyle = '#fff'; x.font = '800 40px Manrope, Inter, sans-serif'; x.fillText('Typing Panda', 70, 95);
  x.fillStyle = '#C6FF00'; x.font = '800 210px Manrope, Inter, sans-serif'; x.fillText(formatSpeed(r.wpm), 70, 340);
  x.fillStyle = '#cdd7ff'; x.font = '700 34px Inter, sans-serif'; x.fillText(unitLabel(), 78, 392);
  x.fillStyle = '#fff'; x.font = '800 54px Manrope, Inter, sans-serif';
  [['accuracy', r.accuracy.toFixed(0) + '%'], ['raw', formatSpeed(r.rawWpm)], ['consistency', r.consistency.toFixed(0) + '%']].forEach(([k, v], i) => { x.fillStyle = '#fff'; x.font = '800 54px Manrope, Inter, sans-serif'; x.fillText(v, 70 + i * 270, 490); x.fillStyle = '#b9c6ff'; x.font = '600 24px Inter, sans-serif'; x.fillText(k, 70 + i * 270, 525); });
  const grade = gradeForResult(r);
  x.fillStyle = '#fff'; x.font = '700 28px Inter, sans-serif'; x.fillText('YOUR GRADE', 880, 220);
  x.fillStyle = '#FFE28A'; x.font = '900 142px Manrope, Inter, sans-serif'; x.fillText(grade.grade, 860, 370);
  x.fillStyle = '#fff'; x.font = '700 38px Inter, sans-serif'; x.fillText(`${grade.score}/100`, 880, 425);
  x.fillStyle = '#b9c6ff'; x.font = '600 26px Inter, sans-serif'; x.fillText(modeLabel(r) + ' · ' + getWordset(r.wordset).name, 70, 590);
  return c;
}

export function renderResult(root, r, ctx = {}) {
  const S = settings, d = +S.decimals, pb = ctx.pb || {}, best = getPB(r);
  const hero = h('div', { class: 'result-hero' });
  const badges = h('div', { class: 'result-badges' },
    r.failed && h('span', { class: 'fail-badge' }, 'Test failed — ' + (FAIL[r.failed] || r.failed)),
    pb.wpm && !pb.first && h('span', { class: 'pb-badge' }, '🏆 New personal best!'), ' ',
    pb.first && !r.failed && h('span', { class: 'pb-badge' }, '★ First result for this test'),
    r.validationStatus !== 'valid' && h('span', { class: 'pill exp', style: 'margin-left:.4rem' }, r.validationStatus === 'experimental' ? 'funbox — not ranked' : r.validationStatus === 'unranked' ? 'not ranked' : 'flagged: ' + (r.flags || []).join(', ')));
  const stat = (v, l, flag) => h('div', {}, h('b', {}, v), h('span', {}, l + (flag ? ' ★' : '')));
  const gradeInfo = gradeForResult(r);
  const gradeCard = h('div', { class: 'result-grade-card grade-' + gradeInfo.key },
    h('div', { class: 'result-grade-main' },
      h('span', { class: 'result-grade-caption' }, 'YOUR GRADE'),
      h('strong', { class: 'result-grade-letter' }, gradeInfo.grade),
      h('span', { class: 'result-grade-message' }, gradeInfo.message)
    ),
    h('div', { class: 'result-grade-score' },
      h('b', {}, gradeInfo.score + '/100'),
      h('span', {}, 'Weighted average'),
      h('small', {}, 'Speed 40% · Accuracy 40% · Consistency 20%')
    )
  );
  hero.append(badges, h('div', { class: 'result-top' },
    h('div', { class: 'big-wpm' }, formatSpeed(r.wpm), h('small', {}, unitLabel())),
    h('div', { class: 'mini-stats' },
      stat(r.accuracy.toFixed(d) + '%', 'accuracy', pb.acc),
      stat(formatSpeed(r.rawWpm), 'raw ' + unitLabel()),
      stat(r.consistency.toFixed(d) + '%', 'consistency', pb.consistency))), gradeCard);
  const sub = h('p', { class: 'result-subtitle muted' }, `${fmtDate(r.createdAt)} · ${modeLabel(r)} · ${Number(r.duration).toFixed(1)}s · ${getWordset(r.wordset).lang}${r.quote ? ` · “${r.quote.author}”, ${r.quote.source}` : ''}${r.difficulty !== 'normal' ? ' · ' + r.difficulty : ''}`);
  const keyStats = keystrokeStats(r);
  const totalKeys = (Number(r.correctKeys) || 0) + (Number(r.wrongKeys) || 0);
  const wrongKeys = Number(r.wrongKeys) || 0;
  const totalKeystrokes = keyStats.total;
  const spaceKeys = keyStats.spaces;
  const slow = (r.wordStats || []).filter(w => w.wpm > 0).sort((a, b) => a.wpm - b.wpm).slice(0, 10).map(w => w.target);
  const wrong = (r.wordStats || []).filter(w => !w.ok && w.target).map(w => w.target);
  const speedGap = Math.max(0, Math.round(((Number(r.rawWpm) || 0) - (Number(r.wpm) || 0)) * 10) / 10);
  const timePerWord = r.wordsDone > 0 ? Number(r.duration) / r.wordsDone : 0;
  const bestPct = best && best.wpm > 0 ? Math.min(100, Math.max(0, (r.wpm / best.wpm) * 100)) : 0;
  const insightCard = (label, value, copy, extra = null) => h('div', { class: 'result-insight-card' },
    h('span', { class: 'result-insight-label' }, label),
    h('b', { class: 'result-insight-value' }, value),
    h('p', { class: 'result-insight-copy' }, copy),
    extra
  );

  const insights = h('section', { class: 'result-insights-block', 'aria-label': 'Session insights' });
  insights.append(
    h('div', { class: 'result-section-heading' },
      h('h3', {}, 'Session insights'),
      h('p', { class: 'muted' }, 'What these numbers say about your typing session.')
    )
  );
  const insightGrid = h('div', { class: 'result-insights-grid' });
  insightGrid.append(
    insightCard('Raw-to-net gap', formatSpeed(speedGap),
      `Raw pace: ${formatSpeed(r.rawWpm)} · net pace: ${formatSpeed(r.wpm)}. A smaller gap means more of your raw speed is becoming correct speed.`),
    insightCard('Average time per word', timePerWord > 0 ? timePerWord.toFixed(2) + 's' : '—',
      `${Number(r.wordsDone) || 0} completed words across ${Number(r.duration).toFixed(1)} seconds.`),
    insightCard('Total keystrokes', totalKeystrokes.toLocaleString(),
      `${spaceKeys == null ? 'Spacebar presses included' : spaceKeys + ' spacebar presses included'} · ${keyStats.corrections == null ? 'Corrections included when recorded' : keyStats.corrections + ' correction keys included'}.`)
  );
  if (best && best.wpm > 0) {
    const bestCopy = r.wpm >= best.wpm
      ? 'You matched or exceeded your recorded best pace for this test.'
      : `${formatSpeed(best.wpm - r.wpm)} below your best of ${formatSpeed(best.wpm)}.`;
    insightGrid.append(insightCard('Personal-best progress', Math.round(bestPct) + '%', bestCopy,
      h('div', { class: 'result-insight-meter', 'aria-label': Math.round(bestPct) + ' percent of personal best' },
        h('span', { style: `width:${bestPct}%` })
      )));
  } else {
    const keysPerSecond = r.duration > 0 ? totalKeys / r.duration : 0;
    insightGrid.append(insightCard('Keystroke pace', keysPerSecond.toFixed(1) + '/s',
      'Average keystrokes per second across the full test.'));
  }
  insights.append(insightGrid);

  const keyFocus = Object.entries(r.charStats || {})
    .map(([key, v]) => {
      const hits = Number(v.h) || 0, misses = Number(v.m) || 0, total = hits + misses;
      return { key: key === ' ' ? 'Space' : key, hits, misses, total, rate: total ? misses / total : 0 };
    })
    .filter(x => x.total >= 2 && x.misses > 0)
    .sort((a, b) => b.rate - a.rate || b.misses - a.misses)
    .slice(0, 4);
  const wordFocus = (r.wordStats || [])
    .filter(w => w.target && w.wpm > 0)
    .sort((a, b) => Number(b.ok === false) - Number(a.ok === false) || a.wpm - b.wpm)
    .slice(0, 3);
  const coachNotes = [];
  if (r.accuracy < 97 && totalKeys) coachNotes.push(`Start with accuracy: ${wrongKeys} of ${totalKeys} keystrokes were incorrect. Prioritise clean key presses before trying to type faster.`);
  if (r.consistency < 70) coachNotes.push(`Work on an even rhythm. Your consistency score was ${r.consistency.toFixed(0)}%, so try to avoid rushing one word and slowing sharply on the next.`);
  if (speedGap >= 5) coachNotes.push(`There is a ${formatSpeed(speedGap)} gap between raw and net speed. Fewer corrections can help retain more of your raw pace.`);
  if (!coachNotes.length) coachNotes.push('Keep this pace steady. Gradually build speed while protecting your accuracy.');

  const focus = h('div', { class: 'result-focus-panel' });
  focus.append(
    h('div', { class: 'result-focus-summary' },
      h('div', { class: 'result-focus-heading' }, 'Your next focus'),
      h('p', { class: 'result-focus-note' }, coachNotes.slice(0, 2).join(' '))
    )
  );
  const focusGrid = h('div', { class: 'result-focus-grid' });
  const keyPanel = h('div', { class: 'result-focus-card' });
  keyPanel.append(h('b', {}, 'Keyboard hot spots'), h('p', { class: 'muted' }, 'Characters that had repeated errors.'));
  if (keyFocus.length) {
    const chips = h('div', { class: 'result-focus-chips' });
    keyFocus.forEach(x => chips.append(h('span', { class: 'result-focus-chip' },
      h('b', {}, x.key),
      h('small', {}, `${x.misses}/${x.total} errors`)
    )));
    keyPanel.append(chips);
  } else {
    keyPanel.append(h('p', { class: 'result-focus-empty' }, 'No repeated weak-key pattern found in this test. A longer session can reveal more.'));
  }
  const wordPanel = h('div', { class: 'result-focus-card' });
  wordPanel.append(h('b', {}, 'Words to revisit'), h('p', { class: 'muted' }, 'Mistyped words first, followed by your slowest completed words.'));
  if (wordFocus.length) {
    const chips = h('div', { class: 'result-focus-chips' });
    wordFocus.forEach(w => chips.append(h('span', { class: 'result-focus-chip word' },
      h('b', {}, w.target),
      h('small', {}, formatSpeed(w.wpm))
    )));
    wordPanel.append(chips);
  } else {
    wordPanel.append(h('p', { class: 'result-focus-empty' }, 'No completed-word timing data is available for this test.'));
  }
  focusGrid.append(keyPanel, wordPanel);
  focus.append(focusGrid);
  insights.append(focus);

  // words & error history
  const ws = r.wordStats || [], panel = h('div'), tabs = h('div', { class: 'tabs' });
  const missed = {}; (r.wordStats || []).forEach(w => { for (let i = 0; i < w.target.length; i++) if (w.typed[i] !== undefined && w.typed[i] !== w.target[i]) missed[w.target[i]] = (missed[w.target[i]] || 0) + 1; else if (w.typed[i] === undefined && w.typed.length < w.target.length && i >= w.typed.length) missed[w.target[i]] = (missed[w.target[i]] || 0) + 1; });
  const views = {
    Words: () => ws.map(w => h('span', { class: 'chip' + (w.ok ? '' : ' bad'), title: w.typed !== w.target ? 'typed: ' + w.typed : '' }, w.target || w.typed)),
    Mistyped: () => (wrong.length ? ws.filter(w => !w.ok && w.target).map(w => h('span', { class: 'chip bad' }, `${w.target} → ${w.typed || '∅'}`)) : [h('p', { class: 'muted' }, 'No mistyped words.')]),
    Slowest: () => slow.length ? (r.wordStats.filter(w => w.wpm > 0).sort((a, b) => a.wpm - b.wpm).slice(0, 12).map(w => h('span', { class: 'chip' }, `${w.target} · ${Math.round(w.wpm)}`))) : [h('p', { class: 'muted' }, 'No word timing data.')],
    Characters: () => Object.keys(missed).length ? Object.entries(missed).sort((a, b) => b[1] - a[1]).map(([c, n]) => h('span', { class: 'chip bad' }, `${c} × ${n}`)) : [h('p', { class: 'muted' }, 'No missed characters.')]
  };
  const show = k => { panel.innerHTML = ''; panel.append(...views[k]()); [...tabs.children].forEach(b => b.classList.toggle('on', b.dataset.k === k)); };
  Object.keys(views).forEach(k => tabs.append(h('button', { class: 'opt', 'data-k': k, onClick: () => show(k) }, k)));
  const copyRow = h('div', { class: 'row', style: 'margin-top:.8rem' },
    h('button', { class: 'btn sm', onClick: () => copyText(ws.map(w => w.target).join(' ')) }, 'Copy all words'), h('button', { class: 'btn sm', onClick: () => copyText(wrong.join(' ')) }, 'Copy incorrect words'),
    h('button', { class: 'btn sm', onClick: () => copyText(slow.join(' ')) }, 'Copy slow words'), h('button', { class: 'btn sm', onClick: () => copyText([...new Set([...wrong, ...slow])].join(' ')) }, 'Copy practice words'));
  const wordHistoryCard = ws.length ? h('div', { class: 'card result-word-history' }, h('h3', {}, 'Words & error history'), tabs, panel, copyRow) : null;
  if (wordHistoryCard) show('Words');

  root.append(hero, sub);
  if (wordHistoryCard) root.append(wordHistoryCard);
  root.append(insights);

  // Keep the full result analysis visible; users should not need another click
  // to see the useful metrics, charts, word history, and result tools.
  const details = h('section', { class: 'result-details', id: 'result-details' });

  if (best && !S.hideAverage) details.append(h('div', { class: 'card flat result-records' }, h('b', {}, 'Your records for this test: '),
    h('span', { class: 'muted' }, `best ${formatSpeed(best.wpm)} ${unitLabel()} · best accuracy ${best.acc.toFixed(1)}% · best consistency ${best.consistency.toFixed(1)}% · best burst ${formatSpeed(best.burst)}`)));

  details.append(
    h('div', { class: 'result-section-heading' },
      h('h3', {}, 'Performance breakdown'),
      h('p', { class: 'muted' }, 'A closer look at how this typing session went.')),
    h('div', { class: 'result-detail-stats' },
      [
        ['Highest burst', formatSpeed(r.burst) + ' ' + unitLabel()],
        ['Words completed', String(r.wordsDone)],
        ['Characters typed', String(r.typedChars)],
        ['Total keystrokes (incl. spaces)', String(totalKeystrokes)],
        ['Spacebar presses', spaceKeys == null ? '—' : String(spaceKeys)],
        ['Correct / wrong / extra / missed', `${r.correctChars} / ${r.incorrectChars} / ${r.extraChars} / ${r.missedChars}`],
        ['Correct / wrong keystrokes', `${r.correctKeys} / ${r.wrongKeys}`],
        ['Language', getWordset(r.wordset).name]
      ].map(([label, value]) => h('div', { class: 'result-detail-stat' }, h('span', {}, label), h('b', {}, value)))
    )
  );

  // Primary actions
  const bar = h('div', { class: 'result-actions result-primary-actions' });
  let savedBtn;
  bar.append(
    ctx.onNext && h('button', { class: 'btn primary', onClick: ctx.onNext }, 'Next test'),
    ctx.onRepeat && h('button', { class: 'btn', onClick: ctx.onRepeat }, 'Repeat test'));
  root.append(bar, details);

  const tools = h('div', { class: 'result-actions result-tools' });
  tools.append(
    h('button', { class: 'btn', onClick: () => practiceWordsModal('Practice missed words', wrong), disabled: !wrong.length }, 'Practice missed words'),
    h('button', { class: 'btn', onClick: () => practiceWordsModal('Practice slow words', slow), disabled: !slow.length }, 'Practice slow words'),
    h('button', { class: 'btn', onClick: () => eventHistoryModal(r) }, 'Detailed history'),
    h('button', { class: 'btn', onClick: () => replayModal(r) }, 'Watch replay'),
    h('button', { class: 'btn', onClick: () => copyText(resultText(r)) }, 'Copy result'),
    h('button', { class: 'btn', onClick: async () => { const t = resultText(r); if (navigator.share) { try { await navigator.share({ title: 'Typing Panda result', text: t, url: location.origin + location.pathname }); } catch { /* cancelled */ } } else copyText(t + ' ' + location.origin + location.pathname); } }, 'Share'),
    h('button', { class: 'btn', onClick: () => resultImage(r).toBlob(b => { const a = h('a', { href: URL.createObjectURL(b), download: `typing-panda-${Math.round(r.wpm)}wpm.png` }); document.body.append(a); a.click(); a.remove(); }) }, 'Download image'),
    h('button', { class: 'btn', onClick: () => tagsModal(r, async tags => { r.tags = tags; updateLocalResult(r.id, { tags }); if (cloud.user) { try { await cloud.setTags(r.id, tags); } catch { /* may not be uploaded yet */ } } toast('Tags saved'); }) }, 'Add tags'),
    savedBtn = h('button', { class: 'btn', disabled: !!ctx.saved || r.failed, onClick: () => { addLocalResult(r); if (cloud.user) uploadResult(r); savedBtn.textContent = 'Saved ✓'; savedBtn.disabled = true; toast('Result saved'); } }, ctx.saved ? 'Saved ✓' : 'Save result'));
  details.append(tools);

  // Additional analytics are part of the visible result summary.
  const more = h('div', { class: 'result-more', id: 'result-more' });
  const hasMore = S.showCharts && r.labels && r.labels.length;
  if (hasMore) {
    const grid = h('div', { class: 'two', style: 'margin-top:1rem' });
    const c1 = h('div', { class: 'card' }, h('h3', {}, 'Speed over time'), h('p', { class: 'muted' }, 'Net speed compared with raw speed, second by second.'));
    const c2 = h('div', { class: 'card' }, h('h3', {}, 'Burst speed per word'));
    const c3 = h('div', { class: 'card' }, h('h3', {}, 'Accuracy over time'));
    const c4 = h('div', { class: 'card', style: 'grid-column:1/-1' }, h('h3', {}, 'Character performance'), h('p', { class: 'muted' }, 'Bars: accuracy per expected letter. Dots: average milliseconds between keys (right axis).'));
    grid.append(c1, c2, c3, c4);
    more.append(grid);
    details.append(more); // Attach before drawing so responsive chart canvases get a real width.
    if (Array.isArray(r.wpmHistory) && Array.isArray(r.rawHistory) && r.wpmHistory.length && r.rawHistory.length) {
      chart(c1, { labels: r.labels, xTitle: 'sec', series: [
        { name: 'Net WPM', data: r.wpmHistory, color: '--main', unit: ' WPM' },
        { name: 'Raw WPM', data: r.rawHistory, color: '#FFB35C', unit: ' WPM' }
      ] });
    } else {
      c1.append(h('p', { class: 'muted' }, 'Speed timeline is not available for this saved result.'));
    }
    const bursts = (r.burstHistory || []).map(v => v);
    chart(c2, { labels: bursts.map((_, i) => i + 1), xTitle: 'word', series: [{ name: 'Burst', data: bursts, color: '#6F8BFF', kind: 'bars' }] });
    chart(c3, { labels: r.labels, xTitle: 'sec', series: [{ name: 'Accuracy', data: r.accHistory, color: '--main', unit: '%' }] });
    const cs = Object.entries(r.charStats || {}).filter(([, v]) => v.h + v.m > 0).sort((a, b) => b[1].h + b[1].m - (a[1].h + a[1].m)).slice(0, 26);
    chart(c4, { labels: cs.map(x => x[0]), xTitle: 'letter', series: [{ name: 'Accuracy', data: cs.map(([, v]) => (v.h / (v.h + v.m)) * 100), color: '--main', kind: 'bars', unit: '%', digits: 0 }, { name: 'Avg ms', data: cs.map(([, v]) => (v.n ? v.ms / v.n : 0)), color: '#FFB35C', kind: 'dots', axis: 'r', digits: 0 }] });
  }

  if (hasMore) {
    more.prepend(h('div', { class: 'result-section-heading' },
      h('h3', {}, 'Performance trends'),
      h('p', { class: 'muted' }, 'Speed, accuracy, and key-by-key consistency across the test.')));
  }
  details.append(adSlot());
  track('result_view', { mode: r.mode, wpm_bucket: Math.floor(r.wpm / 10) * 10 });
  return { savedBtn };
}
