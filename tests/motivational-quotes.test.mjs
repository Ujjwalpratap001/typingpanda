import assert from 'node:assert/strict';
import { MOTIVATIONAL_QUOTES, pickMotivationalQuote } from '../js/motivational-quotes.js';

assert.equal(MOTIVATIONAL_QUOTES.length, 100, 'all 100 requested quotes are available');
assert.equal(new Set(MOTIVATIONAL_QUOTES).size, 100, 'all quotes are unique');
assert.ok(MOTIVATIONAL_QUOTES.every(q => typeof q === 'string' && q.trim().length >= 20), 'every quote is a useful non-empty sentence');

assert.equal(pickMotivationalQuote('', () => 0), MOTIVATIONAL_QUOTES[0], 'selects the first quote at the lower bound');
assert.equal(pickMotivationalQuote(MOTIVATIONAL_QUOTES[0], () => 0), MOTIVATIONAL_QUOTES[1], 'does not repeat the previous quote');
assert.equal(pickMotivationalQuote(MOTIVATIONAL_QUOTES[0], () => 1), MOTIVATIONAL_QUOTES[MOTIVATIONAL_QUOTES.length - 1], 'handles the upper random bound safely');
assert.equal(pickMotivationalQuote('', () => Number.NaN), MOTIVATIONAL_QUOTES[0], 'handles an invalid random value safely');

console.log('All 100 motivational quote tests passed.');
