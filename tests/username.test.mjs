import assert from 'node:assert/strict';
import { cleanUsername, normalizeUsername, validUsername } from '../js/username.js';

assert.equal(validUsername('Ujju'), true);
assert.equal(validUsername('ujju'), true);
assert.equal(validUsername('user_123'), true);
assert.equal(validUsername('ab'), false);
assert.equal(validUsername('a'.repeat(21)), false);
assert.equal(validUsername('ab-c'), false);
assert.equal(validUsername('a b c'), false);
assert.equal(cleanUsername('  Ujju  '), 'Ujju');
assert.equal(normalizeUsername('  Ujju  '), 'ujju');
console.log('Username helper tests passed.');
