// YMO 風テクノサウンド（MC-8 シーケンスベース・808 ドラム・シンドラム・Prophet-5 風シンセ）。素材なし、すべて合成
(function () {
  'use strict';
  let ac = null, master, noise, next = 0, beat = 0;
  let muted = false;
  try { muted = localStorage.getItem('run.mute') === '1'; } catch (e) {}

  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  // 日本的テクノ音階（平調子ベース＋導音：D, E, F, A, Bb, C#）
  const TECHNO = [0, 2, 3, 7, 8, 11];

  function unlock() {
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      ac = new A();
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.52;
      const comp = ac.createDynamicsCompressor();
      master.connect(comp); comp.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== 'running') ac.resume();   // iOS は 'interrupted' になることもある
  }

  function tone(type, f0, f1, t, dur, vol, cut) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (cut) {
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t);
      o.connect(f); f.connect(g);
    } else o.connect(g);
    g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }

  // レゾナント・フィルター・エンベロープ付きアナログシンセ（Moog / Prophet-5 風の要）
  function analog(type, f0, f1, t, dur, vol, cut0, cut1, q) {
    const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    f.type = 'lowpass';
    f.Q.setValueAtTime(q || 4.5, t);
    f.frequency.setValueAtTime(Math.max(60, cut0), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, cut1), t + Math.min(dur, 0.14));
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f); f.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // Prophet-5 風デチューン2オシレーター・リード／ブラス
  function prophet(freq, t, dur, vol, cut0, cut1) {
    analog('sawtooth', freq, freq, t, dur, vol * 0.62, cut0 || 3400, cut1 || 650, 3.2);
    analog('square', freq * 1.0045, freq * 1.0045, t, dur, vol * 0.42, (cut0 || 3400) * 0.9, (cut1 || 650) * 0.9, 2.5);
  }

  // YMO 名物の電子ドラム（シンドラム / エレクトロタム）
  function syndrum(f0, f1, t, dur, vol) {
    analog('sine', f0, f1, t, dur, vol, 2600, 420, 6);
    tone('triangle', f0 * 1.5, f1 * 1.2, t, dur * 0.45, vol * 0.28);
  }

  function hiss(t, dur, vol, freq, type, q) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = type || 'highpass'; f.frequency.value = freq;
    if (q) f.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
  }

  // 808 キック＆スネア＆ハイハット
  function kick(t, vol) {
    tone('sine', 155, 44, t, 0.16, vol || 0.52);
    tone('triangle', 260, 75, t, 0.03, (vol || 0.52) * 0.35);
  }
  function snare(t, vol) {
    const v = vol || 0.28;
    hiss(t, 0.13, v, 2100, 'bandpass', 1.1);
    hiss(t + 0.012, 0.09, v * 0.65, 3600, 'highpass');
    tone('triangle', 210, 115, t, 0.07, v * 0.6);
  }
  function hat(t, dur, vol) {
    hiss(t, dur || 0.035, vol || 0.11, 8800, 'highpass');
  }

  const SFX = {
    tick: (t, n) => {
      // MC-8 風シーケンサービープ。3, 2, 1 は音が上がり、10〜4 は低い音
      const note = n > 3 ? 62 : n === 3 ? 69 : n === 2 ? 72 : 76;
      analog('square', hz(note), hz(note), t, 0.14, 0.28, 3600, 800, 3);
      hat(t, 0.025, 0.08);
    },
    go: t => {
      // Prophet-5 風スタートコード＋シンドラム
      [62, 69, 74].forEach(n => prophet(hz(n), t, 0.42, 0.18, 4200, 1100));
      syndrum(680, 180, t, 0.22, 0.28);
    },
    jump: t => {
      analog('square', 240, 620, t, 0.12, 0.22, 3000, 900, 4);
    },
    hop: (t, n) => {
      const k = Math.min(n, 14), f = hz(62 + TECHNO[k % 6] + 12 * Math.floor(k / 6));
      analog('square', f, f * 1.005, t, 0.18, 0.24, 4200, 900, 4);
      tone('sine', f * 2, f * 2, t + 0.02, 0.14, 0.12);
    },
    land: t => {
      tone('sine', 120, 48, t, 0.06, 0.18);
      hiss(t, 0.04, 0.09, 600, 'lowpass');
    },
    glide: t => {
      // 浮遊アナログシンセパッド
      analog('sawtooth', 330, 294, t, 0.28, 0.14, 2400, 600, 5.5);
      hiss(t, 0.24, 0.1, 2400, 'bandpass', 3.5);
    },
    reap: t => {
      // エレクトロ大鎌スラッシュ（レーザー・シンセ斬撃＋高音チャイム）
      analog('sawtooth', 1600, 220, t, 0.16, 0.26, 4800, 500, 5);
      hiss(t, 0.16, 0.26, 3200, 'highpass');
      analog('square', hz(86), hz(86), t + 0.03, 0.2, 0.16, 4000, 1200, 3);
    },
    boost: t => {
      // テクノ・アルペジオ加速
      [62, 69, 74, 81].forEach((n, i) => analog('sawtooth', hz(n), hz(n), t + i * 0.035, 0.11, 0.18, 4200, 900, 4.5));
    },
    pad: t => {
      // シンドラム上昇スイープ
      syndrum(220, 1180, t, 0.3, 0.34);
    },
    hit: t => {
      analog('square', 150, 42, t, 0.24, 0.28, 1200, 220, 4);
      hiss(t, 0.2, 0.34, 900, 'lowpass');
    },
    slam: t => {   // 背中から地面に落ちる
      tone('sine', 110, 34, t, 0.2, 0.42);
      hiss(t, 0.12, 0.26, 500, 'lowpass');
    },
    board: t => {
      // 骨ボード召喚：軽快な3音テクノシーケンス
      [62, 69, 74].forEach((n, i) => analog('square', hz(n), hz(n), t + i * 0.045, 0.12, 0.24, 3800, 950, 3.5));
      hat(t, 0.06, 0.14);
    },
    drink: t => {
      // 缶を開ける音 → 飲む音 → 力がみなぎる上昇音
      tone('square', 1900, 700, t, 0.03, 0.16);
      hiss(t + 0.02, 0.2, 0.3, 5200, 'highpass');
      [0, 1].forEach(i => tone('sine', 260, 430, t + 0.14 + i * 0.08, 0.06, 0.24));
      [62, 69, 74, 81].forEach((n, i) => prophet(hz(n), t + 0.3 + i * 0.05, 0.26, 0.17, 4600, 1100));
      analog('sawtooth', 110, 880, t + 0.26, 0.3, 0.18, 900, 4200, 5);
    },
    smash: t => {   // ハードルをなぎ倒す
      tone('sine', 190, 48, t, 0.16, 0.4);
      hiss(t, 0.14, 0.3, 1300, 'bandpass', 0.9);
      analog('square', hz(74), hz(81), t + 0.02, 0.12, 0.14, 3800, 1200, 3);
    },
    sober: t => {   // パワーアップが切れる: 力の抜ける下降音
      analog('sawtooth', 440, 98, t, 0.42, 0.2, 2200, 260, 4);
    },
    leave: t => {   // 体から魂が抜けて昇っていく
      [57, 64, 69, 76, 81].forEach((n, i) => prophet(hz(n), t + i * 0.17, 0.7, 0.13, 2600, 500));
      tone('sine', 300, 1250, t, 1.5, 0.12);
      hiss(t, 1.2, 0.07, 2600, 'bandpass', 3);
    },
    ditch: t => {
      syndrum(420, 160, t, 0.14, 0.2);
      hat(t, 0.08, 0.12);
    },
    fall: t => {
      analog('sawtooth', 520, 58, t, 0.52, 0.28, 2800, 180, 5);
    },
    respawn: t => {
      analog('square', hz(69), hz(74), t, 0.12, 0.2, 3200, 900, 3);
    },
    station: t => {
      // 2音のテクノポップ・チャイム
      prophet(hz(74), t, 0.28, 0.22, 3600, 900);
      prophet(hz(81), t + 0.11, 0.38, 0.22, 3800, 1000);
    },
    goal: t => {
      // YMO 風テクノポップ・ファンファーレ
      [62, 65, 69, 74, 76, 81].forEach((n, i) => analog('square', hz(n), hz(n), t + i * 0.065, 0.22, 0.2, 4200, 1100, 3.5));
      [50, 57, 62, 66].forEach(n => prophet(hz(n), t + 0.36, 0.75, 0.14, 3400, 750));
    },
    fail: t => {
      [65, 64, 62, 57].forEach((n, i) => prophet(hz(n), t + i * 0.16, 0.38, 0.18, 2400, 420));
    },
  };

  // ---- YMO 風 16分シーケンス BGM（136 BPM / D マイナー平調子テクノポップ） ----
  // 4小節×16ステップのキャッチーで少し奇妙なテクノ・リード（-1 は休符）
  const LEAD = [
    // Bar 1 (Dm): ライディーン／テクノポリス風の跳ねるフレーズ
    74, -1, 76, 77, -1, 74, 81, -1, 77, -1, 76, 74, -1, 69, 74, -1,
    // Bar 2 (Bb): 東洋的テクノの下降と跳躍
    77, -1, 74, 70, -1, 74, 77, -1, 82, -1, 81, 77, -1, 74, 70, -1,
    // Bar 3 (Gm): ロボティックな反復シーケンス
    74, -1, 70, 74, -1, 77, 74, -1, 79, -1, 77, 74, -1, 70, 69, -1,
    // Bar 4 (A7): 導音 C# で奇妙に捻って戻る
    73, -1, 76, 73, -1, 69, 73, -1, 81, -1, 79, 76, 73, -1, 69, -1,
  ];
  // 16分音符シーケンスベースのオクターブ＆アクセント配列
  const BASS_OCT = [0, 12, 0, 12, 0, 12, 7, 12, 0, 12, 0, 12, 0, 12, 10, 12];
  const ARP_DEG = [0, 2, 3, 4, 3, 2, 5, 3];

  function music(speed) {
    if (!ac || ac.state !== 'running') return;
    const S16 = 60 / 136 / 4, now = ac.currentTime;
    if (next < now) next = now + 0.02;
    while (next < now + 0.12) {
      const t = next, b = beat % 16, bar = Math.floor(beat / 16) % 4, step64 = beat % 64;
      // 4小節進行: Dm -> Bb -> Gm -> A7
      const root = [38, 34, 43, 45][bar];
      if (speed > 0.5) {
        // 1. 808 フォー・オン・ザ・フロア・キック
        if (b % 4 === 0) kick(t, 0.5);
        // 2. MC-8 / Moog 風 16分レゾナント・オクターブベース（YMO サウンドの心臓部）
        const bNote = root + BASS_OCT[b];
        const accent = b % 4 === 2 || b === 14;
        analog('sawtooth', hz(bNote), hz(bNote), t, S16 * 0.85, accent ? 0.19 : 0.14, accent ? 2600 : 1700, 190, 5.2);

        // 3. 808 ハイハット（裏拍で疾走感）
        if (speed > 5 && b % 4 === 2) hat(t, 0.055, 0.13);
        if (speed > 5 && (b === 7 || b === 15)) hat(t, 0.025, 0.07);

        // 4. スナッピーな 808 スネア＋4小節末のシンドラム・フィル！
        if (speed > 8 && (b === 4 || b === 12)) snare(t, 0.25);
        if (speed > 8 && bar === 3 && b >= 13) {
          const tomF = [520, 380, 260][b - 13];
          syndrum(tomF, tomF * 0.42, t, 0.13, 0.24);
        }

        // 5. Prophet-5 風コードスタブ（裏拍でテクノポップの厚み）
        if (speed > 9.5 && (b === 2 || b === 10)) {
          const triad = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]][bar];
          triad.forEach(n => analog('sawtooth', hz(n), hz(n), t, S16 * 1.4, 0.048, 2200, 520, 2.2));
        }

        // 6. キャッチーな YMO テクノ・シンセリード（Prophet-5 風デチューン）
        if (speed > 10.5) {
          const ln = LEAD[step64];
          if (ln >= 0) prophet(hz(ln), t, S16 * 1.5, 0.11, 3600, 720);
        }

        // 7. 最高速時：高速 16分コンピューター・アルペジオ＆16分ハイハット刻み
        if (speed > 13) {
          if (b % 2 === 1) hat(t, 0.022, 0.075);
          const an = 74 + TECHNO[(ARP_DEG[b % 8] + bar) % 6] + (b >= 8 ? 12 : 0);
          analog('square', hz(an), hz(an), t, S16 * 0.7, 0.055, 4400, 1200, 3.8);
        }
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
      if (ac) master.gain.value = muted ? 0 : 0.52;
      try { localStorage.setItem('run.mute', muted ? '1' : '0'); } catch (e) {}
    },
  };
})();
