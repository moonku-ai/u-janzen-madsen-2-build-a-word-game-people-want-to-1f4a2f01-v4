// app.js — wires Wordkitchen together: state machine, input, loop, scenes.
// One job: glue. Rules live in logic.js, looks in render.js, sound in audio.js.
(function (root) {
  'use strict';

  var Logic = root.WKLogic, Render = root.WKRender, Audio = root.WKAudio, Words = root.WKWords;

  var screen = 'title';   // title | howto | playing | paused | shop | end
  var screenBeforeHowto = 'title';
  var g = null;
  var ui = { tray: [] };
  var muted = false;
  var best = null;
  var lastHearts = 3, lastCustomerCount = 0, lastPhase = 'playing';
  var rafId = null, lastTs = 0;
  var shotMode = null;

  try { muted = localStorage.getItem('wordkitchen-muted') === '1'; } catch (e) { muted = false; }
  try { best = JSON.parse(localStorage.getItem('wordkitchen-best') || 'null'); } catch (e) { best = null; }

  function saveBest() {
    if (!g) return;
    var run = { coins: g.coinsEarned, day: g.day, served: g.served, bestWord: g.bestWord };
    if (!best || run.coins > best.coins) {
      best = run;
      try { localStorage.setItem('wordkitchen-best', JSON.stringify(best)); } catch (e) { /* private mode */ }
    }
  }
  function bestLine() {
    return best ? 'Best run so far: ' + best.coins + ' coins, ' + best.served + ' dishes, day ' + best.day + '.' : 'No runs yet — the kitchen is waiting.';
  }

  function newGame(seed) {
    g = Logic.createGame(seed || (Math.floor(Math.random() * 1e9) + 1));
    ui.tray = [];
    lastHearts = g.hearts; lastCustomerCount = 0; lastPhase = 'playing';
    Render.clearFeed();
    Render.feed('Day 1 — the kitchen opens. First customer in a few seconds…', 'gold');
  }

  function startPlaying() {
    Audio.resume();
    Audio.startMusic();
    Render.showOverlay(null);
    screen = 'playing';
    Render.setBestLine(bestLine());
    // A focused button would eat Enter/Space as a re-click (and re-start the
    // run mid-game): keyboard input must go to the game, not the button.
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function openHowto(from) {
    screenBeforeHowto = from || screen;
    screen = 'howto';
    Render.showOverlay('screen-howto');
  }
  function closeHowto() {
    screen = screenBeforeHowto === 'howto' ? 'title' : screenBeforeHowto;
    if (screen === 'playing') Render.showOverlay(null);
    else if (screen === 'shop') Render.showOverlay('screen-shop');
    else if (screen === 'paused') Render.showOverlay('screen-pause');
    else Render.showOverlay('screen-title');
  }

  function trayWord() { return ui.tray.map(function (t) { return t.letter; }).join(''); }

  function addTile(idx) {
    if (screen !== 'playing' || !g || g.phase !== 'playing') return;
    if (ui.tray.some(function (t) { return t.idx === idx; })) return;
    if (ui.tray.length >= 8) return;
    ui.tray.push({ letter: g.pantry[idx], idx: idx });
    Audio.sfx.tile();
  }
  function addLetter(ch) {
    if (!g) return;
    for (var i = 0; i < g.pantry.length; i++) {
      if (g.pantry[i] === ch && !ui.tray.some(function (t) { return t.idx === i; })) { addTile(i); return; }
    }
  }
  function removeTrayTile(pos) {
    if (pos === undefined) pos = ui.tray.length - 1;
    if (pos < 0 || pos >= ui.tray.length) return;
    ui.tray.splice(pos, 1);
    Audio.sfx.untile();
  }

  function serve() {
    if (screen !== 'playing' || !g || g.phase !== 'playing') return;
    var word = trayWord();
    if (word.length < 3) return;
    var r = Logic.serveWord(g, word);
    var cx = window.innerWidth / 2, cy = window.innerHeight * 0.45;
    if (r.ok && r.kind === 'order') {
      ui.tray = [];
      Audio.sfx.serve(); Audio.sfx.coin();
      Render.burst(cx, cy, '#FFC53D', 22, 200);
      Render.floatText(cx, cy - 40, '+' + r.coins, '#B93E1B');
      Render.feed('Served ' + word.toUpperCase() + ' — +' + r.coins + ' coins' + (r.tipDoubled ? ' (golden stove, tip doubled!)' : '') + (g.rush > 1 ? ' · rush ×' + g.rush.toFixed(2).replace(/0$/, '') : ''), 'gold');
      if (r.coins >= 50) Render.toast('+' + r.coins + ' coins', word.toUpperCase() + ' served hot');
    } else if (r.ok && r.kind === 'special') {
      ui.tray = [];
      Audio.sfx.special();
      Render.burst(cx, cy, '#7FB069', 12, 140);
      Render.floatText(cx, cy - 40, '+' + r.coins, '#2F6B4A');
      Render.feed('Daily Special: ' + word.toUpperCase() + ' — +' + r.coins + ' coins');
    } else if (r.kind === 'burnt') {
      ui.tray = [];
      Audio.sfx.burn();
      Render.toast('Burnt!', 'The stove was over 90° — the dish is ruined');
      Render.feed('Burnt ' + word.toUpperCase() + '! The stove was too hot — let it cool.', 'bad');
    } else if (r.kind === 'invalid') {
      Audio.sfx.invalid();
      Render.toast('Not a word', word.toUpperCase() + ' is not on the menu');
      Render.feed(word.toUpperCase() + ' is not a real word — no pay, more heat.', 'bad');
    } else if (r.kind === 'no-letters') {
      Audio.sfx.invalid();
    }
  }

  function refresh() {
    if (screen !== 'playing' || !g || g.phase !== 'playing') return;
    var r = Logic.refreshPantry(g);
    if (r.ok) {
      ui.tray = [];
      Audio.sfx.refresh();
      Render.feed(r.free ? 'Fresh letters, on the house — the rack spelled nothing.' : 'Fresh letters for ' + r.cost + ' coins.', 'gold');
    } else if (r.kind === 'cooling') {
      Render.feed('The pantry is still restocking — wait a moment.', 'bad');
    } else if (r.kind === 'broke') {
      Render.feed('Not enough coins for fresh letters (5 coins).', 'bad');
      Audio.sfx.invalid();
    }
  }

  function buy(id, btn) {
    if (!g) return;
    var r = Logic.buyUpgrade(g, id);
    if (r.ok) {
      Audio.sfx.buy();
      Render.feed('Bought ' + Logic.UPGRADES[id].name + ' (Lv ' + r.level + ') for ' + r.cost + ' coins.', 'gold');
      Render.buildShop(g);
      Render.render(g, ui);
    }
  }

  function pauseGame() {
    if (screen !== 'playing') return;
    screen = 'paused';
    Render.showOverlay('screen-pause');
  }
  function resumeGame() {
    if (screen !== 'paused') return;
    screen = 'playing';
    Render.showOverlay(null);
  }

  function endRun(won) {
    saveBest();
    screen = 'end';
    Render.showEnd(g, won);
    Render.showOverlay('screen-end');
    if (won) { Audio.sfx.win(); Audio.stopMusic(); }
    else { Audio.sfx.lose(); Audio.stopMusic(); }
  }

  function watchEvents() {
    if (!g) return;
    if (g.customers.length > lastCustomerCount) {
      Audio.sfx.arrive();
      var c = g.customers[g.customers.length - 1];
      Render.feed('A customer sits down and orders ' + c.word.toUpperCase() + '.');
    }
    if (g.hearts < lastHearts) {
      Audio.sfx.angry();
      Render.feed('A customer left angry — one heart lost.', 'bad');
      Render.toast('A customer walked out', 'One heart lost');
    }
    lastHearts = g.hearts;
    lastCustomerCount = g.customers.length;
    if (g.phase !== lastPhase) {
      if (g.phase === 'shop') {
        Audio.sfx.daydone();
        Render.buildShop(g);
        Render.showOverlay('screen-shop');
        screen = 'shop';
        Render.feed('Day ' + g.day + ' done — shop time. Bonus +' + (g.dayBonus || 0) + ' coins.', 'gold');
      } else if (g.phase === 'won') {
        endRun(true);
      } else if (g.phase === 'lost') {
        endRun(false);
      }
      lastPhase = g.phase;
    }
  }

  function loop(ts) {
    rafId = requestAnimationFrame(loop);
    var dt = Math.min(0.1, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    if (screen === 'playing' && g && g.phase === 'playing') {
      Logic.tick(g, dt);
      watchEvents();
    }
    if (g && (screen === 'playing' || screen === 'paused' || screen === 'shop')) {
      Render.render(g, ui);
    }
    Render.updateFx(dt);
  }

  function onKey(e) {
    if (shotMode) return;
    var k = e.key;
    if (k === 'Escape') {
      if (screen === 'playing') pauseGame();
      else if (screen === 'paused') resumeGame();
      else if (screen === 'howto') closeHowto();
      return;
    }
    if (screen !== 'playing' || !g) return;
    if (k === 'Enter') { serve(); e.preventDefault(); }
    else if (k === 'Backspace') { removeTrayTile(); e.preventDefault(); }
    else if (k === 'r' || k === 'R') { refresh(); }
    else if (k === 'm' || k === 'M') { toggleMute(); }
    else if (/^[a-zA-Z]$/.test(k)) { addLetter(k.toLowerCase()); }
  }

  function toggleMute() {
    muted = Audio.setMuted(!muted);
    try { localStorage.setItem('wordkitchen-muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
    Render.setMuteIcon(muted);
    if (!muted) Audio.startMusic();
  }

  // ---- deterministic screenshot scenes (?shot=start|howto|play|shop|end) ----
  function applyShot(name) {
    shotMode = name;
    Audio.setMuted(true);
    if (name === 'start') {
      newGame(20261205);
      Render.showOverlay('screen-title');
      Render.setBestLine(bestLine());
      Render.showPlayButton(false, 1);
    } else if (name === 'howto') {
      newGame(20261205);
      Render.showOverlay('screen-howto');
    } else if (name === 'play') {
      newGame(20261205);
      g.day = 2; g.dayTime = 45; g.coins = 128; g.hearts = 3; g.heat = 55; g.rush = 1.5; g.streak = 3;
      g.pantry = ['s', 'o', 'u', 'p', 'b', 'r', 'e', 'a'];
      g.customers = [
        { id: 1, word: 'soup', patience: 22, patienceMax: 38, arrivedAt: 0 },
        { id: 2, word: 'bread', patience: 12, patienceMax: 38, arrivedAt: 0 },
        { id: 3, word: 'pizza', patience: 30, patienceMax: 38, arrivedAt: 0 }
      ];
      ui.tray = [{ letter: 's', idx: 0 }, { letter: 'o', idx: 1 }, { letter: 'u', idx: 2 }, { letter: 'p', idx: 3 }];
      g.served = 9; g.coinsEarned = 128; g.bestWord = 'bread'; g.bestWordValue = 24;
      Render.feed('Served BREAD — +41 coins (golden stove, tip doubled!) · rush ×1.5', 'gold');
      Render.feed('A customer sits down and orders PIZZA.');
      Render.feed('Daily Special: OVEN — +9 coins');
      Render.render(g, ui);
      Render.burst(640, 300, '#FFC53D', 10, 120);
      Render.updateFx(0.016);
      Render.showOverlay(null);
      screen = 'playing';
    } else if (name === 'shop') {
      newGame(20261205);
      g.day = 2; g.dayBonus = 20; g.coins = 150; g.coinsEarned = 210; g.served = 14;
      g.upgrades.knives = 1;
      g.phase = 'shop'; // the shop buttons only work in the shop phase
      Render.buildShop(g);
      Render.showOverlay('screen-shop');
    } else if (name === 'end') {
      newGame(20261205);
      g.phase = 'won'; g.day = 5; g.coinsEarned = 6120; g.served = 74; g.bestWord = 'chairman'; g.bestWordValue = 52;
      Render.showEnd(g, true);
      Render.showOverlay('screen-end');
    }
    window.__shotReady = true;
  }

  function boot() {
    Render.init({
      onTile: addTile,
      onTrayTile: removeTrayTile,
      onServe: serve,
      onClear: function () { ui.tray = []; Audio.sfx.untile(); },
      onRefresh: refresh,
      onPause: pauseGame,
      onMute: toggleMute,
      onPlay: function () { newGame(); startPlaying(); },
      onHowtoClose: closeHowto,
      onNextDay: function () { var r = Logic.startDay(g); if (r.ok) { ui.tray = []; lastPhase = 'playing'; startPlaying(); } },
      onShopHow: function () { openHowto('shop'); },
      onResume: resumeGame,
      onPauseHow: function () { openHowto('paused'); },
      onRestart: function () { newGame(); startPlaying(); },
      onQuit: function () { screen = 'title'; Render.showOverlay('screen-title'); Render.showPlayButton(!!g && g.phase === 'playing', g ? g.day : 1); Render.setBestLine(bestLine()); Audio.stopMusic(); },
      onAgain: function () { newGame(); startPlaying(); },
      onBuy: buy
    });
    Render.setMuteIcon(muted);
    if (muted) Audio.setMuted(true);
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && screen === 'playing') pauseGame();
    });

    var params = new URLSearchParams(window.location.search);
    var shot = params.get('shot');
    if (shot) {
      applyShot(shot);
      if (g) Render.render(g, ui);
      return; // no loop: one deterministic frame
    }
    newGame();
    Render.showOverlay('screen-title');
    Render.showPlayButton(false, 1);
    Render.setBestLine(bestLine());
    Render.render(g, ui);
    lastTs = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  var api = {
    isRushHour: function () { return !!(g && g.rushHour); },
    get game() { return g; },
    get screen() { return screen; },
    get ui() { return ui; }
  };
  root.WKApp = api;
  window.__wk = api;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
