// Result building, validation, local storage, personal bests, XP, streaks and achievements.
import { store, uid, dayKey, toast } from './util.js';
import { settings } from './settings.js';
import { getWordset } from './textgen.js';
import { addNotif } from './notify.js';
import { ACHIEVEMENTS } from './data.js';
import { cloud } from './backend.js';
import { validateResult, isPermissionDenied } from './result-validation.js';
import { leaderboardPeriodKeys } from './leaderboard.js';
import { track } from './analytics.js';

const r1 = n => Math.round(n * 10) / 10;

// Client-side validation mirrors the ranked-result requirements in Firestore rules.
export const validate = validateResult;

export function buildResult(engine, test, startedAt, focusLoss) {
  const s = engine.summary(), tl = s.timeline, st = settings;
  const ws = getWordset(st.wordset);
  const createdAt = Date.now(), periods = leaderboardPeriodKeys(createdAt);
  const r = {
    id: uid(), localOwnerUid: cloud.user?.uid || null, createdAt, dayKey: periods.dayKey, weekKey: periods.weekKey, startedAt, endedAt: startedAt + Math.round(engine.endT),
    mode: st.mode, modeValue: test.modeValue, language: ws.lang === 'Code' ? ws.id : 'english', wordset: ws.id,
    difficulty: st.difficulty, punctuation: !!st.punctuation, numbers: !!st.numbers, funbox: st.funbox,
    wpm: r1(s.wpm), rawWpm: r1(s.rawWpm), accuracy: r1(s.accuracy), consistency: r1(s.consistency), burst: r1(s.burst),
    correctChars: s.correctChars, incorrectChars: s.incorrectChars, extraChars: s.extraChars, missedChars: s.missedChars,
    typedChars: s.typedChars, correctKeys: s.correctKeys, wrongKeys: s.wrongKeys, wordsDone: s.wordsDone, duration: r1(s.duration * 10) / 10,
    labels: tl.labels, wpmHistory: tl.wpm.map(r1), rawHistory: tl.raw.map(r1), errHistory: tl.err, accHistory: tl.acc.map(r1), burstHistory: s.burstHistory.map(r1),
    charStats: s.charStats,
    wordStats: s.wordStats.map(w => ({ i: w.i, target: w.target, typed: w.typed, ok: w.ok, wpm: r1(w.wpm) })),
    words: engine.words.slice(0, Math.min(engine.words.length, engine.wi + 8)), zen: !!test.zen,
    opts: { ...engine.o }, events: engine.events, endT: engine.endT,
    quote: test.quote ? { id: test.quote.id, author: test.quote.author, source: test.quote.source } : null,
    failed: engine.failed, focusLoss: focusLoss || 0, tags: [], personalBest: false
  };
  const v = validate(r);
  r.validationStatus = v.status; r.flags = v.flags;
  return r;
}

export const pbKey = r => [r.mode, r.modeValue, r.wordset, r.punctuation ? 'p' : '', r.numbers ? 'n' : ''].join('|');

// Returns which records were broken (and stores the new bests).
export function checkPB(r) {
  const out = { wpm: false, acc: false, consistency: false, burst: false, first: false };
  if (r.failed || r.funbox !== 'none' || r.duration < 5) return out;
  const all = store.get('pbs', {}), k = pbKey(r), b = all[k];
  if (!b) { all[k] = { wpm: r.wpm, acc: r.accuracy, consistency: r.consistency, burst: r.burst, at: r.createdAt }; out.first = true; out.wpm = true; }
  else {
    if (r.wpm > b.wpm) { out.wpm = true; b.wpm = r.wpm; b.at = r.createdAt; }
    if (r.accuracy > b.acc) { out.acc = true; b.acc = r.accuracy; }
    if (r.consistency > b.consistency) { out.consistency = true; b.consistency = r.consistency; }
    if (r.burst > b.burst) { out.burst = true; b.burst = r.burst; }
  }
  store.set('pbs', all);
  return out;
}
export const getPB = r => store.get('pbs', {})[pbKey(r)] || null;

export function getLocalResults() { return store.get('results', []); }
export function addLocalResult(r) {
  const list = getLocalResults();
  list.unshift(r);
  for (let i = 25; i < list.length; i++) { delete list[i].events; delete list[i].words; delete list[i].wordStats; delete list[i].charStats; }
  store.set('results', list.slice(0, 300));
}
export function updateLocalResult(id, patch) {
  const list = getLocalResults(); const x = list.find(r => r.id === id);
  if (x) { Object.assign(x, patch); store.set('results', list); }
}
export function deleteLocalResult(id) { store.set('results', getLocalResults().filter(r => r.id !== id)); }

function mergeCharStats(cs) {
  const all = store.get('charStats', {});
  for (const [c, v] of Object.entries(cs || {})) { const a = (all[c] = all[c] || { h: 0, m: 0, ms: 0, n: 0 }); a.h += v.h; a.m += v.m; a.ms += v.ms; a.n += v.n; }
  store.set('charStats', all);
}

// Full "finish a test" pipeline: validate -> records -> save locally -> save to cloud (queued if sync fails).
export async function saveFinishedResult(r) {
  track('typing_test_completed', { test_mode: String(r.mode || 'unknown'), duration_seconds: Math.round(Number(r.duration) || 0), wpm: Math.round(Number(r.wpm) || 0), accuracy: Math.round(Number(r.accuracy) || 0) });
  r.personalBest = false;
  const pb = checkPB(r);
  r.personalBest = pb.wpm && !pb.first;
  mergeCharStats(r.charStats);
  if (!settings.saveResults || r.failed) return { pb, saved: false };
  addLocalResult(r);
  if (pb.wpm && !pb.first) addNotif({ type: 'pb', title: 'New personal best!', message: `${r.wpm} WPM in ${r.mode} ${r.modeValue || ''}`.trim(), link: '/account' });
  checkNewAchievements();
  if (cloud.user) uploadResult(r);
  return { pb, saved: true };
}

export async function uploadResult(r) {
  try {
    await cloud.saveResult(r);
    removePending(r.id);
  } catch (e) {
    if (isPermissionDenied(e)) {
      removePending(r.id);
      toast('Cloud rejected this result. It remains on this device and will not be retried.', 'err');
      return;
    }

    addPending(r);
    // Do not label every Firestore failure as "offline": indexes, configuration,
    // quota and service errors can happen while the browser is connected.
    if (navigator.onLine === false) {
      toast('Offline — result saved on this device and will upload when you reconnect.', 'err');
    } else {
      const reason = cloud.errText ? cloud.errText(e) : (e?.message || 'Unknown cloud error');
      toast('Could not sync to cloud: ' + reason + '. Result saved on this device; it will retry.', 'err');
      console.warn('Typing Panda result sync failed while browser reports online:', e);
    }
  }
}
const addPending = r => { const p = store.get('pending', []); if (!p.find(x => x.id === r.id)) { p.push(r); store.set('pending', p.slice(-20)); } };
const removePending = id => store.set('pending', store.get('pending', []).filter(x => x.id !== id));
export const pendingBelongsTo = (r, uid) => !r.localOwnerUid || r.localOwnerUid === uid;
export async function flushPending() {
  if (!cloud.user) return;
  for (const r of [...store.get('pending', [])]) {
    // Never upload another account's queued result into this account.
    // Guest (null-owner) items follow the existing guest-migration intent.
    if (!pendingBelongsTo(r, cloud.user.uid)) continue;
    try {
      await cloud.saveResult(r);
      removePending(r.id);
    } catch (e) {
      if (isPermissionDenied(e)) {
        // A permanently rejected record must not block newer queued results.
        removePending(r.id);
        continue;
      }
      // Network / transient errors should preserve order and stop this pass.
      break;
    }
  }
}

export async function migrateLocalResultsToCloud() {
  if (!cloud.user || !cloud.profile) return { migrated: 0, skipped: 0 };
  const uid = cloud.user.uid;
  const candidates = getLocalResults().filter(result => !result.localOwnerUid || result.localOwnerUid === uid);
  const fingerprint = [
    candidates.length,
    candidates[0]?.id || '',
    candidates[candidates.length - 1]?.id || ''
  ].join(':');
  const key = 'localResultsMigrated:' + uid;
  if (store.get(key)?.fingerprint === fingerprint) return { migrated: 0, skipped: 0, alreadyDone: true };

  let migrated = 0, failed = 0, skipped = 0;
  for (const result of candidates) {
    if (result.localOwnerUid && result.localOwnerUid !== uid) { skipped++; continue; }
    try {
      await cloud.saveResult(result);
      migrated++;
    } catch (error) {
      failed++;
      if (!isPermissionDenied(error)) addPending(result);
      console.warn('A local typing result remains on this device until it can be synced:', result.id, error);
    }
  }
  if (failed === 0) store.set(key, { fingerprint, at: Date.now(), migrated });
  return { migrated, skipped, failed };
}

export async function loadAllResults() {
  if (cloud.user) {
    try {
      await migrateLocalResultsToCloud();
      let cloudResults;
      try { cloudResults = await cloud.getResults(); }
      catch (orderedError) {
        // Missing composite index must not hide history: retry unordered.
        console.warn('Ordered history query failed, retrying unordered:', orderedError);
        cloudResults = await cloud.getResultsUnordered();
      }
      loadAllResults.cloudError = null;
      const merged = new Map(cloudResults.map(result => [result.id, result]));
      const uid = cloud.user.uid;
      for (const local of getLocalResults()) {
        if (local.localOwnerUid && local.localOwnerUid !== uid) continue;
        const previous = merged.get(local.id);
        merged.set(local.id, previous
          ? { ...local, ...previous, events: previous.events || local.events, words: previous.words || local.words, wordStats: previous.wordStats || local.wordStats }
          : local);
      }
      return [...merged.values()].sort((a, b) => b.createdAt - a.createdAt);
    } catch (e) {
      loadAllResults.cloudError = e;
      toast('Cloud history unavailable — showing results saved on this device. Please retry.', 'err');
      return getLocalResults().filter(result => !result.localOwnerUid || result.localOwnerUid === cloud.user.uid);
    }
  }
  return getLocalResults();
}

// ---------- statistics derived from stored results ----------
export const xpFor = r => Math.round(8 + r.duration * 0.4 + r.wpm * 0.15 + (r.accuracy >= 95 ? 8 : 0));
export const levelFromXp = xp => Math.floor(Math.sqrt(xp / 40)) + 1;
export const xpForLevel = l => 40 * (l - 1) ** 2;

export function computeStats(results) {
  const ok = results.filter(r => !r.failed);
  const learn = store.get('learn', {});
  const lessonsDone = Object.values(learn).filter(x => x.done).length;
  const days = {};
  const off = (store.get('streakOffset', 0) || 0) * 3600e3;
  let xp = lessonsDone * 25;
  const s = { tests: ok.length, typingTime: 0, words: 0, chars: 0, keystrokes: 0, bestWpm: 0, bestAcc: 0, bestConsistency: 0, bestBurst: 0, sumWpm: 0, bestAcc95: false, bestAcc99: false };
  for (const r of ok) {
    s.typingTime += r.duration;
    s.words += r.wordsDone || 0;
    s.chars += r.typedChars || 0;
    // Use the same counted key inputs as the engine's accuracy calculation (characters and spaces).
    const hasKeyCounts = r.correctKeys != null || r.wrongKeys != null;
    s.keystrokes += hasKeyCounts
      ? (Number(r.correctKeys) || 0) + (Number(r.wrongKeys) || 0)
      : (Array.isArray(r.events) ? r.events.length : (Number(r.typedChars) || 0));
    s.sumWpm += r.wpm;
    s.bestWpm = Math.max(s.bestWpm, r.wpm); s.bestAcc = Math.max(s.bestAcc, r.accuracy);
    s.bestConsistency = Math.max(s.bestConsistency, r.consistency || 0); s.bestBurst = Math.max(s.bestBurst, r.burst || 0);
    if (r.duration >= 15 && r.accuracy >= 95) s.bestAcc95 = true;
    if (r.duration >= 15 && r.accuracy >= 99) s.bestAcc99 = true;
    const k = dayKey(r.createdAt - off); (days[k] = days[k] || { tests: 0, time: 0, words: 0, xp: 0 });
    days[k].tests++; days[k].time += r.duration; days[k].words += r.wordsDone || 0; days[k].xp += xpFor(r);
    xp += xpFor(r);
  }
  s.avgWpm = s.tests ? s.sumWpm / s.tests : 0;
  s.days = days; s.xp = xp; s.level = levelFromXp(xp);
  const keys = Object.keys(days).sort();
  let longest = 0, run = 0, prev = null;
  for (const k of keys) {
    const d = new Date(k + 'T00:00:00');
    run = prev && Math.round((d - prev) / 864e5) === 1 ? run + 1 : 1; longest = Math.max(longest, run); prev = d;
  }
  let cur = 0; const t = new Date(Date.now() - off); t.setHours(0, 0, 0, 0);
  const d = new Date(t); if (!days[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (days[dayKey(d)]) { cur++; d.setDate(d.getDate() - 1); }
  s.currentStreak = cur; s.longestStreak = longest;
  s.learnComplete = lessonsDone >= 1 && store.get('learnTotal', 0) > 0 && lessonsDone >= store.get('learnTotal', 0);
  s.achievements = ACHIEVEMENTS.filter(a => a.check(s)).map(a => a.id);
  return s;
}

function checkNewAchievements() {
  const s = computeStats(getLocalResults());
  const known = store.get('ach', null);
  if (known === null) { store.set('ach', s.achievements); return; }
  for (const id of s.achievements) if (!known.includes(id)) {
    const a = ACHIEVEMENTS.find(x => x.id === id);
    addNotif({ type: 'achievement', title: 'Achievement unlocked: ' + a.name, message: a.desc, link: '/account' });
    toast('🏆 Achievement: ' + a.name);
  }
  store.set('ach', s.achievements);
}
export const levelInfo = () => { const s = computeStats(getLocalResults()); const lo = xpForLevel(s.level), hi = xpForLevel(s.level + 1); return { level: s.level, xp: s.xp, pct: Math.round(((s.xp - lo) / (hi - lo)) * 100) }; };
