import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  isRankableResult,
  calculateActiveSeconds,
  calculateSessionMetrics,
  normalizeDayKey
} = require('../functions/metrics.js');

const base = {
  validationStatus: 'valid',
  duration: 20,
  failed: null,
  funbox: 'none',
  mode: 'time',
  flags: [],
  wordsDone: 18,
  typedChars: 96,
  correctKeys: 100,
  wrongKeys: 4
};

assert.equal(isRankableResult(base), true);
assert.equal(isRankableResult({ ...base, validationStatus: 'flagged' }), false);
assert.equal(isRankableResult({ ...base, duration: 4 }), false);
assert.equal(isRankableResult({ ...base, flags: ['focus-loss'] }), false);
assert.equal(isRankableResult({ ...base, funbox: 'sprint' }), false);

const events = JSON.stringify({
  events: [[0, 'c', 'a'], [500, 'c', 'b'], [1200, 's', ' '], [7000, 'c', 'c'], [7600, 'c', 'd']]
});
assert.equal(calculateActiveSeconds(events, 20), 1.8);
assert.deepEqual(calculateSessionMetrics(base, events), {
  activeSeconds: 1.8,
  wordsTyped: 18,
  charactersTyped: 96,
  keystrokes: 104
});
assert.equal(calculateSessionMetrics({ ...base, validationStatus: 'unranked' }, events), null);
assert.equal(calculateActiveSeconds(null, 10), 0);
assert.equal(normalizeDayKey('2026-02-30', Date.UTC(2026, 0, 3)), '2026-01-03');
assert.equal(normalizeDayKey('2026-12-22', 0), '2026-12-22');

console.log('Activity leaderboard metric tests passed.');
