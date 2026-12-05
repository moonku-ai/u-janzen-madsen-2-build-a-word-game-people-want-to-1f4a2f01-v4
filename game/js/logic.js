// logic.js — the pure game state machine for Wordkitchen.
// One job: rules. No DOM, no audio, no rendering, so Node can test it and the
// browser can drive it. Every number lives in CONFIG.
(function (root) {
  'use strict';

  var WORDS = root.WKWords || (typeof require !== 'undefined' ? require('./words.js') : null);

  var CONFIG = {
    daysToWin: 5,
    dayLength: 90,          // seconds per day
    startHearts: 3,
    startPantry: 8,
    startTables: 3,
    refreshCost: 5,
    refreshCooldown: 8,     // seconds between pantry refreshes
    orderLenBand: { 1: [3, 4], 2: [3, 5], 3: [4, 6], 4: [4, 7], 5: [5, 8] },
    patienceBase: { 1: 40, 2: 38, 3: 36, 4: 34, 5: 32 },   // seconds a customer waits
    spawnInterval: { 1: 16, 2: 14, 3: 13, 4: 12, 5: 11 },   // seconds between arrivals
    firstSpawnAt: 4,
    heatPerServe: 12,
    heatDecay: 1.5,         // per second
    heatGolden: [40, 80],   // tips double inside this band
    heatOver: 90,           // serving at or above this burns the dish
    heatAfterBurn: 40,
    heatInvalid: 8,         // a burnt (invalid) word adds heat too
    rushWindow: 12,         // seconds between serves to keep the rush alive
    rushStep: 0.25,         // +rush per consecutive serve
    rushCap: 2.5,
    tipBase: 10,            // max tip, scaled by patience left
    rushHourAt: 30,         // last 30s of a day: rush hour, tips x1.5, faster arrivals
    rushHourTip: 1.5
  };

  var UPGRADES = {
    pantry: { name: 'Bigger Pantry', desc: '+2 letter slots', cost: 40, step: 15, max: 2 },
    knives: { name: 'Sharp Knives', desc: '+1 coin per letter served', cost: 25, step: 10, max: 5 },
    calm:   { name: 'Calm Service', desc: 'patience drains 15% slower', cost: 30, step: 10, max: 2 },
    table:  { name: 'Extra Table', desc: '+1 customer at a time', cost: 45, step: 0, max: 1 },
    ladle:  { name: 'Lucky Ladle', desc: 'tips +25%', cost: 35, step: 10, max: 2 }
  };

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createGame(seed) {
    var rng = mulberry32(seed || 1);
    var g = {
      seed: seed || 1,
      rng: rng,
      phase: 'playing',   // playing | shop | won | lost
      day: 1,
      dayTime: CONFIG.dayLength,
      time: 0,
      hearts: CONFIG.startHearts,
      coins: 0,
      coinsEarned: 0,
      pantrySize: CONFIG.startPantry,
      pantry: [],
      customers: [],
      maxTables: CONFIG.startTables,
      nextCustomerId: 1,
      spawnTimer: CONFIG.firstSpawnAt,
      refreshCooldown: 0,
      streak: 0,
      rush: 1,
      rushTimer: 999,
      heat: 0,
      served: 0,
      ordersServed: 0,
      specialsServed: 0,
      angryLeft: 0,
      burntCount: 0,
      invalidCount: 0,
      bestWord: '',
      bestWordValue: 0,
      upgrades: { pantry: 0, knives: 0, calm: 0, table: 0, ladle: 0 },
      rushHour: false
    };
    drawPlayablePantry(g);
    g.pickOrderWord = function () { return pickOrderWord(g); };
    return g;
  }

  function pickOrderWord(g) {
    var band = CONFIG.orderLenBand[g.day] || [3, 5];
    var taken = {};
    for (var i = 0; i < g.customers.length; i++) taken[g.customers[i].word] = true;
    // Orders are picked from words the current pantry can actually spell:
    // a cooking game hands you orders you can cook. The challenge is speed,
    // heat and choosing which order to serve first, not a letter lottery.
    var bestWord = null, bestOverlap = -1;
    for (var tries = 0; tries < 60; tries++) {
      var len = band[0] + Math.floor(g.rng() * (band[1] - band[0] + 1));
      var list = WORDS.ORDER_WORDS[len];
      var w = list[Math.floor(g.rng() * list.length)];
      if (taken[w]) continue;
      var tiles = findTiles(g.pantry, w);
      if (tiles) return w;
      // Closest match so far: most letters already in the pantry.
      var overlap = 0, pool = g.pantry.slice();
      for (var k = 0; k < w.length; k++) {
        var at = pool.indexOf(w[k]);
        if (at >= 0) { overlap++; pool.splice(at, 1); }
      }
      if (overlap > bestOverlap) { bestOverlap = overlap; bestWord = w; }
    }
    if (bestWord) return bestWord;
    var list2 = WORDS.ORDER_WORDS[band[0]];
    return list2[Math.floor(g.rng() * list2.length)];
  }

  function spawnCustomer(g) {
    var patience = CONFIG.patienceBase[g.day] || 28;
    g.customers.push({
      id: g.nextCustomerId++,
      word: pickOrderWord(g),
      patience: patience,
      patienceMax: patience,
      arrivedAt: g.time
    });
  }

  // Letters the waiting orders still need (counting multiplicity).
  function neededLetters(g) {
    var need = [];
    for (var i = 0; i < g.customers.length; i++) {
      var pool = g.pantry.slice();
      var word = g.customers[i].word;
      for (var k = 0; k < word.length; k++) {
        var at = pool.indexOf(word[k]);
        if (at >= 0) pool.splice(at, 1);
        else need.push(word[k]);
      }
    }
    return need;
  }

  function refillPantry(g) {
    while (g.pantry.length < g.pantrySize) {
      // The pantry stocks what the waiting customers want: most refills draw
      // a letter some open order still needs, so the rack drifts toward the
      // tickets instead of away from them.
      var need = neededLetters(g);
      if (need.length > 0 && g.rng() < 0.65) {
        g.pantry.push(need[Math.floor(g.rng() * need.length)]);
      } else {
        g.pantry.push(WORDS.drawFromBag(g.rng));
      }
    }
  }

  // Which pantry tiles spell this word? Returns tile indexes, or null.
  function findTiles(pantry, word) {
    var pool = pantry.slice();
    var used = [];
    for (var i = 0; i < word.length; i++) {
      var at = pool.indexOf(word[i]);
      if (at < 0) return null;
      used.push(pool[at]);
      pool.splice(at, 1);
    }
    return used;
  }

  // Does this pantry spell any valid word at all? A rack that spells nothing
  // is a dead rack: the player must never be stuck with one.
  function pantryHasWord(g) {
    var seen = {};
    for (var i = 0; i < g.pantry.length; i++) seen[g.pantry[i]] = true;
    var letters = Object.keys(seen);
    for (var w = 0; w < WORDS.WORDS.length; w++) {
      var word = WORDS.WORDS[w];
      if (word.length < 3) continue;
      var pool = g.pantry.slice(), ok = true;
      for (var c = 0; c < word.length; c++) {
        var at = pool.indexOf(word[c]);
        if (at < 0) { ok = false; break; }
        pool.splice(at, 1);
      }
      if (ok) return true;
    }
    return false;
  }

  function drawPlayablePantry(g) {
    for (var tries = 0; tries < 50; tries++) {
      g.pantry = [];
      for (var i = 0; i < g.pantrySize; i++) g.pantry.push(WORDS.drawFromBag(g.rng));
      if (pantryHasWord(g)) return;
    }
  }

  function takeTiles(g, word) {
    for (var i = 0; i < word.length; i++) {
      var at = g.pantry.indexOf(word[i]);
      if (at >= 0) g.pantry.splice(at, 1);
    }
    refillPantry(g);
  }

  function serveWord(g, raw) {
    if (g.phase !== 'playing') return { ok: false, kind: 'not-playing' };
    var word = WORDS.norm(raw);
    if (word.length < 3) return { ok: false, kind: 'too-short' };
    if (!findTiles(g.pantry, word)) return { ok: false, kind: 'no-letters' };

    // A stove at/over the burn line ruins the dish: letters lost, order unfilled.
    if (g.heat >= CONFIG.heatOver) {
      takeTiles(g, word);
      g.heat = CONFIG.heatAfterBurn;
      g.streak = 0; g.rush = 1; g.rushTimer = 0;
      g.burntCount++;
      return { ok: false, kind: 'burnt', word: word };
    }

    if (!WORDS.isWord(word)) {
      g.streak = 0; g.rush = 1; g.rushTimer = 0;
      g.heat = Math.min(100, g.heat + CONFIG.heatInvalid);
      g.invalidCount++;
      return { ok: false, kind: 'invalid', word: word };
    }

    var matchAt = -1;
    for (var i = 0; i < g.customers.length; i++) {
      if (g.customers[i].word === word) { matchAt = i; break; }
    }
    var base = WORDS.wordValue(word) + 2 * word.length + g.upgrades.knives * word.length;
    var golden = g.heat >= CONFIG.heatGolden[0] && g.heat <= CONFIG.heatGolden[1];
    var rushHour = g.rushHour;
    var result;

    if (matchAt >= 0) {
      var c = g.customers[matchAt];
      var frac = c.patience / c.patienceMax;
      var tip = Math.round(CONFIG.tipBase * frac);
      if (golden) tip *= 2;
      tip = Math.round(tip * (1 + 0.25 * g.upgrades.ladle));
      if (rushHour) tip = Math.round(tip * CONFIG.rushHourTip);
      var payout = Math.round((base + tip) * g.rush);
      g.customers.splice(matchAt, 1);
      g.ordersServed++;
      result = { ok: true, kind: 'order', word: word, coins: payout, tip: tip, tipDoubled: golden, customer: c.id };
    } else {
      var payout2 = Math.round(base * 0.5 * g.rush);
      g.specialsServed++;
      result = { ok: true, kind: 'special', word: word, coins: payout2, tip: 0, tipDoubled: false };
    }

    takeTiles(g, word);
    g.coins += result.coins;
    g.coinsEarned += result.coins;
    g.served++;
    g.streak++;
    g.rush = Math.min(CONFIG.rushCap, 1 + CONFIG.rushStep * g.streak);
    g.rushTimer = 0;
    g.heat = Math.min(100, g.heat + CONFIG.heatPerServe);
    if (base > g.bestWordValue) { g.bestWordValue = base; g.bestWord = word; }
    return result;
  }

  function refreshPantry(g) {
    if (g.phase !== 'playing') return { ok: false, kind: 'not-playing' };
    if (g.refreshCooldown > 0) return { ok: false, kind: 'cooling' };
    // A dead rack refreshes free: nobody pays for letters that spell nothing.
    var free = !pantryHasWord(g);
    if (!free && g.coins < CONFIG.refreshCost) return { ok: false, kind: 'broke' };
    if (!free) g.coins -= CONFIG.refreshCost;
    g.refreshCooldown = CONFIG.refreshCooldown;
    drawPlayablePantry(g);
    return { ok: true, cost: free ? 0 : CONFIG.refreshCost, free: free };
  }

  function buyUpgrade(g, id) {
    var u = UPGRADES[id];
    if (!u) return { ok: false, kind: 'unknown' };
    if (g.phase !== 'shop') return { ok: false, kind: 'not-shop' };
    var level = g.upgrades[id];
    if (level >= u.max) return { ok: false, kind: 'maxed' };
    var cost = u.cost + u.step * level;
    if (g.coins < cost) return { ok: false, kind: 'broke' };
    g.coins -= cost;
    g.upgrades[id]++;
    if (id === 'pantry') { g.pantrySize += 2; refillPantry(g); }
    if (id === 'table') g.maxTables += 1;
    return { ok: true, id: id, level: g.upgrades[id], cost: cost };
  }

  function endDay(g) {
    g.customers = [];
    if (g.day >= CONFIG.daysToWin) {
      g.phase = 'won';
      return;
    }
    var bonus = 10 + 5 * g.day;
    g.coins += bonus;
    g.coinsEarned += bonus;
    g.phase = 'shop';
    g.dayBonus = bonus;
  }

  function startDay(g) {
    if (g.phase !== 'shop') return { ok: false, kind: 'not-shop' };
    g.day++;
    g.phase = 'playing';
    g.dayTime = CONFIG.dayLength;
    g.spawnTimer = CONFIG.firstSpawnAt;
    g.heat = 0;
    g.rushHour = false;
    g.customers = [];
    return { ok: true, day: g.day };
  }

  // Advance the simulation by dt seconds (stepped so events land in order).
  function tick(g, dt) {
    if (g.phase !== 'playing') return;
    var step = 0.25, left = dt;
    while (left > 0 && g.phase === 'playing') {
      var s = Math.min(step, left);
      left -= s;
      g.time += s;
      g.dayTime -= s;
      g.heat = Math.max(0, g.heat - CONFIG.heatDecay * s);
      if (g.refreshCooldown > 0) g.refreshCooldown = Math.max(0, g.refreshCooldown - s);
      g.rushTimer += s;
      if (g.rushTimer > CONFIG.rushWindow && g.rush !== 1) { g.rush = 1; g.streak = 0; }
      g.rushHour = g.dayTime <= CONFIG.rushHourAt;
      var drain = 1 - 0.15 * g.upgrades.calm;
      for (var i = g.customers.length - 1; i >= 0; i--) {
        g.customers[i].patience -= s * drain;
        if (g.customers[i].patience <= 0) {
          g.customers.splice(i, 1);
          g.hearts--;
          g.angryLeft++;
          g.streak = 0; g.rush = 1;
          if (g.hearts <= 0) { g.phase = 'lost'; return; }
        }
      }
      var interval = CONFIG.spawnInterval[g.day] || 10;
      if (g.rushHour) interval *= 0.6;
      g.spawnTimer -= s;
      if (g.spawnTimer <= 0) {
        if (g.customers.length < g.maxTables) spawnCustomer(g);
        g.spawnTimer = interval;
      }
      if (g.dayTime <= 0) { endDay(g); return; }
    }
  }

  var api = { CONFIG: CONFIG, UPGRADES: UPGRADES, createGame: createGame, serveWord: serveWord,
    refreshPantry: refreshPantry, buyUpgrade: buyUpgrade, tick: tick, startDay: startDay,
    pickOrderWord: pickOrderWord, pantryHasWord: pantryHasWord, mulberry32: mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WKLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
