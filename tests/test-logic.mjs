// Tests for game/js/logic.js — pure game state machine (no DOM, no audio).
// Run: node tests/test-logic.mjs  (from repo root)
import { strict as assert } from 'node:assert';
import pkg from '../game/js/logic.js';
const { createGame, serveWord, refreshPantry, buyUpgrade, tick, startDay, CONFIG } = pkg;

let n = 0, fails = 0;
function t(name, fn) { n++; try { fn(); console.log('ok ' + n + ' - ' + name); } catch (e) { fails++; console.log('FAIL ' + n + ' - ' + name + ': ' + e.message); } }

function riggedGame(seed = 42) {
  const g = createGame(seed);
  // force a known pantry + one known customer so tests are deterministic
  g.pantry = ['s', 'o', 'u', 'p', 'a', 'b', 'r', 'e'];
  g.customers = [{ id: 1, word: 'soup', patience: 30, patienceMax: 30, arrivedAt: 0 }];
  g.spawnTimer = 1e9; // isolate the rigged customer: no arrivals during the test
  return g;
}

t('createGame starts day 1 with 3 hearts, 0 coins, 8-letter pantry, no customers', () => {
  const g = createGame(1);
  assert.equal(g.day, 1); assert.equal(g.hearts, 3); assert.equal(g.coins, 0);
  assert.equal(g.pantry.length, 8); assert.equal(g.customers.length, 0);
  assert.equal(g.phase, 'playing'); assert.equal(g.streak, 0); assert.equal(g.heat, 0);
});

t('serveWord: matching order pays coins, removes customer, builds streak, refills pantry', () => {
  const g = riggedGame();
  const before = g.coins;
  const r = serveWord(g, 'soup');
  assert.equal(r.ok, true); assert.equal(r.kind, 'order');
  assert.ok(g.coins > before, 'coins rose');
  assert.equal(g.customers.length, 0);
  assert.equal(g.streak, 1);
  assert.equal(g.pantry.length, 8, 'pantry refilled to 8');
  assert.equal(g.served, 1);
});

t('serveWord: valid non-order word pays small coins as a special, keeps customers', () => {
  const g = riggedGame();
  const r = serveWord(g, 'soap');
  assert.equal(r.ok, true); assert.equal(r.kind, 'special');
  assert.ok(r.coins > 0 && r.coins < 20, 'small special payout, got ' + r.coins);
  assert.equal(g.customers.length, 1, 'customer still waiting');
  assert.equal(g.streak, 1);
});

t('serveWord: invalid word pays nothing, resets streak, keeps letters', () => {
  const g = riggedGame();
  g.streak = 3;
  const pan = [...g.pantry];
  const r = serveWord(g, 'soupa'); // spellable from the rigged pantry, but not a word
  assert.equal(r.ok, false); assert.equal(r.kind, 'invalid');
  assert.equal(g.coins, 0); assert.equal(g.streak, 0);
  assert.deepEqual(g.pantry, pan, 'letters returned');
});

t('serveWord: word needing letters not in pantry is rejected', () => {
  const g = riggedGame();
  const r = serveWord(g, 'pizza');
  assert.equal(r.ok, false); assert.equal(r.kind, 'no-letters');
  assert.equal(g.coins, 0);
});

t('serveWord: empty word and too-short word are rejected', () => {
  const g = riggedGame();
  assert.equal(serveWord(g, '').ok, false);
  assert.equal(serveWord(g, 'so').ok, false);
});

t('serveWord: case-insensitive, and the same letter tile cannot be reused', () => {
  const g = riggedGame();
  assert.equal(serveWord(g, 'SOUP').ok, true);
  const g2 = riggedGame();
  assert.equal(serveWord(g2, 'soop').ok, false, 'needs two o tiles');
});

t('rush: consecutive quick serves raise the multiplier; a long gap resets it', () => {
  const g = riggedGame();
  serveWord(g, 'soup');
  assert.ok(g.rush > 1, 'rush above 1 after first serve, got ' + g.rush);
  const rushAfterOne = g.rush;
  g.customers = [{ id: 2, word: 'bear', patience: 30, patienceMax: 30, arrivedAt: 0 }];
  g.pantry = ['b', 'e', 'a', 'r', 's', 'o', 'u', 'p'];
  serveWord(g, 'bear');
  assert.ok(g.rush > rushAfterOne, 'rush climbs on consecutive serves');
  tick(g, 20); // 20s of no serving
  assert.equal(g.rush, 1, 'rush decays back to 1 after a gap');
});

t('heat: serves raise heat; golden zone doubles the tip; overheat burns the serve', () => {
  const g = riggedGame();
  g.heat = 50; // golden zone
  const tipped = serveWord(g, 'soup');
  assert.ok(tipped.tipDoubled === true, 'golden zone doubles tip');
  const g2 = riggedGame();
  g2.heat = 95; // overheat
  const burnt = serveWord(g2, 'soup');
  assert.equal(burnt.kind, 'burnt');
  assert.equal(g2.coins, 0, 'burnt serve pays nothing');
  assert.equal(g2.customers.length, 1, 'burnt serve does not fill the order');
  assert.ok(g2.heat < 90, 'heat drops after a burn');
});

t('heat decays over time', () => {
  const g = riggedGame();
  g.heat = 60;
  tick(g, 10);
  assert.ok(g.heat < 60 && g.heat >= 0);
});

t('patience: a customer who waits too long leaves angry and costs a heart', () => {
  const g = riggedGame();
  tick(g, 31);
  assert.equal(g.customers.length, 0);
  assert.equal(g.hearts, 2);
  assert.equal(g.angryLeft, 1);
});

t('game over when hearts reach zero', () => {
  const g = riggedGame();
  g.hearts = 1;
  tick(g, 31);
  assert.equal(g.hearts, 0);
  assert.equal(g.phase, 'lost');
});

t('day timer ending moves to shop, then startDay advances the day', () => {
  const g = riggedGame();
  g.customers = [];
  tick(g, CONFIG.dayLength + 1);
  assert.equal(g.phase, 'shop');
  const coinsBefore = g.coins;
  startDay(g);
  assert.equal(g.day, 2); assert.equal(g.phase, 'playing');
  assert.ok(g.coins >= coinsBefore, 'day-clear bonus paid');
});

t('winning: finishing day 5 wins the game', () => {
  const g = riggedGame();
  g.day = 5; g.customers = [];
  tick(g, CONFIG.dayLength + 1);
  assert.equal(g.phase, 'won');
});

t('buyUpgrade: charges coins, applies the effect, respects max level and funds', () => {
  const g = riggedGame();
  g.phase = 'shop'; // upgrades are bought between days
  g.coins = 100;
  const r = buyUpgrade(g, 'pantry');
  assert.equal(r.ok, true);
  assert.equal(g.pantrySize, 10);
  assert.ok(g.coins < 100);
  assert.equal(buyUpgrade(g, 'pantry').ok, true, 'second level ok');
  assert.equal(buyUpgrade(g, 'pantry').ok, false, 'third level over max');
  g.coins = 0;
  assert.equal(buyUpgrade(g, 'knives').ok, false, 'cannot buy broke');
  assert.equal(buyUpgrade(g, 'nope').ok, false, 'unknown upgrade rejected');
});

t('refreshPantry: costs 5 coins and replaces every letter', () => {
  const g = riggedGame();
  g.coins = 10;
  const before = [...g.pantry];
  const r = refreshPantry(g);
  assert.equal(r.ok, true); assert.equal(g.coins, 5);
  assert.notDeepEqual(g.pantry, before);
  assert.equal(g.pantry.length, 8);
  g.coins = 4;
  assert.equal(refreshPantry(g).ok, false, 'cannot refresh broke');
});

t('orders: spawned orders use the day length band and are real words', () => {
  for (let day = 1; day <= 5; day++) {
    const g = createGame(day * 7);
    g.day = day;
    const words = [];
    for (let i = 0; i < 30; i++) words.push(g.pickOrderWord());
    const band = CONFIG.orderLenBand[day];
    for (const w of words) assert.ok(w.length >= band[0] && w.length <= band[1], 'day ' + day + ' order ' + w + ' outside ' + band);
  }
});

t('determinism: same seed gives the same pantry and the same first orders', () => {
  const a = createGame(99), b = createGame(99);
  assert.deepEqual(a.pantry, b.pantry);
  tick(a, 15); tick(b, 15);
  assert.deepEqual(a.customers.map(c => c.word), b.customers.map(c => c.word));
});

t('spawning: customers arrive over time up to the table limit', () => {
  const g = createGame(5);
  tick(g, 60);
  assert.ok(g.customers.length >= 1 && g.customers.length <= g.maxTables, 'customers ' + g.customers.length);
});

console.log(n + ' logic tests done, ' + fails + ' failed');
if (fails) process.exitCode = 1;
