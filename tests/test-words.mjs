// Tests for game/js/words.js — word list validity + lookup + letter values + bag.
// Run: node tests/test-words.mjs  (from repo root)
import { strict as assert } from 'node:assert';
import pkg from '../game/js/words.js';
const { WORDS, ORDER_WORDS, isWord, letterValue, wordValue, drawFromBag, BAG } = pkg;

let n = 0;
function t(name, fn) { n++; try { fn(); console.log('ok ' + n + ' - ' + name); } catch (e) { console.log('FAIL ' + n + ' - ' + name + ': ' + e.message); process.exitCode = 1; } }

// --- list shape ---
t('WORDS is a large list of 3-8 letter lowercase words', () => {
  assert.ok(Array.isArray(WORDS));
  assert.ok(WORDS.length >= 1200, 'want >=1200 words, got ' + WORDS.length);
  for (const w of WORDS) {
    assert.match(w, /^[a-z]{3,8}$/, 'bad word: ' + w);
  }
});
t('WORDS has no duplicates', () => {
  assert.equal(new Set(WORDS).size, WORDS.length);
});
t('WORDS covers every length 3..8 with at least 80 words each', () => {
  for (let len = 3; len <= 8; len++) {
    const c = WORDS.filter(w => w.length === len).length;
    assert.ok(c >= 80, 'len ' + len + ' only ' + c);
  }
});
t('ORDER_WORDS exists for lengths 3..8, all common words inside WORDS', () => {
  for (let len = 3; len <= 8; len++) {
    const list = ORDER_WORDS[len];
    assert.ok(Array.isArray(list) && list.length >= 40, 'orders len ' + len + ' only ' + (list && list.length));
    for (const w of list) { assert.ok(WORDS.includes(w), 'order word not in WORDS: ' + w); assert.equal(w.length, len, 'order word wrong length: ' + w + ' in bucket ' + len); }
  }
});
t('ORDER_WORDS has no duplicates within a length', () => {
  for (let len = 3; len <= 8; len++) assert.equal(new Set(ORDER_WORDS[len]).size, ORDER_WORDS[len].length);
});

// --- lookup ---
t('isWord accepts common words, rejects nonsense and wrong case', () => {
  assert.equal(isWord('soup'), true);
  assert.equal(isWord('pizza'), true);
  assert.equal(isWord('bread'), true);
  assert.equal(isWord('zzqx'), false);
  assert.equal(isWord('SOUP'), true, 'case-insensitive');
  assert.equal(isWord('so'), false, 'too short');
  assert.equal(isWord(''), false);
  assert.equal(isWord('soup soup'), false, 'two words are not one word');
});
t('letterValue matches Scrabble values', () => {
  assert.equal(letterValue('a'), 1); assert.equal(letterValue('e'), 1);
  assert.equal(letterValue('q'), 10); assert.equal(letterValue('z'), 10);
  assert.equal(letterValue('j'), 8); assert.equal(letterValue('x'), 8);
  assert.equal(letterValue('k'), 5); assert.equal(letterValue('f'), 4);
});
t('wordValue sums letter values', () => {
  assert.equal(wordValue('soup'), 1 + 1 + 1 + 3);
  assert.equal(wordValue('quiz'), 10 + 1 + 1 + 10);
});
t('BAG has sensible letter distribution and drawFromBag draws from it', () => {
  const total = Object.values(BAG).reduce((a, b) => a + b, 0);
  assert.ok(total >= 90 && total <= 110, 'bag total ' + total);
  assert.ok(BAG.e >= 10 && BAG.q === 1 && BAG.z === 1);
  const rng = () => 0.5;
  assert.equal(typeof drawFromBag(rng), 'string');
});

// --- spot check: every order word must be spellable in principle (letters exist) ---
t('every ORDER word uses only letters present in the bag', () => {
  for (let len = 3; len <= 8; len++) {
    for (const w of ORDER_WORDS[len]) {
      for (const ch of w) assert.ok(BAG[ch] > 0, 'letter ' + ch + ' missing from bag, word ' + w);
    }
  }
});

console.log(n + ' word tests done');
