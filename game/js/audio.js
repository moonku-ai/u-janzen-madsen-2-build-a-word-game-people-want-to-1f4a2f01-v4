// audio.js — all sound for Wordkitchen, synthesized live with Web Audio.
// One job: SFX + music. No audio files, no network.
(function (root) {
  'use strict';

  var ctx = null, master = null, sfxBus = null, musicBus = null;
  var muted = false;
  var musicTimer = null, musicStep = 0, musicOn = false;

  function ensure() {
    if (ctx) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
      musicBus = ctx.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
    } catch (e) { ctx = null; }
  }
  function resume() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); }

  function tone(opts) {
    if (!ctx || muted) return;
    var o = opts || {};
    var t0 = ctx.currentTime + (o.delay || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq || 440, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t0 + (o.dur || 0.15));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.25, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.15));
    osc.connect(g); g.connect(o.music ? musicBus : sfxBus);
    osc.start(t0); osc.stop(t0 + (o.dur || 0.15) + 0.05);
  }
  function noise(opts) {
    if (!ctx || muted) return;
    var o = opts || {};
    var t0 = ctx.currentTime + (o.delay || 0);
    var len = Math.floor(ctx.sampleRate * (o.dur || 0.2));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.frequency.value = o.freq || 1200;
    var g = ctx.createGain();
    g.gain.setValueAtTime(o.vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.2));
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t0);
  }

  var SFX = {
    click: function () { tone({ freq: 660, type: 'triangle', dur: 0.06, vol: 0.18 }); },
    tile: function () { tone({ freq: 520, type: 'triangle', dur: 0.07, vol: 0.2 }); tone({ freq: 780, type: 'sine', dur: 0.05, vol: 0.1, delay: 0.02 }); },
    untile: function () { tone({ freq: 420, slide: 300, type: 'triangle', dur: 0.08, vol: 0.16 }); },
    serve: function () { tone({ freq: 523, type: 'triangle', dur: 0.12, vol: 0.25 }); tone({ freq: 784, type: 'triangle', dur: 0.16, vol: 0.22, delay: 0.07 }); },
    coin: function () { tone({ freq: 988, type: 'sine', dur: 0.1, vol: 0.22 }); tone({ freq: 1319, type: 'sine', dur: 0.18, vol: 0.2, delay: 0.07 }); },
    special: function () { tone({ freq: 440, type: 'triangle', dur: 0.1, vol: 0.2 }); tone({ freq: 587, type: 'triangle', dur: 0.14, vol: 0.18, delay: 0.06 }); },
    invalid: function () { tone({ freq: 160, slide: 110, type: 'sawtooth', dur: 0.22, vol: 0.16 }); },
    burn: function () { noise({ dur: 0.5, freq: 2400, filter: 'highpass', vol: 0.25 }); tone({ freq: 220, slide: 90, type: 'sawtooth', dur: 0.4, vol: 0.14 }); },
    arrive: function () { tone({ freq: 880, type: 'sine', dur: 0.08, vol: 0.14 }); tone({ freq: 1175, type: 'sine', dur: 0.1, vol: 0.12, delay: 0.06 }); },
    angry: function () { tone({ freq: 220, slide: 140, type: 'square', dur: 0.3, vol: 0.12 }); },
    refresh: function () { noise({ dur: 0.18, freq: 900, vol: 0.14 }); tone({ freq: 700, slide: 980, type: 'triangle', dur: 0.12, vol: 0.12 }); },
    buy: function () { tone({ freq: 784, type: 'triangle', dur: 0.1, vol: 0.22 }); tone({ freq: 1047, type: 'triangle', dur: 0.14, vol: 0.2, delay: 0.06 }); },
    daydone: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone({ freq: f, type: 'triangle', dur: 0.18, vol: 0.22, delay: i * 0.09 }); }); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone({ freq: f, type: 'triangle', dur: 0.28, vol: 0.24, delay: i * 0.11 }); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone({ freq: f, type: 'triangle', dur: 0.3, vol: 0.2, delay: i * 0.14 }); }); }
  };

  // Music: a calm 8-step loop, bass + soft arpeggio. Intensity rises in rush hour.
  var BASS = [130.8, 98.0, 110.0, 130.8, 146.8, 130.8, 98.0, 123.5]; // C3 G2 A2 C3 D3 C3 G2 B2
  var ARP = [523.3, 659.3, 784.0, 659.3, 587.3, 784.0, 880.0, 659.3];
  function musicStepFn(rushHour) {
    if (!ctx || muted || !musicOn) return;
    var s = musicStep % 8;
    tone({ freq: BASS[s], type: 'sine', dur: 0.5, vol: 0.5, music: true });
    tone({ freq: ARP[s], type: 'triangle', dur: 0.3, vol: 0.14, music: true });
    if (rushHour) tone({ freq: ARP[(s + 2) % 8], type: 'triangle', dur: 0.2, vol: 0.12, delay: 0.25, music: true });
    musicStep++;
  }
  function startMusic() {
    ensure(); if (!ctx) return;
    resume();
    if (musicOn) return;
    musicOn = true;
    var stepMs = 420;
    musicTimer = setInterval(function () {
      musicStepFn(root.WKApp && root.WKApp.isRushHour ? root.WKApp.isRushHour() : false);
    }, stepMs);
  }
  function stopMusic() { musicOn = false; if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.5;
    if (muted) stopMusic();
    return muted;
  }
  function isMuted() { return muted; }

  var api = { resume: resume, startMusic: startMusic, stopMusic: stopMusic,
    setMuted: setMuted, isMuted: isMuted, sfx: SFX };
  root.WKAudio = api;
})(typeof window !== 'undefined' ? window : globalThis);
