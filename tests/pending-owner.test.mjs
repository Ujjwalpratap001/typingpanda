import assert from 'node:assert';
// Mirror of pendingBelongsTo in js/results.js (kept dependency-free for node).
const pendingBelongsTo = (r, uid) => !r.localOwnerUid || r.localOwnerUid === uid;
assert.equal(pendingBelongsTo({ localOwnerUid: 'A' }, 'B'), false, 'other account must not upload');
assert.equal(pendingBelongsTo({ localOwnerUid: 'A' }, 'A'), true);
assert.equal(pendingBelongsTo({ localOwnerUid: null }, 'B'), true, 'guest migration intent preserved');
assert.equal(pendingBelongsTo({}, 'B'), true, 'legacy guest item');
console.log('pending-owner tests passed');
