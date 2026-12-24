import assert from 'node:assert/strict';
import { leaderboardPeriodKeys, leaderboardScope, leaderboardEntryId, isBetterLeaderboardResult } from '../js/leaderboard.js';

const monday = new Date(2026, 11, 14, 12, 30);
assert.deepEqual(leaderboardPeriodKeys(monday), { dayKey: '2026-12-14', weekKey: '2026-12-14' });
assert.deepEqual(leaderboardScope('daily', monday), { period: 'daily', periodKey: '2026-12-14' });
assert.deepEqual(leaderboardScope('weekly', new Date(2026, 11, 19)), { period: 'weekly', periodKey: '2026-12-14' });
assert.deepEqual(leaderboardScope('alltime', monday), { period: 'alltime', periodKey: 'all' });
const id = leaderboardEntryId({ period: 'daily', periodKey: '2026-12-14', mode: 'time', modeValue: 60, language: 'english', difficulty: 'expert', userId: 'uid:1' });
assert.equal(id.includes('/'), false, 'Firestore document IDs must not contain slashes');
assert.equal(id, 'daily~2026-12-14~time~60~english~expert~uid:1');
assert.equal(isBetterLeaderboardResult({ wpm: 90, accuracy: 98 }, { wpm: 89, accuracy: 99 }), true);
assert.equal(isBetterLeaderboardResult({ wpm: 89, accuracy: 98 }, { wpm: 90, accuracy: 99 }), false);
assert.equal(isBetterLeaderboardResult({ wpm: 90, accuracy: 99 }, { wpm: 90, accuracy: 98 }), true);
assert.equal(isBetterLeaderboardResult({ wpm: 90, accuracy: 99, createdAt: 2 }, { wpm: 90, accuracy: 99, createdAt: 1 }), true);
assert.equal(isBetterLeaderboardResult({ wpm: 90, accuracy: 99, createdAt: 1 }, { wpm: 90, accuracy: 99, createdAt: 2 }), false);
console.log('Leaderboard helper tests passed.');
