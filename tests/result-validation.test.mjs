import assert from 'node:assert/strict';
import { validateResult, isPermissionDenied } from '../js/result-validation.js';

const result = { duration: 4.9, wpm: 100, rawWpm: 100, accuracy: 99, typedChars: 10, focusLoss: 0, events: [], correctKeys: 0, funbox: 'none', mode: 'time' };
assert.equal(validateResult(result).status, 'unranked', 'sub-five-second result is unranked');
assert.equal(validateResult({ ...result, duration: 5 }).status, 'valid', 'five-second result can be ranked');
assert.equal(validateResult({ ...result, duration: 5, focusLoss: 1 }).status, 'flagged');
assert.equal(isPermissionDenied({ code: 'permission-denied' }), true);
assert.equal(isPermissionDenied({ code: 'firestore/permission-denied' }), true);
assert.equal(isPermissionDenied({ code: 'unavailable' }), false);
console.log('Result validation tests passed.');
