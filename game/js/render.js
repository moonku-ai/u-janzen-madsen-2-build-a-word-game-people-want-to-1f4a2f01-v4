// render.js — everything the player sees: DOM, gauges, particles, screens.
// One job: presentation. It never changes game rules; it only shows them.
(function (root) {
  'use strict';

  var NAMES = ['Mira', 'Budi', 'Sari', 'Andi', 'Lina', 'Rudi', 'Dewi', 'Agus', 'Rina', 'Joko', 'Putri', 'Eko', 'Nina', 'Dedi', 'Ayu', 'Tono', 'Sinta', 'Rian', 'Wulan', 'Fajar'];
  var AVATAR_COLORS = ['#E4572E', '#4C956C', '#D9A400', '#6C5CE7', '#2F6B4A', '#C0392B', '#2E86AB', '#E07A5F', '#81B29A', '#B5838D'];
  var RARE = { j: 1, q: 1, x: 1, z: 1, k: 1 };

  var el = {};
  var last = {};
  var cbs = {};
  var fx = null, fctx = null, particles = [], floats = [];
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }

  function init(callbacks) {
    cbs = callbacks || {};
    ['dayNum', 'dayFill', 'dayBar', 'coinNum', 'heartNum', 'rushNum', 'rushPill', 'heatVal', 'heatNum', 'heatArc', 'heatZone',
     'tray', 'trayVal', 'trayHint', 'serveBtn', 'clearBtn', 'refreshBtn', 'feed', 'customers', 'pantry',
     'muteBtn', 'pauseBtn', 'playBtn', 'continueBtn', 'continueDay', 'bestLine', 'howtoCloseBtn',
     'shopDay', 'shopSub', 'shopList', 'nextDayBtn', 'nextDayNum', 'shopHowBtn',
     'resumeBtn', 'pauseHowBtn', 'restartBtn', 'quitBtn', 'endTitle', 'endSub', 'endCoins', 'endServed',
     'endBest', 'endDays', 'againBtn', 'endBestLine', 'toast', 'fx'].forEach(function (id) { el[id] = $(id); });
    fx = el.fx; fctx = fx.getContext('2d');
    resizeFx();
    window.addEventListener('resize', resizeFx);

    el.serveBtn.addEventListener('click', function () { if (cbs.onServe) cbs.onServe(); });
    el.clearBtn.addEventListener('click', function () { if (cbs.onClear) cbs.onClear(); });
    el.refreshBtn.addEventListener('click', function () { if (cbs.onRefresh) cbs.onRefresh(); });
    el.pauseBtn.addEventListener('click', function () { if (cbs.onPause) cbs.onPause(); });
    el.muteBtn.addEventListener('click', function () { if (cbs.onMute) cbs.onMute(); });
    el.playBtn.addEventListener('click', function () { if (cbs.onPlay) cbs.onPlay(); });
    el.continueBtn.addEventListener('click', function () { if (cbs.onPlay) cbs.onPlay(); });
    el.howtoCloseBtn.addEventListener('click', function () { if (cbs.onHowtoClose) cbs.onHowtoClose(); });
    el.nextDayBtn.addEventListener('click', function () { if (cbs.onNextDay) cbs.onNextDay(); });
    el.shopHowBtn.addEventListener('click', function () { if (cbs.onShopHow) cbs.onShopHow(); });
    el.resumeBtn.addEventListener('click', function () { if (cbs.onResume) cbs.onResume(); });
    el.pauseHowBtn.addEventListener('click', function () { if (cbs.onPauseHow) cbs.onPauseHow(); });
    el.restartBtn.addEventListener('click', function () { if (cbs.onRestart) cbs.onRestart(); });
    el.quitBtn.addEventListener('click', function () { if (cbs.onQuit) cbs.onQuit(); });
    el.againBtn.addEventListener('click', function () { if (cbs.onAgain) cbs.onAgain(); });
    buildSeats();
  }

  function resizeFx() {
    if (!fx) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    fx.width = Math.floor(window.innerWidth * dpr);
    fx.height = Math.floor(window.innerHeight * dpr);
    fx.style.width = window.innerWidth + 'px';
    fx.style.height = window.innerHeight + 'px';
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setText(node, key, value) {
    if (last[key] !== value) { last[key] = value; node.textContent = value; }
  }

  function buildSeats() {
    el.customers.innerHTML = '';
    for (var i = 0; i < 4; i++) {
      var seat = document.createElement('div');
      seat.className = 'seat empty';
      seat.id = 'seat' + i;
      seat.textContent = 'Empty table';
      el.customers.appendChild(seat);
    }
  }

  function customerName(id) { return NAMES[(id - 1) % NAMES.length]; }
  function avatarColor(id) { return AVATAR_COLORS[(id - 1) % AVATAR_COLORS.length]; }

  function renderCustomers(g) {
    var max = g.maxTables;
    for (var i = 0; i < 4; i++) {
      var seat = $('seat' + i);
      var c = i < max ? g.customers[i] : null;
      if (!c) {
        if (i >= max) { seat.className = 'seat empty'; seat.textContent = i === 3 ? 'Locked — buy an Extra Table' : 'Empty table'; }
        else { seat.className = 'seat empty'; seat.textContent = 'Empty table'; }
        continue;
      }
      var frac = Math.max(0, c.patience / c.patienceMax);
      var key = 'seat' + i + c.id + c.word + Math.round(frac * 20);
      if (last['seatkey' + i] !== key) {
        last['seatkey' + i] = key;
        seat.className = 'seat occupied' + (frac < 0.3 ? ' low' : '');
        seat.innerHTML = '';
        var who = document.createElement('div'); who.className = 'who';
        var av = document.createElement('div'); av.className = 'avatar';
        av.style.background = avatarColor(c.id);
        av.textContent = customerName(c.id).charAt(0);
        var nm = document.createElement('div');
        var n1 = document.createElement('div'); n1.className = 'nm'; n1.textContent = customerName(c.id);
        var n2 = document.createElement('div'); n2.className = 'mood';
        n2.textContent = frac < 0.3 ? 'Getting impatient…' : frac < 0.6 ? 'Waiting for their dish' : 'Just sat down';
        nm.appendChild(n1); nm.appendChild(n2);
        who.appendChild(av); who.appendChild(nm);
        var ticket = document.createElement('div'); ticket.className = 'ticket';
        var tl = document.createElement('div'); tl.className = 'tl'; tl.textContent = 'wants';
        var tw = document.createElement('div'); tw.className = 'tw'; tw.textContent = c.word;
        ticket.appendChild(tl); ticket.appendChild(tw);
        var pat = document.createElement('div'); pat.className = 'patience' + (frac < 0.3 ? ' low' : '');
        var bar = document.createElement('i'); bar.style.width = Math.round(frac * 100) + '%';
        pat.appendChild(bar);
        seat.appendChild(who); seat.appendChild(ticket); seat.appendChild(pat);
      } else {
        var barEl = seat.querySelector('.patience i');
        if (barEl) barEl.style.width = Math.round(frac * 100) + '%';
        seat.querySelector('.patience').className = 'patience' + (frac < 0.3 ? ' low' : '');
      }
    }
  }

  function tileEl(letter, value, cls, onClick) {
    var t = document.createElement('div');
    t.className = 'tile' + (cls ? ' ' + cls : '') + (RARE[letter] ? ' rare' : '');
    t.textContent = letter;
    var s = document.createElement('small'); s.textContent = value;
    t.appendChild(s);
    if (onClick) t.addEventListener('click', onClick);
    return t;
  }

  function renderPantry(g, ui) {
    var key = g.pantry.join('') + '|' + ui.tray.map(function (t) { return t.idx; }).join(',');
    if (last.pantryKey === key) return;
    last.pantryKey = key;
    el.pantry.innerHTML = '';
    var used = {};
    ui.tray.forEach(function (t) { used[t.idx] = true; });
    for (var i = 0; i < g.pantry.length; i++) {
      (function (idx) {
        var letter = g.pantry[idx];
        var t = tileEl(letter, root.WKWords.letterValue(letter), used[idx] ? 'used' : '', function () {
          if (cbs.onTile) cbs.onTile(idx);
        });
        el.pantry.appendChild(t);
      })(i);
    }
  }

  function renderTray(g, ui) {
    var word = ui.tray.map(function (t) { return t.letter; }).join('');
    var key = word + '|' + ui.tray.length;
    if (last.trayKey !== key) {
      last.trayKey = key;
      el.tray.innerHTML = '';
      if (!word) {
        var hint = document.createElement('span');
        hint.className = 'empty-hint';
        hint.textContent = 'Click pantry letters or type to spell a word';
        el.tray.appendChild(hint);
      } else {
        ui.tray.forEach(function (t, pos) {
          el.tray.appendChild(tileEl(t.letter, root.WKWords.letterValue(t.letter), 'intray', function () {
            if (cbs.onTrayTile) cbs.onTrayTile(pos);
          }));
        });
      }
    }
    var val = word ? root.WKWords.wordValue(word) + 2 * word.length : 0;
    setText(el.trayVal, 'trayVal', word ? 'worth ' + val + ' + tip' : '0 letters');
    var canServe = word.length >= 3;
    if (last.serveDisabled !== !canServe) { last.serveDisabled = !canServe; el.serveBtn.disabled = !canServe; }
    if (word.length > 0 && word.length < 3) {
      setText(el.trayHint, 'trayHint', 'Words need at least 3 letters — keep spelling.');
    } else if (word.length >= 3) {
      var match = g.customers.some(function (c) { return c.word === word; });
      var valid = root.WKWords.isWord(word);
      setText(el.trayHint, 'trayHint', match ? 'That is a ticket word — serve it for full pay + tip.'
        : valid ? 'Nobody ordered this — it sells as the Daily Special for less.'
        : 'Not a real word — serving it burns the dish and adds heat.');
    } else {
      setText(el.trayHint, 'trayHint', 'Match a ticket word for full pay + tip. Any other real word sells as the Daily Special.');
    }
  }

  function renderHud(g) {
    setText(el.dayNum, 'dayNum', g.day + ' / ' + root.WKLogic.CONFIG.daysToWin);
    var frac = Math.max(0, g.dayTime / root.WKLogic.CONFIG.dayLength);
    if (Math.abs((last.dayFrac || 0) - frac) > 0.01) {
      last.dayFrac = frac;
      el.dayFill.style.width = Math.round(frac * 100) + '%';
      el.dayBar.className = 'daybar' + (g.rushHour ? ' rushhour' : '');
      el.dayBar.title = g.rushHour ? 'Rush hour — faster customers, bigger tips' : '';
    }
    setText(el.coinNum, 'coinNum', String(g.coins));
    var hearts = '';
    for (var i = 0; i < 3; i++) hearts += i < g.hearts ? '♥' : '♡';
    setText(el.heartNum, 'heartNum', hearts);
    var rushTxt = '×' + g.rush.toFixed(2).replace(/0$/, '');
    setText(el.rushNum, 'rushNum', rushTxt);
    el.rushPill.className = 'pill rush' + (g.rush >= 1.5 ? ' hot' : '');
    var heat = Math.round(g.heat);
    setText(el.heatVal, 'heatVal', heat + '°');
    setText(el.heatNum, 'heatNum', heat + '°');
    var off = 452.4 * (1 - heat / 100);
    if (last.heatOff === undefined || Math.abs(last.heatOff - off) > 1) {
      last.heatOff = off;
      el.heatArc.style.strokeDashoffset = String(off);
      el.heatArc.setAttribute('stroke', heat >= 90 ? '#C0392B' : heat >= 40 ? '#D9A400' : '#4C956C');
    }
    var zone = heat >= 90 ? 'TOO HOT — the next dish burns! Let it cool.'
      : heat >= 40 ? 'Golden zone — tips doubled!'
      : heat >= 20 ? 'Warming up — a few more dishes reach the golden zone'
      : 'Warming up — serve to heat the stove';
    setText(el.heatZone, 'heatZone', zone);
    el.heatZone.className = 'zone' + (heat >= 90 ? ' hot' : '');
    var cd = Math.ceil(g.refreshCooldown || 0);
    var rLabel = cd > 0 ? '↻ Fresh letters · ' + cd + 's' : (g.coins >= 5 ? '↻ Fresh letters · 5' : '↻ Fresh letters · 5');
    setText(el.refreshBtn, 'refreshBtn', rLabel);
    el.refreshBtn.disabled = (g.refreshCooldown || 0) > 0;
  }

  function feed(text, kind) {
    var li = document.createElement('li');
    if (kind) li.className = kind;
    li.textContent = text;
    el.feed.insertBefore(li, el.feed.firstChild);
    while (el.feed.children.length > 4) el.feed.removeChild(el.feed.lastChild);
  }

  function clearFeed() { el.feed.innerHTML = ''; }

  function toast(text, sub) {
    el.toast.innerHTML = '';
    var t = document.createElement('div'); t.textContent = text;
    el.toast.appendChild(t);
    if (sub) { var s = document.createElement('small'); s.textContent = sub; el.toast.appendChild(s); }
    el.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 1400);
  }

  // ---- particles + floating texts ----
  function burst(x, y, color, n, speed) {
    for (var i = 0; i < (n || 14); i++) {
      var a = Math.random() * Math.PI * 2, v = (speed || 160) * (0.4 + Math.random() * 0.8);
      particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.7 + Math.random() * 0.5, max: 1.2, color: color, size: 3 + Math.random() * 5, grav: 320 });
    }
    if (particles.length > 400) particles.splice(0, particles.length - 400);
  }
  function floatText(x, y, text, color) {
    floats.push({ x: x, y: y, text: text, color: color || '#2B2118', life: 1.1, max: 1.1 });
  }
  function updateFx(dt) {
    if (!fctx) return;
    fctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    var i;
    for (i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      fctx.globalAlpha = Math.max(0, p.life / p.max);
      fctx.fillStyle = p.color;
      fctx.beginPath(); fctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); fctx.fill();
    }
    fctx.globalAlpha = 1;
    for (i = floats.length - 1; i >= 0; i--) {
      var f = floats[i];
      f.life -= dt;
      if (f.life <= 0) { floats.splice(i, 1); continue; }
      f.y -= 42 * dt;
      fctx.globalAlpha = Math.max(0, f.life / f.max);
      fctx.font = '900 22px "Avenir Next","Segoe UI",system-ui,sans-serif';
      fctx.textAlign = 'center';
      fctx.fillStyle = f.color;
      fctx.fillText(f.text, f.x, f.y);
    }
    fctx.globalAlpha = 1;
  }

  // ---- screens ----
  var OVERLAYS = ['screen-title', 'screen-howto', 'screen-shop', 'screen-pause', 'screen-end'];
  function showOverlay(id) {
    OVERLAYS.forEach(function (o) { $(o).classList.toggle('hidden', o !== id); });
    if (!id) document.querySelectorAll('.overlay').forEach(function (o) { o.classList.add('hidden'); });
  }
  function setMuteIcon(muted) { el.muteBtn.textContent = muted ? '🔇' : '🔊'; }
  function setBestLine(text) { el.bestLine.textContent = text || ''; }
  function showPlayButton(continuing, day) {
    el.playBtn.classList.toggle('hidden', !!continuing);
    el.continueBtn.classList.toggle('hidden', !continuing);
    if (continuing) el.continueDay.textContent = String(day);
  }

  function buildShop(g) {
    el.shopDay.textContent = String(g.day);
    el.shopSub.textContent = 'Day ' + g.day + ' clear bonus: +' + (g.dayBonus || 0) + ' coins. You have ' + g.coins + ' coins.';
    el.nextDayNum.textContent = String(g.day + 1);
    var ups = root.WKLogic.UPGRADES;
    var icons = { pantry: ['P', '#4C956C'], knives: ['K', '#E4572E'], calm: ['C', '#2E86AB'], table: ['T', '#D9A400'], ladle: ['L', '#6C5CE7'] };
    el.shopList.innerHTML = '';
    Object.keys(ups).forEach(function (id) {
      var u = ups[id], level = g.upgrades[id];
      var cost = u.cost + u.step * level;
      var item = document.createElement('div'); item.className = 'shopitem';
      var ic = document.createElement('div'); ic.className = 'ic';
      ic.textContent = icons[id][0];
      ic.style.cssText = 'background:' + icons[id][1] + '; color:#fff; border-radius:50%; width:40px; height:40px; display:flex; align-items:center; justify-content:center; font-weight:900; font-size:19px;';
      var tx = document.createElement('div'); tx.className = 'tx';
      var b = document.createElement('b'); b.textContent = u.name;
      var sp = document.createElement('span'); sp.textContent = u.desc;
      tx.appendChild(b); tx.appendChild(sp);
      var lv = document.createElement('div'); lv.className = 'lv'; lv.textContent = 'Lv ' + level + ' / ' + u.max;
      var btn = document.createElement('button'); btn.className = 'buybtn';
      if (level >= u.max) { btn.textContent = 'Maxed'; btn.classList.add('maxed'); btn.disabled = true; }
      else { btn.textContent = cost + ' coins'; btn.disabled = g.coins < cost; }
      btn.addEventListener('click', function () { if (cbs.onBuy) cbs.onBuy(id, btn); });
      item.appendChild(ic); item.appendChild(tx); item.appendChild(lv); item.appendChild(btn);
      el.shopList.appendChild(item);
    });
  }

  function showEnd(g, won) {
    el.endTitle.innerHTML = won ? 'Five stars — <span>kitchen legend</span>' : 'Kitchen <span>closed</span>';
    el.endSub.textContent = won
      ? 'You kept the kitchen open all 5 days. The town is fed, the stove is warm, and your name is on the door.'
      : 'Too many customers left angry. The kitchen closes its doors — but the recipes stay with you.';
    el.endCoins.textContent = String(g.coinsEarned);
    el.endServed.textContent = String(g.served);
    el.endBest.textContent = g.bestWord ? g.bestWord.toUpperCase() + ' (' + g.bestWordValue + ')' : '—';
    el.endDays.textContent = (won ? 5 : Math.max(0, g.day - (g.phase === 'lost' ? 1 : 0))) + ' / 5';
    var best = null;
    try { best = JSON.parse(localStorage.getItem('wordkitchen-best') || 'null'); } catch (e) { best = null; }
    el.endBestLine.textContent = best ? 'Best run so far: ' + best.coins + ' coins on day ' + best.day + '.' : '';
  }

  function render(g, ui) {
    renderHud(g);
    renderCustomers(g);
    renderTray(g, ui);
    renderPantry(g, ui);
  }

  var api = { init: init, render: render, feed: feed, clearFeed: clearFeed, toast: toast, burst: burst, floatText: floatText,
    updateFx: updateFx, showOverlay: showOverlay, setMuteIcon: setMuteIcon, setBestLine: setBestLine,
    showPlayButton: showPlayButton, buildShop: buildShop, showEnd: showEnd };
  root.WKRender = api;
})(typeof window !== 'undefined' ? window : globalThis);
