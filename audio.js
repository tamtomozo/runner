// 音。速いほど音楽の層が増える。素材ファイルは使わず、すべて合成
(function () {
  'use strict';
  let ac = null, master, noise, next = 0, beat = 0;
  let muted = false;
  try { muted = localStorage.getItem('run.mute') === '1'; } catch (e) {}

  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const SCALE = [0, 3, 5, 7, 10];

  function unlock() {
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      ac = new A();
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.5;
      const comp = ac.createDynamicsCompressor();
      master.connect(comp); comp.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== 'running') ac.resume();   // iOS は 'interrupted' になることもある
  }

  function tone(type, f0, f1, t, dur, vol) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(t, dur, vol, freq, type) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = type || 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
  }

  const SFX = {
    jump: t => tone('triangle', 330, 620, t, 0.12, 0.3),
    hop: (t, n) => {
      const k = Math.min(n, 12), f = hz(69 + SCALE[k % 5] + 12 * Math.floor(k / 5));
      tone('triangle', f, f, t, 0.22, 0.4); tone('sine', f * 1.5, f * 1.5, t + 0.04, 0.25, 0.25);
    },
    land: t => hiss(t, 0.05, 0.12, 500, 'lowpass'),
    boost: t => { tone('sawtooth', 220, 880, t, 0.25, 0.16); hiss(t, 0.3, 0.15, 2500); },
    pad: t => tone('sine', 200, 1000, t, 0.35, 0.45),
    hit: t => { tone('square', 160, 50, t, 0.25, 0.25); hiss(t, 0.18, 0.4, 900, 'lowpass'); },
    board: t => { tone('triangle', 523, 523, t, 0.09, 0.3); tone('triangle', 784, 784, t + 0.08, 0.2, 0.35); hiss(t, 0.25, 0.15, 1200, 'bandpass'); },
    ditch: t => { hiss(t, 0.3, 0.2, 1200, 'bandpass'); tone('triangle', 392, 262, t, 0.1, 0.2); },
    fall: t => tone('sine', 600, 80, t, 0.5, 0.3),
    respawn: t => tone('triangle', 440, 440, t, 0.1, 0.2),
    station: t => { tone('sine', hz(76), hz(76), t, 0.35, 0.3); tone('sine', hz(72), hz(72), t + 0.14, 0.5, 0.3); },
    goal: t => [69, 72, 76, 81].forEach((n, i) => tone('triangle', hz(n), hz(n), t + i * 0.09, 0.6, 0.35)),
    fail: t => [64, 60, 57].forEach((n, i) => tone('triangle', hz(n), hz(n), t + i * 0.18, 0.5, 0.3)),
  };

  // speed: 0 なら無音。毎フレーム呼ぶ
  function music(speed) {
    if (!ac || ac.state !== 'running') return;
    const S16 = 60 / 140 / 4, now = ac.currentTime;
    if (next < now) next = now + 0.02;
    while (next < now + 0.12) {
      const t = next, b = beat % 16, bar = Math.floor(beat / 16) % 4;
      const root = [45, 41, 48, 43][bar];
      if (speed > 0.5) {
        if (b % 4 === 0) tone('sine', 130, 42, t, 0.16, 0.5);
        if (speed > 5 && b % 4 === 2) hiss(t, 0.04, 0.12, 7000);
        if (speed > 8 && b % 2 === 0) tone('sawtooth', hz(root), hz(root), t, 0.11, b % 4 ? 0.13 : 0.07);
        if (speed > 9 && b % 8 === 4) hiss(t, 0.12, 0.22, 1800);
        if (speed > 11) { const n = root + 24 + SCALE[(b * 2 + bar) % 5]; tone('square', hz(n), hz(n), t, 0.08, 0.06); }
        if (speed > 13 && b % 2) hiss(t, 0.03, 0.08, 9000);
      }
      next += S16; beat++;
    }
  }

  window.SND = {
    unlock, music,
    play: (name, n) => { if (ac && ac.state === 'running' && SFX[name]) SFX[name](ac.currentTime, n); },
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (ac) master.gain.value = muted ? 0 : 0.5;
      try { localStorage.setItem('run.mute', muted ? '1' : '0'); } catch (e) {}
    },
  };
})();
