// Balance sim: a greedy bot plays full games against logic.js.
// Bot: serve the highest-value spellable order; else the longest spellable valid
// word as a special; else refresh the pantry when affordable.
// Run: node tests/balance-sim.mjs [games] [maxSecondsPerGame]
import logicPkg from '../game/js/logic.js';
const { createGame, serveWord, refreshPantry, buyUpgrade, tick, startDay, CONFIG, pantryHasWord } = logicPkg;
import pkg from '../game/js/words.js';
const { WORDS, isWord, wordValue } = pkg;

const GAMES = Number(process.argv[2] || 30);

function spellable(pantry, word) {
  const pool = pantry.slice();
  for (const ch of word) { const at = pool.indexOf(ch); if (at < 0) return false; pool.splice(at, 1); }
  return true;
}

// Pre-index valid words by first letter for speed.
const byFirst = {};
for (const w of WORDS) { (byFirst[w[0]] = byFirst[w[0]] || []).push(w); }

function botMove(g) {
  // Human cadence: ~6s to read a ticket, find the letters and serve.
  if (g._botLastServe === undefined) g._botLastServe = -99;
  if (g.time - g._botLastServe < 6) return { ok: false, kind: 'thinking' };
  // A good cook watches the stove: never serve into the burn zone.
  if (g.heat >= 80) return { ok: false, kind: 'cooling' };
  // 1. Most urgent spellable order first (a good cook serves the impatient ticket).
  let best = null, bestUrgency = 2;
  for (const c of g.customers) {
    const urgency = c.patience / c.patienceMax;
    if (spellable(g.pantry, c.word) && urgency < bestUrgency) { best = c.word; bestUrgency = urgency; }
  }
  if (best) { const r = serveWord(g, best); if (r.ok) g._botLastServe = g.time; return r; }
  // 2. No order spellable: sell a special. Serving churns tiles, and the smart
  // refill draws letters the waiting orders need, so the rack drifts toward them.
  {
    let sp = null;
    for (const ch of new Set(g.pantry)) {
      for (const w of byFirst[ch] || []) {
        if (w.length >= 4 && (!sp || w.length > sp.length) && spellable(g.pantry, w)) sp = w;
      }
    }
    if (sp) { const r = serveWord(g, sp); if (r.ok) g._botLastServe = g.time; return r; }
  }
  // 3. Nothing to sell: refresh the rack (the game's cooldown stops spam).
  if (!pantryHasWord(g) || g.coins >= 5) return refreshPantry(g);
  return { ok: false, kind: 'stuck' };
}

function playOne(seed) {
  const g = createGame(seed);
  let guard = 0;
  while (g.phase === 'playing' && guard++ < 20000) {
    tick(g, 1);
    if (g.phase !== 'playing') break;
    // Bot acts about once a second when a move exists.
    botMove(g);
  }
  while (g.phase === 'shop') {
    // Spend coins on the cheapest useful upgrade, then start the next day.
    const ids = ['knives', 'calm', 'pantry', 'ladle', 'table'];
    let bought = false;
    for (const id of ids) { if (buyUpgrade(g, id).ok) { bought = true; break; } }
    if (!bought) break;
  }
  if (g.phase === 'shop') startDay(g);
  return g;
}

const results = [];
for (let s = 1; s <= GAMES; s++) {
  // Keep playing through shop days until won/lost.
  const g = createGame(s * 13 + 7);
  let guard = 0;
  while ((g.phase === 'playing' || g.phase === 'shop') && guard++ < 20000) {
    if (g.phase === 'playing') { tick(g, 1); if (g.phase === 'playing') botMove(g); }
    else {
      const ids = ['knives', 'calm', 'pantry', 'ladle', 'table'];
      let bought = false;
      for (const id of ids) { if (buyUpgrade(g, id).ok) { bought = true; break; } }
      if (!bought) startDay(g);
    }
  }
  results.push(g);
}

const wins = results.filter(g => g.phase === 'won').length;
const days = results.map(g => g.day);
const coins = results.map(g => g.coinsEarned);
const served = results.map(g => g.served);
const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
const dayHist = {};
for (const d of days) dayHist[d] = (dayHist[d] || 0) + 1;
console.log('games:', GAMES, 'wins:', wins, '(' + (100 * wins / GAMES).toFixed(0) + '%)');
console.log('days reached:', JSON.stringify(dayHist));
console.log('avg coins earned:', avg(coins), 'avg dishes served:', avg(served));
console.log('avg time per game (s):', avg(results.map(g => g.time)));
console.log('sample last game: day', results[results.length - 1].day, 'phase', results[results.length - 1].phase, 'coins', results[results.length - 1].coinsEarned, 'served', results[results.length - 1].served, 'best word', results[results.length - 1].bestWord);
