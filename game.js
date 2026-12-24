// 入力・進行・描画（ダークファンタジーホラー／完全防備のださい脱出者 vs 追走する巨大死神）
(function () {
  'use strict';
  const { C, course, cell, rowOf, isPit, newState, step, trainX } = SIM;
  const cv = document.getElementById('c'), main = cv.getContext('2d');
  let g = main;   // いま描いている先
  const S3 = window.STAGE3D || null, in3d = () => !!(S3 && S3.ready);   // 3d.html のときだけ、世界と主人公を stage3d.js が描く

  const COL = {
    ink: '#090710', white: '#F4EDE1', bone: '#EDE4D3', boneShade: '#A99C88',
    void: '#110C1D', skyHot: '#2B091A', horizon: '#231736', horizonHot: '#4A1024',
    moon: '#F3E5CE', moonHot: '#D92638',
    stoneA: '#282236', stoneB: '#332C45', stoneEdge: '#191426',
    shade: '#05030A', band: '#0C0815', bandEdge: '#5B4B75',
    soul: '#5EF2E8', soulDeep: '#1A798A', soulDim: '#274E5E',
    blood: '#E0243C', bloodDark: '#6A0C1C',
    slow: '#5A0E22', slowWave: '#DF3C59',
    boost: '#B87212', boostGlow: '#FFF0A6',
    pad: '#7C20C9', padGlow: '#E8B8FF',
    board: '#EDE4D3',
    pit: '#040308', pitWall: '#201830',
    cloak: '#141022', cloakInner: '#231A38', cloakRim: '#C8D6E8',
    vermilion: '#EA2B3F', vermilionDark: '#991225', gold: '#FFD15C', skin: '#F6DCC4',
    jersey: '#3CA36B', shorts: '#2A3759', helmet: '#F5CD42', helmetShade: '#C79B1E',
    padGear: '#FF7838', padStrap: '#242A3B', goggle: '#8BE8FF',
    metal: '#E2ECF7', metalShade: '#7B8A9E',
    hero: '#EA2B3F',
  };
  const FONT = 'Georgia,"Times New Roman","Palatino Linotype",serif';
  const D = 77, SH = 24, S = Math.hypot(D, SH), V = 54;   // 1タイルの奥行・ずれ・横・高さ (px)
  const F = 1.3, SX = 31, SY = 13;                        // 主人公と骨ボードの倍率、影の大きさ
  const TOP = 158, STOP = 4;                              // 奥の死神追走エリアの高さ (px)、ゴール後に流れる距離 (タイル)
  // 記録を全員分リセットしたいときは SAVE の数字を上げる（古い記録は次に開いたとき消える）
  const SAVE = 'run.best.6.', KEY = SAVE + hash(course.rows.join());
  try { Object.keys(localStorage).filter(k => k.startsWith('run.best.') && !k.startsWith(SAVE)).forEach(k => localStorage.removeItem(k)); } catch (e) {}

  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  function mix(a, b, t) {
    const p = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)), x = p(a), y = p(b);
    return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join()})`;
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // ---- 進行 ----
  let mode, s, rec, tick, endT, countT = 0, countNum = 0, goFlash = 0, winT = 0, winBurst = false;
  let press = false, lead, vivid = 0, shake = 0, freezeFlash = 0, cam = 0, phase = 0, clock = 0;
  let loose = null, result = null, paused = false, parts = [], hops = [], slashes = [], scarf = [];
  // 主人公の予備動作・切り替わり動作（物理入力は遅らせず、短くキレのある補間と伸縮で表現）
  let act = { type: '', t: 0, dur: 0 }, anim = null, zMove = 0, wasBrake = false;
  function resetAnim() {
    act = { type: '', t: 0, dur: 0 }; zMove = 0; wasBrake = false;
    anim = { init: false, lean: 0.08, hipY: 30, legs: [[0, 0], [0, 0]], arms: [[0, 0], [0, 0]], sx: 1, sy: 1, zTilt: 0 };
  }
  function triggerAct(type, dur) { act.type = type; act.t = 0; act.dur = dur; }
  function dust(n, col) {
    if (calm.matches) return;
    for (let k = 0; k < n; k++) parts.push({ x: s.x - 0.15 + (Math.random() - 0.5) * 0.4, y: 0.05, z: s.z + (Math.random() - 0.5) * 0.18, vx: s.vx * 0.2 - 1.2 - Math.random() * 2.5, vy: 1.8 + Math.random() * 3.2, t: 0.28 + Math.random() * 0.12, c: col || COL.boneShade });
  }
  let best = null;   // rem: 自己ベスト残り時間、time: 完走タイム、rec と ghost: ゴースト
  try { best = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (best && best.rec && !best.ghost) best.ghost = best.time;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(best)); } catch (e) {} };
  let ghostOn = true, menu = null;   // menu: 開いているときだけ { sel, armed }
  try { ghostOn = localStorage.getItem('run.ghost') !== '0'; } catch (e) {}

  const COUNT_STEP = 0.7;   // スタートカウントダウン 1拍の実時間（秒）

  function reset() {
    mode = 'ready'; s = newState(); rec = []; tick = 0; endT = 0;
    countT = 0; countNum = 0; goFlash = 0; winT = 0; winBurst = false;
    press = false; result = null; loose = null; parts = []; hops = []; slashes = []; scarf = [];
    lead = 0; shake = 0; freezeFlash = 0; resetAnim(); cam = camTarget();
  }
  // ゴースト再生用の経過時間
  const raceT = () => (mode === 'ready' || mode === 'count') ? 0 : mode === 'goal' ? result.time + endT : s.t;
  // 幽霊列車の進行時間（魂を取って停止中は進まない。ゴール後は停止明けに終点へ流れ込む）
  const trainClock = () => (mode === 'ready' || mode === 'count') ? 0 : mode === 'goal' ? result.trainT + Math.max(0, endT - result.freeze) : s.trainT;
  const remTime = () => (mode === 'ready' || mode === 'count') ? C.LIMIT : mode === 'goal' ? result.rem : Math.max(0, C.LIMIT - s.trainT);
  const isFrozen = () => (mode === 'run' && s.freeze > 0) || (mode === 'goal' && endT < result.freeze);
  // 幽霊列車の先頭。カウントダウン 0.00 ちょうどに終点の線へ着き、そこから少し先まで流れて止まる
  const trainPos = t => t <= C.LIMIT ? trainX(t) : course.length + STOP * (1 - Math.exp(-(trainX(1) - trainX(0)) * (t - C.LIMIT) / STOP));
  function finish() {
    mode = 'goal'; endT = 0;
    const old = best ? best.rem : null, isBest = old === null || s.finishRem > old;
    const ghost = best && best.rec ? best.ghost : null;
    const leadG = ghost === null || s.finishRem > (best.ghostRem === undefined ? -1 : best.ghostRem);
    result = { time: s.finish, rem: s.finishRem, trainT: C.LIMIT - s.finishRem, freeze: s.freeze, old, isBest, ghost };
    if (isBest || leadG) {
      best = {
        rem: isBest ? s.finishRem : old,
        time: isBest ? s.finish : best.time,
        rec: leadG ? rec : best.rec,
        ghost: leadG ? s.finish : ghost,
        ghostRem: leadG ? s.finishRem : best.ghostRem,
      };
      save();
    }
  }

  // ---- 入力 ----
  const held = new Set();
  const MAP = {
    ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd',
    KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd', Space: 'j', KeyZ: 'j', KeyJ: 'j', Enter: 'j',
    KeyR: 'R', Backspace: 'R', KeyO: 'O', Escape: 'X',
  };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM') { if (!e.repeat) SND.toggle(); return; }
    const k = MAP[e.code]; if (!k) return;
    e.preventDefault(); if (e.repeat) return;
    touch = false; held.add(e.code); SND.unlock(); down(k);
  });
  addEventListener('keyup', e => held.delete(e.code));
  const halt = () => { held.clear(); stick.id = null; taps.clear(); if (mode === 'run' || mode === 'count') paused = true; };
  addEventListener('blur', halt);
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });

  // タッチ: 左半分に置いた指で上下（左へ引くとブレーキ）、右半分でジャンプ（空中長押しで霊体滑空）。前へは自動で走る
  let touch = matchMedia('(pointer: coarse)').matches;
  const stick = { id: null, x: 0, y: 0, px: 0, py: 0 }, taps = new Map();
  const BTN = 68, DEAD = 10, REACH = 20;
  cv.addEventListener('pointerdown', e => {
    SND.unlock();
    const x = e.clientX, y = e.clientY, fromRight = innerWidth - x;
    if (e.pointerType !== 'mouse') touch = true;
    const corner = touch ? BTN : BTN / u;
    if (fromRight < corner && y < corner) return SND.toggle();
    if (mode === 'ready' && x < corner && y < corner) return down('O');
    if (menu) {
      const i = [0, 1].find(n => { const b = menuBtn(n); return Math.abs(x * u - b.x) < b.w / 2 && Math.abs(y * u - b.y) < b.h / 2; });
      if (i !== undefined) return choose(i);
      const b = menuBtn(0), far = Math.abs(x * u - W / 2) > b.w + b.q * 30 || Math.abs(y * u - b.y) > b.h / 2 + b.q * 20;
      if (far) menu = null;
      return;
    }
    if (e.pointerType === 'mouse') return;
    if ((mode === 'run' || mode === 'count') && fromRight < BTN * 2 && y < BTN) return down('R');
    if (mode === 'goal' || mode === 'fail') return down('j');
    const resumed = paused; paused = false;
    if (x < innerWidth / 2 && stick.id === null) { stick.id = e.pointerId; stick.x = stick.px = x; stick.y = stick.py = y; }
    else { taps.set(e.pointerId, [x, y]); if (!resumed) down('j'); }
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerId !== stick.id) return;
    stick.px = e.clientX; stick.py = e.clientY;
    stick.x = clamp(stick.x, stick.px - REACH, stick.px + REACH);
    stick.y = clamp(stick.y, stick.py - REACH, stick.py + REACH);
  });
  const lift = e => { if (e.pointerId === stick.id) stick.id = null; taps.delete(e.pointerId); };
  addEventListener('pointerup', e => { SND.unlock(); lift(e); });
  addEventListener('pointercancel', lift);
  cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  cv.addEventListener('contextmenu', e => { if (touch) e.preventDefault(); });
  function readTouch() {
    const x = stick.px - stick.x, y = stick.py - stick.y, steer = stick.id !== null;
    const brake = steer && x < -DEAD * 1.6 && -x > Math.abs(y);
    return { dx: brake ? -1 : steer || mode === 'run' ? 1 : 0, dz: steer && !brake && Math.abs(y) > DEAD ? -Math.sign(y) : 0, jump: taps.size > 0 };
  }

  // ---- オプション（出走前だけ開ける） ----
  const menuBtn = i => { const q = clamp(u, 1, 1.6); return { q, w: 150 * q, h: 130 * q, x: W / 2 + (i ? 85 : -85) * q, y: H / 2 - 10 }; };
  const armed = () => menu && clock < menu.armed;
  function choose(i) {
    if (i === 0) {
      ghostOn = !ghostOn; menu.armed = 0; SND.play(ghostOn ? 'respawn' : 'ditch');
      try { localStorage.setItem('run.ghost', ghostOn ? '1' : '0'); } catch (e) {}
    } else if (best && best.rec) {
      if (armed()) { best.rec = best.ghost = null; save(); menu.armed = 0; SND.play('fall'); }
      else { menu.armed = clock + 4; SND.play('land'); }
    }
    menu.sel = i;
  }
  function down(k) {
    if (k === 'O' || k === 'X') { if (menu) menu = null; else if (k === 'O' && mode === 'ready') menu = { sel: 0, armed: 0 }; return; }
    if (menu) {
      if (k === 'l' || k === 'r') { menu.sel = k === 'r' ? 1 : 0; menu.armed = 0; }
      else if (k === 'j') choose(menu.sel);
      else if (k === 'R') menu = null;
      return;
    }
    if (paused) { paused = false; if (k !== 'R') return; }
    if (k === 'R') return reset();
    if ((mode === 'goal' || mode === 'fail') && k === 'j') { if (endT / C.PACE > (touch ? 1 : 0.5)) reset(); return; }
    if (k === 'j' && (mode === 'ready' || mode === 'run')) press = true;
  }

  const pad = { on: false, l: 0, r: 0, u: 0, d: 0, j: 0, R: 0, O: 0 };
  function pollPad() {
    const p = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(x => x && x.connected);
    pad.on = !!p;
    const b = i => p && p.buttons[i] && p.buttons[i].pressed, ax = i => (p && p.axes[i]) || 0;
    const n = {
      l: b(14) || ax(0) < -0.4, r: b(15) || ax(0) > 0.4, u: b(12) || ax(1) < -0.4, d: b(13) || ax(1) > 0.4,
      j: b(0) || b(1), R: b(3) || b(9), O: b(8),
    };
    for (const k in n) { if (n[k] && !pad[k]) { touch = false; down(k); } pad[k] = n[k]; }
  }
  const on = k => pad[k] || [...held].some(c => MAP[c] === k);
  const read = () => touch ? readTouch() : ({ dx: (on('r') ? 1 : 0) - (on('l') ? 1 : 0), dz: (on('u') ? 1 : 0) - (on('d') ? 1 : 0), jump: !!on('j') });

  // ---- 更新 ----
  function update() {
    let i = read(); i.press = press; press = false;
    if (mode === 'ready') {
      if (menu) return;
      if (i.dx > 0 || i.dz || i.press) {
        mode = 'count'; countT = 0; countNum = 3;
        SND.play('tick', 3);
      }
      return;
    }
    if (mode === 'count') {
      countT += C.DT / C.PACE;   // 実時間でカウントダウン
      const n = 3 - Math.floor(countT / COUNT_STEP);
      if (n <= 0) {
        mode = 'run'; countNum = 0; goFlash = 0.65;
        SND.play('go');
        triggerAct('start', 0.15);
        hops.push({ x: s.x, z: s.z, t: 0, n: 4 });
        burst(14, COL.soul); dust(5, COL.bone);
      } else {
        if (n !== countNum) { countNum = n; SND.play('tick', n); }
        return;
      }
    }
    if (mode === 'goal' || mode === 'fail') {
      const was = raceT(), wasTr = trainClock(); endT += C.DT;
      if (mode === 'goal') {
        const passed = t => was < t && raceT() >= t;
        if (ghostOn && result.ghost && passed(result.ghost)) SND.play('respawn');
        if (wasTr < C.LIMIT && trainClock() >= C.LIMIT) SND.play('station');
        if (!s.ground) s.vx = Math.min(s.vx, 9);
      }
      i = { dx: 0, dz: 0, jump: false, press: false }; zMove = 0;
      if (s.ground && !s.fall && s.wait <= 0) {
        const brake = mode === 'goal' ? Math.max(4, s.vx * s.vx / (2 * Math.max(0.5, course.length + STOP - s.x))) : 11;
        s.vx = Math.max(0, s.vx - brake * C.DT); s.x += s.vx * C.DT; s.t += C.DT; s.stun = 0; s.landT += C.DT;
        s.reap = Math.max(0, s.reap - C.DT); s.swing = Math.max(0, s.swing - C.DT);
        if (s.vx >= 0.4) {
          wasBrake = true;
          if (Math.floor(s.t * 120) % 14 === 0) dust(2, COL.boneShade);
        } else if (mode === 'goal') {
          if (wasBrake) { wasBrake = false; triggerAct('winIn', 0.10); }
          winT += C.DT / C.PACE;
          if (!winBurst && winT >= 0.10) {
            winBurst = true;
            hops.push({ x: s.x, z: s.z, t: 0, n: 6 });
            burst(16, COL.gold); burst(14, COL.vermilion); burst(12, COL.soul);
          }
          if (!calm.matches && Math.floor(winT * 60) % 14 === 0) {
            parts.push({
              x: s.x + (Math.random() - 0.5) * 1.6, y: 0.7 + Math.random() * 1.2, z: s.z,
              vx: (Math.random() - 0.5) * 6, vy: 5 + Math.random() * 5, t: 0.65,
              c: [COL.gold, COL.vermilion, COL.soul, COL.white][Math.floor(Math.random() * 4)],
            });
          }
        }
        return;
      }
    }
    const wasGlide = s.glide;
    zMove = s.stun > 0 ? 0 : i.dz;
    const ev = []; step(s, i, ev);
    if (wasGlide && !s.glide && !s.ground && !s.fall) triggerAct('glideOut', 0.09);
    tick++;
    if (mode === 'run' && s.t * 30 >= rec.length) {   // ゲーム内の1/30秒ごと
      const flags = (s.board ? 1 : 0) | (s.glide ? 2 : 0) | (s.swing > 0 ? 4 : 0) | (s.reap > 0 ? 8 : 0);
      rec.push([+s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2), s.fall ? 3 : s.stun > 0 ? 2 : s.ground ? 0 : 1, flags]);
    }
    for (const e of ev) {
      if (mode !== 'run' && e !== 'land') continue;
      SND.play(e, s.chain);
      if (e === 'jump') { triggerAct('jump', 0.15); dust(4, COL.bone); }
      if (e === 'hop') { triggerAct('hop', 0.16); hops.push({ x: s.x, z: s.z, t: 0, n: s.chain }); burst(6, COL.soul); dust(4, COL.soul); }
      if (e === 'land') { triggerAct('land', 0.12); dust(4, COL.boneShade); }
      if (e === 'glide') { triggerAct('glideIn', 0.11); burst(7, COL.soul); }
      if (e === 'reap') {
        triggerAct('reap', 0.24);
        shake = 0.65;
        slashes.push({ x: s.x + 0.4, y: s.y + 0.5, z: s.z, t: 0 });
        burst(12, COL.soul); burst(10, COL.blood); burst(8, COL.bone);
      }
      if (e === 'hit') { triggerAct('hit', 0.14); shake = 1; burst(10, COL.blood); }
      if (e === 'boost') { triggerAct('start', 0.13); burst(10, COL.boostGlow); }
      if (e === 'board') { triggerAct('board', 0.12); burst(12, COL.soul); burst(6, COL.bone); }
      if (e === 'soul') { freezeFlash = 1; hops.push({ x: s.x, z: s.z, t: 0, n: 5 }); burst(14, COL.soul); burst(6, COL.white); }
      if (e === 'drop') loose = { x: s.x, y: Math.max(s.y, 0.2), z: s.z, vx: 11, vy: 7, a: 0, va: 9, t: 1.2 };
      if (e === 'ditch') loose = { x: s.x, y: 0, z: s.z, vx: s.vx * 0.7, vy: 0, a: 0, va: 0, t: 1 };
      if (e === 'pad') { triggerAct('pad', 0.18); burst(10, COL.padGlow); dust(5, COL.padGlow); }
      if (e === 'fall') shake = 0.5;
      if (e === 'goal') { burst(26, COL.soul); burst(26, COL.blood); finish(); }
    }
    // 血の沼のしぶき（骨ボード滑走中）
    if (s.board && s.ground && s.vx > 3 && tick % 7 === 0 && cell(Math.floor(s.x), rowOf(s.z)) === 'g') {
      parts.push({ x: s.x - 0.4, y: 0.1, z: s.z, vx: s.vx * 0.3, vy: 3 + Math.random() * 4, t: 0.45, c: COL.slowWave });
    }
    // 霊体滑空中の霊気トレイル
    if (s.glide && tick % 5 === 0) {
      parts.push({ x: s.x - 0.3, y: s.y + 0.2, z: s.z + (Math.random() - 0.5) * 0.25, vx: s.vx * 0.15 - 1.5, vy: 1 + Math.random() * 2, t: 0.4, c: COL.soul });
    }
    // 魂刈り帯電中の大鎌オーラ火花
    if (s.reap > 0 && tick % 9 === 0 && !s.fall) {
      parts.push({ x: s.x + 0.15, y: s.y + 0.65, z: s.z, vx: s.vx * 0.2 - 1, vy: 2 + Math.random() * 3, t: 0.35, c: tick % 18 === 0 ? COL.blood : COL.soul });
    }
    if (mode === 'run' && s.trainT >= C.LIMIT) { mode = 'fail'; endT = 0; SND.play('fail'); }
  }
  function burst(n, c) {
    for (let k = 0; k < n; k++) parts.push({ x: s.x, y: s.y + 0.5, z: s.z, vx: s.vx * 0.5 + (Math.random() - 0.5) * 10, vy: Math.random() * 9, t: 0.6, c });
  }

  // ---- 画面 ----
  let W = 960, H = 540, k = 1, fy = 466, oy = 0, u = 1;
  function resize() {
    const r = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
    cv.width = w * r; cv.height = h * r; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const flip = W > H !== w > h;
    k = Math.min(w / 960, h / 540); u = 1 / k; W = w / k; H = h / k; k *= r;
    if (touch && flip) halt();
    fy = TOP + 4 * D + (H - 540) / 2;
    if (S3) S3.resize(W, H, k, w, h, fy);
  }
  addEventListener('resize', resize);
  const camTarget = () => s.x - W / S * ((touch && W > H ? 0.26 : 0.2) - 0.09 * lead);
  const X = (x, z) => (x - cam) * S + z * SH;
  const rise = y => y > 0 ? y / (1 + y * 0.09) * V : (y || 0) * V;
  const Y = (z, y) => fy + oy - z * D - rise(y);
  if (S3) S3.setup({ S, D, SH, VY: rise(0.72) / 0.72 });   // 高さは障害物の上端が2D版と揃う縮尺

  function poly(c, ...p) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); }
  const quad = (c, x0, x1, z0, z1) => poly(c, X(x0, z0), Y(z0), X(x1, z0), Y(z0), X(x1, z1), Y(z1), X(x0, z1), Y(z1));
  function line(c, w, pts, a) {
    g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = a === undefined ? 1 : a;
    g.beginPath(); for (const p of pts) g.lineTo(p[0], p[1]); g.stroke(); g.globalAlpha = 1;
  }
  function disc(c, x, y, r) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  function rr(c, x, y, w, h, r) { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }

  // ---- 空・月・ゴシック遠景・霧 ----
  function drawSky() {
    const top = Y(4);
    const skyGrad = g.createLinearGradient(0, 0, 0, Math.max(top, 120));
    skyGrad.addColorStop(0, mix(COL.void, COL.skyHot, vivid));
    skyGrad.addColorStop(1, mix(COL.horizon, COL.horizonHot, vivid));
    g.fillStyle = skyGrad; g.fillRect(0, 0, W, H);

    // 満月 -> 加速で紅い血月へ
    const mx = W * 0.78, my = top - 105, mc = mix(COL.moon, COL.moonHot, vivid * 0.85);
    g.globalAlpha = 0.14 + 0.12 * vivid; disc(mc, mx, my, 76);
    g.globalAlpha = 0.24 + 0.12 * vivid; disc(mc, mx, my, 54);
    g.globalAlpha = 0.95; disc(mc, mx, my, 36);
    g.globalAlpha = 0.16; disc(COL.void, mx - 10, my - 6, 10); disc(COL.void, mx + 12, my + 8, 7);
    g.globalAlpha = 1;

    if (!in3d()) drawScenery(top);
    drawAir(top);
  }
  function drawScenery(top) {
    // 遠景1: 遠い山脈と大聖堂の尖塔シルエット
    const farC = mix('#181129', '#2E0D1E', vivid);
    const farPer = 560, farOff = -((cam * S * 0.08) % farPer);
    g.fillStyle = farC;
    for (let x = farOff - farPer; x < W + farPer; x += farPer) {
      g.beginPath();
      g.moveTo(x, top);
      g.lineTo(x + 70, top - 62); g.lineTo(x + 115, top - 44);
      // ゴシック尖塔
      g.lineTo(x + 155, top - 44); g.lineTo(x + 168, top - 132); g.lineTo(x + 181, top - 44);
      g.lineTo(x + 225, top - 52); g.lineTo(x + 242, top - 96); g.lineTo(x + 259, top - 52);
      g.lineTo(x + 340, top - 38); g.lineTo(x + 410, top - 82); g.lineTo(x + 485, top - 34);
      g.lineTo(x + farPer, top); g.closePath(); g.fill();
      // 尖塔の小さな十字
      line(farC, 2.5, [[x + 168, top - 144], [x + 168, top - 130]]);
      line(farC, 2.5, [[x + 162, top - 138], [x + 174, top - 138]]);
    }

    // 遠景2: 廃墟アーチ・墓標・枯れ木
    const midC = mix('#130D21', '#220916', vivid);
    const midPer = 420, midOff = -((cam * S * 0.18) % midPer);
    for (let x = midOff - midPer; x < W + midPer; x += midPer) {
      // 崩れた石柱とアーチ
      g.fillStyle = midC;
      g.fillRect(x + 30, top - 66, 18, 66); g.fillRect(x + 92, top - 58, 18, 58);
      line(midC, 12, [[x + 39, top - 58], [x + 70, top - 78], [x + 101, top - 54]]);
      // 枯れ木
      line(midC, 7, [[x + 230, top], [x + 234, top - 46], [x + 216, top - 78]]);
      line(midC, 4, [[x + 234, top - 42], [x + 256, top - 68], [x + 266, top - 76]]);
      line(midC, 3.5, [[x + 224, top - 62], [x + 206, top - 72]]);
      // 傾いた十字墓標
      line(midC, 5, [[x + 330, top], [x + 335, top - 42]]);
      line(midC, 4.5, [[x + 322, top - 28], [x + 346, top - 31]]);
    }

    // 遠景3: 漂う青白い墓地の霧
    const mistPer = 320, mistOff = -((cam * S * 0.28 + (calm.matches ? 0 : clock * 16)) % mistPer);
    g.fillStyle = mix('#3B315C', '#6B1C34', vivid);
    g.globalAlpha = 0.28;
    for (let x = mistOff - mistPer; x < W + mistPer; x += mistPer) {
      g.beginPath(); g.ellipse(x + 90, top - 8, 130, 26, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(x + 230, top - 14, 110, 20, 0, 0, 7); g.fill();
    }
    g.globalAlpha = 1;

  }
  function drawAir(top) {
    // 漂う魂火の微粒子（静的な動き軽減時は抑える）
    if (!calm.matches) {
      for (let n = 0; n < 10; n++) {
        const per = W + 240;
        const wx = per - ((cam * S * (0.22 + (n % 3) * 0.08) + clock * 18 + n * 193) % per) - 120;
        const wy = top - 26 - (n * 31) % 115 + Math.sin(clock * 2.5 + n) * 8;
        g.globalAlpha = 0.28 + 0.2 * Math.sin(clock * 4 + n);
        disc(n % 3 === 0 ? COL.blood : COL.soul, wx, wy, 2.5 + (n % 2));
      }
      g.globalAlpha = 1;
    }

    // 高速時の霊風スピード線
    if (vivid > 0.05 && !calm.matches) for (let n = 0; n < 14; n++) {
      const per = W + 500, len = 65 + 260 * vivid;
      const x = per - ((cam * S * (0.7 + (n % 4) * 0.2) + n * 317) % per) - 300;
      const y = top - 150 + (n * 47) % 140;
      line(n % 2 ? COL.soul : COL.blood, 2.5, [[x, y], [x + len, y]], vivid * 0.42);
    }
  }

  // ---- 奥を追走する巨大な死神（マントを翻して浮遊追走） ----
  function drawTrain() {
    const tr = trainClock(), frozen = isFrozen();
    const nose = trainPos(tr), z = 4.15, y0 = Y(z);
    // 死神が滑走する冥界の境界線（微かな霊気の軌跡）
    line(COL.soulDeep, 5, [[0, y0 + 2], [W, y0 + 2]], frozen ? 0.6 : 0.25);

    const x1 = X(nose, z);   // 大鎌の刃先・到達ライン
    if (x1 < -120 || x1 - 360 > W + 120) return;

    const animT = frozen ? tr : clock;
    const hover = calm.matches ? 0 : Math.sin(animT * 3.4) * 7;
    const pulse = calm.matches ? 0.85 : frozen ? 0.95 : 0.75 + 0.25 * Math.sin(animT * 6.5);
    const bx = x1 - 86, by = y0 - 66 + hover;   // 巨大死神の胴体中心

    g.save();
    // 死神が引きずる不気味な黒煙・霊気のオーラ
    if (!calm.matches) {
      for (let k = 0; k < 7; k++) {
        const q = (animT * 1.2 + k * 0.143) % 1;
        g.globalAlpha = (1 - q) * (frozen ? 0.2 : 0.32);
        disc(k % 2 ? COL.soul : '#2D1A47', bx - 30 - q * 240, by + 18 + Math.sin(animT * 4 + k * 1.7) * 14, 16 + q * 26);
      }
      g.globalAlpha = 1;
    }

    // 地面に落ちる巨大な暗黒の影＆霊光
    g.globalAlpha = 0.45; g.fillStyle = COL.ink;
    g.beginPath(); g.ellipse(bx - 42, y0 - 2, 130, 14, 0, 0, 7); g.fill();
    g.globalAlpha = (frozen ? 0.34 : 0.2) * pulse; g.fillStyle = frozen ? COL.soul : COL.blood;
    g.beginPath(); g.ellipse(bx - 16, y0 - 6, 95, 11, 0, 0, 7); g.fill();
    g.globalAlpha = 1;

    // 大きく後ろへ翻る巨大なボロマント（3層のたなびくシルエット）
    const w1 = calm.matches ? 0 : Math.sin(animT * 6.2) * 14;
    const w2 = calm.matches ? 0 : Math.cos(animT * 5.1) * 16;
    const w3 = calm.matches ? 0 : Math.sin(animT * 7.4 + 1.2) * 12;
    const cloakOuter = [
      bx + 10, by - 46,
      bx - 55, by - 58 + w1 * 0.4,
      bx - 165, by - 44 + w2,
      bx - 270, by - 22 + w1,
      bx - 225, by + 4 + w3,
      bx - 260, by + 30 - w2 * 0.7,
      bx - 155, by + 42 + w1 * 0.6,
      bx - 95, by + 56 - w3 * 0.5,
      bx - 25, by + 46,
      bx + 18, by + 22,
    ];
    // マントの蒼白い外光縁取り
    g.save();
    g.strokeStyle = frozen ? COL.soul : COL.blood; g.lineWidth = 4; g.globalAlpha = 0.55; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < cloakOuter.length; i += 2) i ? g.lineTo(cloakOuter[i], cloakOuter[i + 1]) : g.moveTo(cloakOuter[i], cloakOuter[i + 1]);
    g.closePath(); g.stroke();
    g.restore();
    poly('#0E0A19', ...cloakOuter);
    // マントの内側うねり＆裂け目ハイライト
    poly('#1B132E', bx - 6, by - 36, bx - 115, by - 26 + w2 * 0.6, bx - 210, by + 2 + w1 * 0.7, bx - 110, by + 28 - w3 * 0.5, bx + 4, by + 18);
    line(frozen ? COL.soul : '#573F7A', 2.5, [[bx - 20, by - 32], [bx - 125, by - 22 + w2 * 0.6], [bx - 220, by - 8 + w1]], 0.55);
    line(frozen ? COL.soul : '#573F7A', 2.2, [[bx - 24, by + 4], [bx - 135, by + 16 + w3 * 0.7], [bx - 215, by + 24 - w2 * 0.5]], 0.45);

    // 巨大死神の胴体と肋骨の透け感
    poly('#120D20', bx - 34, by - 40, bx + 26, by - 36, bx + 18, by + 48, bx - 44, by + 52);
    for (let i = 0; i < 3; i++) {
      line(COL.boneShade, 3, [[bx - 14, by - 8 + i * 11], [bx + 12, by - 6 + i * 11]], 0.45);
    }

    // 巨大な大鎌（先端がちょうど x1 = X(nose, z) の到達ラインを示す）
    {
      const sw = calm.matches ? 0 : Math.sin(animT * 3.8) * 0.06;
      g.save();
      g.translate(bx + 18, by - 2);
      g.rotate(sw);
      // 鎌の長柄
      line(COL.ink, 11, [[-68, 52], [38, -54]]);
      line('#5C4E73', 6, [[-68, 52], [38, -54]]);
      disc(COL.boneShade, 38, -54, 6);
      // 巨大な三日月刃（前方へ大きく湾曲し、先端が x1 付近に迫る）
      g.fillStyle = frozen ? COL.soul : COL.metal;
      g.strokeStyle = COL.ink; g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(38, -56);
      g.quadraticCurveTo(80, -48, 70, 28);
      g.quadraticCurveTo(56, -24, 24, -36);
      g.closePath();
      g.fill(); g.stroke();
      // 刃先の血紅／蒼白の光
      g.strokeStyle = frozen ? COL.white : COL.blood; g.lineWidth = 3;
      g.beginPath(); g.moveTo(40, -54); g.quadraticCurveTo(77, -45, 69, 25); g.stroke();
      g.restore();
    }

    // 前方へ伸ばす骸骨の鉤爪の手
    line(COL.ink, 11, [[bx + 10, by - 14], [bx + 42, by - 6], [bx + 54, by - 10]]);
    line(COL.bone, 5.5, [[bx + 10, by - 14], [bx + 42, by - 6], [bx + 54, by - 10]]);
    line(COL.bone, 2.8, [[bx + 54, by - 10], [bx + 66, by - 15]]);
    line(COL.bone, 2.8, [[bx + 54, by - 10], [bx + 67, by - 7]]);
    line(COL.bone, 2.8, [[bx + 54, by - 10], [bx + 63, by - 1]]);

    // 巨大なフード＋威圧的な頭蓋骨＋燃える瞳
    const hx = bx + 6, hy = by - 52;
    const hood = [hx - 34, hy + 14, hx - 22, hy - 26, hx + 6, hy - 34, hx + 30, hy - 14, hx + 26, hy + 20, hx - 16, hy + 26];
    g.save();
    g.strokeStyle = frozen ? COL.soul : COL.boneShade; g.lineWidth = 4; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < hood.length; i += 2) i ? g.lineTo(hood[i], hood[i + 1]) : g.moveTo(hood[i], hood[i + 1]);
    g.closePath(); g.stroke();
    g.restore();
    poly('#110C1E', ...hood);
    // フード奥の漆黒と巨大な骸骨の横顔
    disc(COL.ink, hx + 6, hy + 2, 18);
    disc(COL.bone, hx + 10, hy - 2, 13.5);
    poly(COL.bone, hx + 4, hy + 6, hx + 22, hy + 4, hx + 18, hy + 18, hx + 5, hy + 16);
    // 歯の刻み
    line(COL.ink, 2, [[hx + 10, hy + 11], [hx + 10, hy + 17]]);
    line(COL.ink, 2, [[hx + 15, hy + 10], [hx + 15, hy + 17]]);
    // 眼窩と燃える瞳（通常：血紅＋白芯／魂停止中：凍てつくシアン）
    disc(COL.ink, hx + 15, hy - 3, 5.5);
    const eyeC = frozen ? COL.soul : COL.blood;
    g.globalAlpha = 0.4 * pulse; disc(eyeC, hx + 15, hy - 3, 11); g.globalAlpha = 1;
    disc(eyeC, hx + 15.5, hy - 3.2, 4.2);
    disc(COL.white, hx + 16, hy - 3.5, 1.8);

    // 魂による時間停止中：巨大死神を縛り上げる蒼白い封印陣＆霊鎖
    if (frozen) {
      g.strokeStyle = COL.soul; g.lineWidth = 3.5; g.globalAlpha = 0.85;
      g.beginPath(); g.ellipse(bx - 10, by - 6, 92, 68, 0, 0, 7); g.stroke();
      g.setLineDash([8, 6]);
      line(COL.soul, 3.5, [[bx - 90, by - 58], [bx + 68, by + 44]], 0.8);
      line(COL.soul, 3.5, [[bx - 90, by + 44], [bx + 68, by - 58]], 0.8);
      g.setLineDash([]);
    }
    g.restore();
  }

  // ---- 床・ギミック・奈落 ----
  function drawFloor() {
    const a = Math.floor(cam) - 3, b = Math.ceil(cam + W / S) + 2;
    quad(COL.stoneA, a, b, 0, 4);
    // 古城の石畳市松
    const panel = (c, r) => (c + r) & 1 ? COL.stoneB : COL.stoneA;
    for (let r = 0; r < 4; r++) for (let c = a; c < b; c++) {
      if ((c + r) & 1) quad(COL.stoneB, c, c + 1, r, r + 1);
    }
    // レーン境界の微かな目地（視認性補助）
    for (let r = 1; r < 4; r++) line(COL.stoneEdge, 1.5, [[X(a, r), Y(r)], [X(b, r), Y(r)]], 0.7);

    for (let r = 3; r >= 0; r--) for (let c = a; c < b; c++) {
      const t = cell(c, r);
      if (t === '.' || t === 'H' || t === 'S' || t === 'o') continue;
      const cx = X(c + 0.5, r + 0.5), cy = Y(r + 0.5);
      if (t === 'g') {
        // 血の沼（呪いの減速床）
        quad(COL.slow, c, c + 1.02, r, r + 1);
        const shift = calm.matches ? 0 : clock * 2.5;
        for (const o of [-24, 0, 24]) {
          const p = [];
          for (let i = 0; i <= 8; i++) p.push([cx - 27 - o * SH / D + i * 6.75, cy + o + Math.sin(i * 1.57 + shift + c) * 4.5]);
          line(COL.slowWave, 3.8, p, 0.9);
        }
      } else if (t === '>') {
        // 呪術の加速ルーン床
        quad(COL.boost, c, c + 1.02, r, r + 1);
        const o = calm.matches ? 0 : (clock * 65) % (S / 2) - S / 4;
        g.save();
        g.beginPath(); g.moveTo(X(c, r), Y(r)); g.lineTo(X(c + 1, r), Y(r)); g.lineTo(X(c + 1, r + 1), Y(r + 1)); g.lineTo(X(c, r + 1), Y(r + 1)); g.clip();
        for (const q of [-S / 2, 0, S / 2]) {
          line(COL.ink, 11, [[cx + q + o - 6, cy - 20], [cx + q + o + 7, cy], [cx + q + o - 6, cy + 20]], 0.55);
          line(COL.boostGlow, 6, [[cx + q + o - 6, cy - 20], [cx + q + o + 7, cy], [cx + q + o - 6, cy + 20]]);
        }
        g.restore();
      } else if (t === '^') {
        // 怨念の跳躍陣（ジャンプ台）
        quad(COL.pad, c, c + 1, r, r + 1);
        for (const o of [-20, 0, 20]) {
          line(COL.padGlow, 6.5, [[cx - 15 - o * SH / D, cy + o + 7], [cx - o * SH / D, cy + o - 7], [cx + 15 - o * SH / D, cy + o + 7]]);
        }
      }
    }

    // 奈落の穴
    const pits = f => { for (let r = 3; r >= 0; r--) for (let c = a; c < b; c++) if (cell(c, r) === '_') f(c, r); };
    const dp = 26, sk = dp * SH / D;
    pits((c, r) => quad(COL.pit, c, c + 1.02, r - 0.02, r + 1));
    pits((c, r) => {
      const x0 = X(c, r + 1), x1 = X(c + 1, r + 1), y1 = Y(r + 1);
      if (r === 3 || cell(c, r + 1) !== '_') poly(COL.pitWall, x0, y1, x1 + 0.6, y1, x1 - sk + 0.6, y1 + dp, x0 - sk, y1 + dp);
      if (cell(c - 1, r) !== '_') poly(COL.pitWall, X(c, r), Y(r) + 0.5, x0, y1, x0 + sk, y1, X(c, r) + sk, Y(r) + 0.5);
    });
    // 壁のはみ出しを戻す
    pits((c, r) => { const l = cell(c - 1, r); if (l !== '_') quad(l === 'g' ? COL.slow : l === '>' ? COL.boost : l === '^' ? COL.pad : panel(c - 1, r), c - 0.2, c, r + 0.5, r + 1); });
    // 奈落の血紅警告縁（暗闇でも絶対に見落とさない）
    pits((c, r) => {
      const e = (x0, z0, x1, z1) => {
        line(COL.blood, 4.5, [[X(x0, z0), Y(z0)], [X(x1, z1), Y(z1)]]);
        line('#FF7B8E', 1.5, [[X(x0, z0), Y(z0)], [X(x1, z1), Y(z1)]], 0.7);
      };
      const open = (q, w) => w < 0 || w > 3 || cell(q, w) !== '_';
      if (open(c - 1, r)) e(c, r, c, r + 1);
      if (open(c + 1, r)) e(c + 1, r, c + 1, r + 1);
      if (open(c, r + 1)) e(c, r + 1, c + 1, r + 1);
      if (open(c, r - 1)) e(c, r, c + 1, r);
    });

    // 冥界のゴール線（骨白×血赤の市松）
    quad(COL.bone, course.length, course.length + 1, 0, 4);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) if ((r + c) % 2) quad(COL.blood, course.length + c * 0.5, course.length + c * 0.5 + 0.5, r, r + 1);
  }

  // 下部帯
  function drawBand() {
    g.fillStyle = COL.band; g.fillRect(0, fy, W, H - fy);
    g.fillStyle = COL.bandEdge; g.fillRect(0, fy, W, 4);
    for (let c = Math.floor(cam); c < cam + W / S; c++) if (cell(c, 0) === '_') { g.fillStyle = COL.pit; g.fillRect(X(c, 0), fy, S + 1, 4); }
  }

  // チェックポイント（魂火の燭台）と終点（冥界の門）
  function drawStations() {
    course.stations.concat(course.length).forEach((x, n) => {
      const px = X(x, 4), py = Y(4), goal = n === course.stations.length, passed = s.x >= x;
      if (px < -100 || px > W + 100) return;
      const h = goal ? 108 : 88;
      // 鉄の支柱
      line(COL.ink, 11, [[px, py], [px, py - h]]);
      line('#4F4566', 5, [[px, py], [px, py - h]]);
      if (goal) {
        // 終点のゴシック霊門オブジェ
        const r = 30;
        poly(COL.ink, px - r, py - h + 8, px, py - h - r - 10, px + r, py - h + 8, px, py - h + r + 4);
        line(COL.bone, 3.5, [[px - r, py - h + 8], [px, py - h - r - 10], [px + r, py - h + 8], [px, py - h + r + 4], [px - r, py - h + 8]]);
        const fc = passed ? COL.soul : COL.blood;
        g.globalAlpha = 0.35; disc(fc, px, py - h, r * 0.9); g.globalAlpha = 1;
        disc(fc, px, py - h, 14); disc(COL.white, px, py - h, 6);
      } else {
        // 魂の燭台ランタン
        const fy0 = py - h;
        line(COL.boneShade, 4, [[px - 14, fy0 + 6], [px + 14, fy0 + 6]]);
        poly('#1B152B', px - 13, fy0 + 4, px - 10, fy0 - 20, px, fy0 - 30, px + 10, fy0 - 20, px + 13, fy0 + 4);
        line(COL.boneShade, 2.5, [[px - 13, fy0 + 4], [px - 10, fy0 - 20], [px, fy0 - 30], [px + 10, fy0 - 20], [px + 13, fy0 + 4]]);
        const fl = passed ? COL.soul : '#6A5B8A';
        if (passed) { g.globalAlpha = 0.32; disc(COL.soul, px, fy0 - 9, 24); g.globalAlpha = 1; }
        disc(fl, px, fy0 - 9, passed ? 10 : 6);
        if (passed) disc(COL.white, px, fy0 - 9, 4.5);
      }
    });
  }

  // ハードル（墓標・鉄柵バリケード）：通常／転倒／大鎌で真っ二つに斬断
  function drawHurdle(c, r) {
    const id = c * 4 + r, down = s.hit.includes(id), sliced = s.sliced.includes(id), x = c + 0.5, h = 0.72;
    if (sliced) {
      // 大鎌で斬り伏せられた墓標（真っ二つに分断＋霊光の斬跡）
      quad('#3A314F', x - 0.12, x + 0.25, r + 0.05, r + 0.44);
      quad('#3A314F', x + 0.22, x + 0.62, r + 0.55, r + 0.95);
      line(COL.boneShade, 2.5, [[X(x - 0.12, r + 0.05), Y(r + 0.05)], [X(x + 0.25, r + 0.05), Y(r + 0.05)], [X(x + 0.25, r + 0.44), Y(r + 0.44)], [X(x - 0.12, r + 0.44), Y(r + 0.44)], [X(x - 0.12, r + 0.05), Y(r + 0.05)]]);
      line(COL.boneShade, 2.5, [[X(x + 0.22, r + 0.55), Y(r + 0.55)], [X(x + 0.62, r + 0.55), Y(r + 0.55)], [X(x + 0.62, r + 0.95), Y(r + 0.95)], [X(x + 0.22, r + 0.95), Y(r + 0.95)], [X(x + 0.22, r + 0.55), Y(r + 0.55)]]);
      line(COL.soul, 3, [[X(x - 0.05, r + 0.05), Y(r + 0.05)], [X(x + 0.55, r + 0.95), Y(r + 0.95)]], 0.65);
      return;
    }
    if (down) {
      for (let i = 0; i < 4; i++) quad(i % 2 ? '#4D4266' : COL.bloodDark, x, x + h, r + i / 4, r + (i + 1) / 4);
      line(COL.boneShade, 2.5, [[X(x, r), Y(r)], [X(x + h, r), Y(r)], [X(x + h, r + 1), Y(r + 1)], [X(x, r + 1), Y(r + 1)], [X(x, r), Y(r)]]);
      return;
    }
    // 立っている墓標・茨鉄柵（暗闇でハッキリ見える骨白ハイライト＋血紅の呪印縞）
    const w = 0.17, p = (z, y, o) => [X(x + (o || 0), z), Y(z, y)];
    // 鉄槍の支柱
    for (const z of [r + 0.1, r + 0.5, r + 0.9]) {
      line(COL.bone, 9, [p(z, 0), p(z, h + 0.1)]);
      line(COL.ink, 5, [p(z, 0), p(z, h + 0.1)]);
    }
    // 墓石バー（骨白と血赤の呪詛ストライプ）
    for (let i = 0; i < 4; i++) {
      const z0 = r + i / 4, z1 = r + (i + 1) / 4, col = i % 2 ? COL.bone : COL.blood;
      if (!i) poly(col, ...p(r, 0.28, -w), ...p(r, 0.28, w), ...p(r, h, w), ...p(r, h, -w));
      poly('#1A1426', ...p(z0, 0.28, w), ...p(z1, 0.28, w), ...p(z1, h, w), ...p(z0, h, w));
      poly(col, ...p(z0, h, -w), ...p(z0, h, w), ...p(z1, h, w), ...p(z1, h, -w));
    }
    // 輪郭と上の鉄棘
    line(COL.ink, 4, [p(r, 0.28, -w), p(r, 0.28, w), p(r + 1, 0.28, w), p(r + 1, h, w), p(r + 1, h, -w), p(r, h, -w), p(r, 0.28, -w)]);
    line(COL.bone, 2, [p(r, h, -w), p(r + 1, h, -w)], 0.85);
    // 帯電中は「斬れる！」と直感的にわかる蒼白いターゲット光
    if (s.reap > 0 && Math.abs(c + 0.5 - s.x) < 10 && rowOf(s.z) === r) {
      line(COL.soul, 3, [p(r, h + 0.05, 0), p(r + 1, h + 0.05, 0)], 0.85);
    }
  }

  // ---- 骨ボード（スケボー枠） ----
  function drawBoard(x, y, a, c, outline, ghost) {
    g.save(); g.translate(x, y - 8 * F); g.rotate(a); g.scale(F, F);
    const deck = [[-35, -8], [-25, 0], [24, 0], [36, -9]];
    // 蒼白い霊気アンダードロップ
    if (!ghost) {
      g.globalAlpha = 0.28;
      g.fillStyle = COL.soul;
      g.beginPath(); g.ellipse(0, 4, 34, 6, 0, 0, 7); g.fill();
      g.globalAlpha = 1;
    }
    // 外枠
    if (outline) {
      line(COL.ink, 14, deck);
      disc(COL.ink, -16, 4.5, 8); disc(COL.ink, 16, 4.5, 8);
    }
    // 脊椎・大腿骨デッキ
    line(c, 8.5, deck);
    // 背骨の節（骨らしさのディテール）
    const ribC = ghost ? c : COL.boneShade;
    for (let bx = -18; bx <= 16; bx += 8.5) {
      line(ribC, 2.5, [[bx, -4], [bx, 3.5]]);
    }
    // 後端の骨の関節ノブ
    disc(c, -35, -10, 4); disc(c, -33, -5, 3.5);
    // 先端のミニ頭蓋骨プロウ
    if (outline) disc(COL.ink, 35, -10, 8.5);
    disc(c, 35, -10, 6);
    disc(ghost ? COL.ink : COL.soul, 37, -11, 2.2);   // 光る眼窩
    // 霊魂オーブ車輪（蒼白い光＋骨のハブ）
    const wc = ghost ? c : COL.soul;
    disc(wc, -16, 4.5, 5.5); disc(wc, 16, 4.5, 5.5);
    disc(COL.ink, -16, 4.5, 2.2); disc(COL.ink, 16, 4.5, 2.2);
    g.restore();
  }
  function drawPickup(c, r) {
    if (s.got.includes(c * 4 + r)) return;
    const x = X(c + 0.5, r + 0.5), y = Y(r + 0.5), q = calm.matches ? 0.5 : (clock * 1.2) % 1;
    g.strokeStyle = COL.soul; g.lineWidth = 3; g.globalAlpha = (1 - q) * 0.9;
    g.beginPath(); g.ellipse(x, y, SX + 30 * q, SY + 13 * q, 0, 0, 7); g.stroke();
    g.globalAlpha = 0.75; g.fillStyle = COL.shade;
    g.beginPath(); g.ellipse(x, y, SX, SY - 2, 0, 0, 7); g.fill();
    g.globalAlpha = 1;
    drawBoard(x, y - 10 - (calm.matches ? 0 : Math.abs(Math.sin(clock * 4)) * 8), -0.12, COL.bone, true, false);
  }

  // ---- 魂（人魂オーブ：取得でカウントダウン＆幽霊列車を一時停止） ----
  function drawSoulIcon(x, y, sc, col) {
    g.save(); g.translate(x, y); g.scale(sc, sc);
    // 揺らめく人魂の涙滴シルエット
    const sway = calm.matches ? 0 : Math.sin(clock * 7 + x * 0.05) * 2.5;
    g.fillStyle = col || COL.soul;
    g.beginPath();
    g.moveTo(sway, -18);
    g.quadraticCurveTo(13, -6, 11, 5);
    g.arc(0, 5, 11, 0, Math.PI);
    g.quadraticCurveTo(-13, -6, sway, -18);
    g.closePath();
    g.fill();
    disc(COL.white, 0, 5, 5.2);
    g.restore();
  }
  function drawSoul(c, r) {
    if (s.souls.includes(c * 4 + r)) return;
    const x = X(c + 0.5, r + 0.5), y = Y(r + 0.5);
    const bob = calm.matches ? 0 : Math.sin(clock * 4.5 + c) * 6;
    const pulse = calm.matches ? 0.5 : (clock * 1.1 + c * 0.17) % 1;
    // 床の霊光リングと影
    g.strokeStyle = COL.soul; g.lineWidth = 2.5; g.globalAlpha = (1 - pulse) * 0.75;
    g.beginPath(); g.ellipse(x, y, 18 + 20 * pulse, 7 + 8 * pulse, 0, 0, 7); g.stroke();
    g.globalAlpha = 0.65; g.fillStyle = COL.shade;
    g.beginPath(); g.ellipse(x, y, 16, 7, 0, 0, 7); g.fill();
    // 浮かぶ魂本体
    const sy = y - 30 + bob;
    g.globalAlpha = 0.25; disc(COL.soul, x, sy + 2, 26);
    g.globalAlpha = 0.95; disc(COL.ink, x, sy + 5, 13.5);
    g.globalAlpha = 1;
    drawSoulIcon(x, sy, 1.1, COL.soul);
    if (!calm.matches) {
      const a = clock * 3.8 + c;
      disc(COL.white, x + Math.cos(a) * 18, sy + Math.sin(a) * 10, 2.5);
    }
  }

  // 焦りの汗マーク（かっこ悪い主人公用）
  function sweat(x, y, s0) {
    g.save(); g.translate(x, y); g.scale(s0 || 1, s0 || 1);
    g.fillStyle = '#7CE8FF'; g.strokeStyle = COL.ink; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(0, -7); g.quadraticCurveTo(5, 1, 0, 5); g.quadraticCurveTo(-5, 1, 0, -7); g.closePath();
    g.fill(); g.stroke();
    disc(COL.white, -1, 1, 1.3);
    g.restore();
  }

  // ひじ・ひざの分厚いプロテクター（サポーター）
  function padShell(pt, r, ghost, color) {
    const [x, y] = pt;
    if (ghost) { disc(color, x, y, r); return; }
    // 黒ベルト＋丸っこい硬質プラスチックパッド＋テカリ
    disc(COL.ink, x, y, r + 2.2);
    disc(COL.padStrap, x, y, r + 0.8);
    disc(COL.padGear, x + 1.4, y - 0.5, r * 0.88);
    disc(COL.white, x + 2.4, y - 2.0, r * 0.28);
  }

  // ---- 主人公：かっこ悪い完全防備の脱出者（ヘルメット・ひざ/ひじサポーター・ゴーグル） ----
  // pose: run air glide skate stun fall idle set win lose
  // 姿勢の計算（手足の角度・傾き・腰の高さ・伸縮）。2Dの figure と3Dの stage3d.js が同じものを使う
  function bodyPose(pose, ph, speed, vy, opts) {
    const ghost = !!opts.ghost, swing = opts.swing || 0;
    const wt = opts.winT === undefined ? 1 : opts.winT;

    const u = clamp(speed / 10, 0, 1.5);
    let lean = 0.08 + 0.16 * u, hipY = 30, jumpOff = 0, skateC = -1, flexF = 0, legs, arms;
    const sw = 0.38 + 0.55 * Math.min(u, 1.1);
    const leg = q => { const a = Math.sin(q) * sw + 0.08; return [a, a - 0.32 - Math.max(0, Math.cos(q)) * 1.45 * Math.min(1, u + 0.2)]; };
    // かっこ悪いドタバタ腕振り（肘を曲げてバタバタ走る）
    const arm = q => { const a = -Math.sin(q) * sw * 1.05; return [a, a + 1.75]; };

    if (pose === 'run') {
      legs = [leg(ph), leg(ph + Math.PI)];
      arms = [arm(ph), arm(ph + Math.PI)];
      hipY += Math.abs(Math.cos(ph)) * 3.5;
      if (swing > 0) {
        // 帯電突破時の必死なドタバタ腕振り回し（プロテクタータックル）
        const fl = (1 - clamp(swing / C.SWING_DUR, 0, 1)) * Math.PI * 3;
        arms = [[fl, fl + 0.4], [-fl + 1.4, -fl + 1.8]];
      }
    } else if (pose === 'glide') {
      // 必死に両腕をバタバタさせて空中で踏ん張るかっこ悪い滑空
      const flap = Math.sin(clock * 24) * 0.65;
      legs = [[-0.25 + flap * 0.2, -1.1], [0.25 - flap * 0.2, -0.7]];
      arms = [[1.65 + flap, 2.0 + flap * 1.2], [-1.65 - flap, -2.0 - flap * 1.2]];
      lean = 0.22; hipY = 29;
    } else if (pose === 'air') {
      // 上昇→頂点→下降を滑らかに切り替えるバタ足ジャンプ
      const fl = Math.sin(clock * 16) * 0.18;
      const d = clamp((-vy + 3) / 6, 0, 1);
      legs = [[lerp(0.95, 0.7 + fl, d), lerp(-0.55, -0.2, d)], [lerp(-0.45, -0.5 - fl, d), lerp(-1.35, -1.05, d)]];
      arms = [[lerp(2.25, 1.85 + fl, d), lerp(2.65, 2.35, d)], [lerp(-1.95, -1.75 - fl, d), lerp(-2.35, -2.15, d)]];
      lean = lerp(0.14, 0.04, d);
    } else if (pose === 'brake') {
      // ゴール・時間切れ直後の急ブレーキ踏ん張り（次ポーズへの切り替わり）
      legs = [[0.78, 0.45], [-0.45, -0.75]];
      arms = [[1.5, 2.1], [-1.4, -1.9]];
      lean = -0.32; hipY = 26;
    } else if (pose === 'skate') {
      // スケボー上：両足をデッキに接地させ、膝クッションで程よくリズムよく上下バウンド（60%振幅）
      const b = clock * 9.5;
      const c = (1 - Math.cos(b)) * 0.5;   // 0=伸び、1=膝クッション沈み
      skateC = c;
      const d = clamp(-vy / 14, -0.25, 0.25);
      // 足先をボード上に保ちつつ、膝クッションで程よく上下
      legs = [
        [lerp(0.42, 1.12, c) - d * 0.15, lerp(0.16, -0.36, c)],
        [lerp(-0.28, 0.38, c), lerp(-0.40, -1.16, c)],
      ];
      // 上下リズムに合わせて両腕もノリノリで連動（60%振幅）
      const wave = Math.sin(b * 0.5) * 0.16;
      arms = [
        [lerp(2.35 + wave, 1.21, c) + d, lerp(2.75 + wave, 2.09, c) + d],
        [lerp(-2.15 + wave, -1.07, c) - d, lerp(-2.55 + wave, -0.51, c) - d],
      ];
      lean = lerp(0.10, 0.38, c);
      hipY = 31.0 - 9.0 * c + Math.sin(c * Math.PI) * 1.5;
    } else if (pose === 'win') {
      // ゴール後：かっこ悪く上腕二頭筋をアピール！（ダブルバイセップスでギュッギュッと力こぶ自慢＆プルプル震える）
      const wEff = Math.max(0, wt - 0.09);
      const f = ghost ? 0.8 : Math.pow((1 - Math.cos(wEff * 5.2)) * 0.5, 1.4);   // 0=緩め、1=全力ギュッ！
      flexF = f;
      const trem = ghost ? 0 : Math.sin(clock * 48) * 0.048 * f;
      // ださく仁王立ち＆腰を少し落として胸を反らす
      legs = [[0.46 + f * 0.06, 0.24], [-0.46 - f * 0.06, -0.24]];
      // 両肘を左右に張り、前腕を頭側へギュッと曲げるダブルバイセップス！
      arms = [
        [1.62 + f * 0.22 + trem, -2.42 - f * 0.42 + trem],
        [-1.62 - f * 0.22 - trem, 2.42 + f * 0.42 - trem],
      ];
      lean = -0.14 - f * 0.14;
      hipY = 29.5 - f * 2.0;
    } else if (pose === 'lose') {
      legs = [[0.32, -0.2], [-0.08, -0.3]];
      arms = [[0.45, 0.15], [0.3, 0.08]];
      lean = 0.65; hipY = 29;
    } else if (pose === 'set') {
      // 3, 2, 1 スタンディングスタート！（直立寄りでぎこちなく構えてプルプル震える）
      const pulse = Math.sin(clock * 28) * (countNum === 1 ? 0.035 : 0.015);
      if (countNum >= 3) {
        legs = [[0.38, 0.18], [-0.26, -0.38]];
        arms = [[0.45, 1.55], [-0.45, 0.65]];
        lean = 0.1 + pulse; hipY = 31;
      } else if (countNum === 2) {
        legs = [[0.52, 0.1], [-0.36, -0.58]];
        arms = [[0.85, 2.15], [-0.78, 0.45]];
        lean = 0.26 + pulse; hipY = 29.5;
      } else {
        legs = [[0.62, 0.02], [-0.42, -0.68]];
        arms = [[1.05, 2.35], [-0.95, 0.35]];
        lean = 0.34 + pulse; hipY = 28.5;
      }
    } else if (pose === 'idle') {
      // スタート前のぎこちないラジオ体操風・準備体操アニメ（4種目ループ）
      const cyc = clock % 7.6;
      if (cyc < 2.2) {
        const q = (1 - Math.cos(cyc / 2.2 * Math.PI * 4)) * 0.5;
        legs = [[0.34 + q * 0.68, -0.1 - q * 0.9], [-0.28 - q * 0.5, -0.1 - q * 0.82]];
        arms = [[0.45 + q * 0.5, 0.85 + q * 0.15], [-0.35 - q * 0.2, 0.25]];
        lean = 0.14 + q * 0.36;
        hipY = 30.5 - q * 9;
      } else if (cyc < 4.4) {
        const t = (cyc - 2.2) / 2.2, a = t * Math.PI * 4;
        const stretch = Math.sin(t * Math.PI * 2);
        legs = [[0.3, 0.16], [-0.3, -0.16]];
        arms = [[a, a + 0.3], [-a + 1.0, -a + 1.3]];
        lean = 0.04 + stretch * 0.32;
        hipY = 31;
      } else if (cyc < 6.2) {
        const t = (cyc - 4.4) / 1.8;
        const b = Math.abs(Math.sin(t * Math.PI * 3));
        legs = [[0.88 + b * 0.14, -0.16 - b * 0.22], [-0.68 - b * 0.1, -0.78 - b * 0.08]];
        arms = [[0.5 + b * 0.18, 0.9], [-0.25, 0.45]];
        lean = 0.42 + b * 0.18;
        hipY = 25.5 - b * 2.8;
      } else {
        const t = (cyc - 6.2) / 1.4;
        const b = Math.abs(Math.sin(t * Math.PI * 3));
        jumpOff = b * 13;
        legs = [[0.28 + b * 0.24, -0.12 - b * 0.32], [-0.24 - b * 0.2, -0.22 - b * 0.32]];
        arms = [[0.75 + Math.sin(t * 26) * 0.45, 1.7 + Math.cos(t * 26) * 0.35], [-0.75 - Math.sin(t * 26) * 0.45, -1.5]];
        lean = 0.06;
        hipY = 30.5;
      }
    } else {
      legs = [[1.5, 0], [0.7, -0.9]];
      arms = [[2.4, 2.8], [-2, -1.6]];
      lean = 0.2;
    }

    // ---- 主人公専用：ポーズ間の滑らかな切り替わり補間＋短い予備動作＆伸縮 ----
    let scX = 1, scY = 1, visY = 0, bank = 0;
    if (opts.heroAnim && anim) {
      const rdt = opts.rdt || 0;
      if (act.type) { act.t += rdt; if (act.t >= act.dur) act.type = ''; }
      // 骨格ポーズの高速補間（操作を妨げない ~0.06s のキレのある切り替わり）
      const rate = !anim.init || rdt <= 0 ? 1 : (1 - Math.exp(-rdt * 32));
      anim.init = true;
      anim.lean = lerp(anim.lean, lean, rate);
      anim.hipY = lerp(anim.hipY, hipY, rate);
      for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) {
        anim.legs[k][j] = lerp(anim.legs[k][j], legs[k][j], rate);
        anim.arms[k][j] = lerp(anim.arms[k][j], arms[k][j], rate);
      }
      anim.zTilt = lerp(anim.zTilt, zMove, 1 - Math.exp(-rdt * 18));
      lean = anim.lean; hipY = anim.hipY;
      legs = [[anim.legs[0][0], anim.legs[0][1]], [anim.legs[1][0], anim.legs[1][1]]];
      arms = [[anim.arms[0][0], anim.arms[0][1]], [anim.arms[1][0], anim.arms[1][1]]];
      bank = anim.zTilt * 0.08;

      // スケボー上の膝クッションに連動する弾力スカッシュ＆ストレッチ（60%振幅）
      if (skateC >= 0) {
        const k = skateC - 0.5;
        scX = 1 + k * 0.13;
        scY = 1 - k * 0.12;
      }
      // ゴール後の上腕二頭筋アピール：力むたびに横へムキッと膨らむ
      if (pose === 'win' && !act.type) {
        scX = 1 + flexF * 0.09;
        scY = 1 - flexF * 0.06;
      }

      // 各アクションの短い予備動作（沈み・溜め）＆切り替わり伸縮（スカッシュ＆ストレッチ）
      if (act.type) {
        const at = act.t, ad = act.dur;
        if (act.type === 'jump' || act.type === 'hop' || act.type === 'pad') {
          const ant = act.type === 'pad' ? 0.065 : 0.058;
          if (at < ant) {
            // 短い予備動作：膝をグッと沈み込ませて腕を引く（接地感を保ちつつ溜める）
            const e = Math.sin(at / ant * Math.PI);
            const k0 = act.type === 'pad' ? 1.2 : 1.0;
            hipY -= 8.5 * e * k0; lean += 0.16 * e;
            arms[0][0] -= 0.75 * e; arms[1][0] -= 0.65 * e;
            scX = 1 + 0.22 * e * k0; scY = 1 - 0.20 * e * k0;
            visY = 9 * e * k0;
          } else {
            // 飛び出しの伸び
            const e = Math.sin(clamp((at - ant) / (ad - ant), 0, 1) * Math.PI);
            scX = 1 - 0.15 * e; scY = 1 + 0.19 * e;
          }
        } else if (act.type === 'land') {
          // 着地クッション → 次の走り・ホップへ弾んで切り替わる
          const e = Math.sin(clamp(at / ad, 0, 1) * Math.PI);
          hipY -= 7.5 * e; lean += 0.14 * e;
          arms[0][0] += 0.35 * e; arms[1][0] -= 0.35 * e;
          scX = 1 + 0.21 * e; scY = 1 - 0.19 * e;
        } else if (act.type === 'glideIn') {
          // 滑空の予備動作（一瞬すくめてからバタバタ開く）
          const ant = 0.055;
          if (at < ant) {
            const e = Math.sin(at / ant * Math.PI);
            arms[0][0] *= (1 - 0.55 * e); arms[1][0] *= (1 - 0.55 * e);
            scX = 1 - 0.13 * e; scY = 1 + 0.13 * e;
          } else {
            const e = Math.sin(clamp((at - ant) / (ad - ant), 0, 1) * Math.PI);
            scX = 1 + 0.15 * e; scY = 1 - 0.09 * e;
          }
        } else if (act.type === 'glideOut') {
          // 滑空解除→下降への切り替わり
          const e = Math.sin(clamp(at / ad, 0, 1) * Math.PI);
          scX = 1 - 0.11 * e; scY = 1 + 0.12 * e;
        } else if (act.type === 'board') {
          // 骨ボード乗り込み：グッと沈んで「へいへーい♪」へポップイン！
          const ant = 0.055;
          if (at < ant) {
            const e = Math.sin(at / ant * Math.PI);
            hipY -= 6.5 * e; scX = 1 + 0.18 * e; scY = 1 - 0.16 * e;
          } else {
            const e = Math.sin(clamp((at - ant) / (ad - ant), 0, 1) * Math.PI);
            scX = 1 - 0.10 * e; scY = 1 + 0.14 * e;
          }
        } else if (act.type === 'start') {
          // スタンディングスタートからの蹴り出し沈み→前傾ダッシュ
          const ant = 0.055;
          if (at < ant) {
            const e = Math.sin(at / ant * Math.PI);
            hipY -= 6 * e; scX = 1 + 0.17 * e; scY = 1 - 0.16 * e;
          } else {
            const e = Math.sin(clamp((at - ant) / (ad - ant), 0, 1) * Math.PI);
            lean += 0.24 * e; scX = 1 + 0.12 * e; scY = 1 - 0.09 * e;
          }
        } else if (act.type === 'reap') {
          // 障害物突破タックルの溜め→突撃フォロースルー
          const ant = 0.055;
          if (at < ant) {
            const e = Math.sin(at / ant * Math.PI);
            lean -= 0.22 * e; scX = 1 - 0.14 * e; scY = 1 + 0.13 * e;
          } else {
            const e = Math.sin(clamp((at - ant) / (ad - ant), 0, 1) * Math.PI);
            lean += 0.30 * e; scX = 1 + 0.20 * e; scY = 1 - 0.14 * e;
          }
        } else if (act.type === 'winIn') {
          // ゴール停止→歓喜ジャンプ直前の短い予備しゃがみ
          const e = Math.sin(clamp(at / ad, 0, 1) * Math.PI);
          hipY -= 8.5 * e; scX = 1 + 0.22 * e; scY = 1 - 0.20 * e;
        } else if (act.type === 'hit') {
          const e = Math.sin(clamp(at / ad, 0, 1) * Math.PI);
          scX = 1 - 0.18 * e; scY = 1 + 0.18 * e;
        }
      }
      anim.sx = lerp(anim.sx, scX, 1 - Math.exp(-rdt * 36));
      anim.sy = lerp(anim.sy, scY, 1 - Math.exp(-rdt * 36));
      scX = anim.sx; scY = anim.sy;
    }
    return { lean, hipY, legs, arms, jumpOff, flexF, skateC, scX, scY, visY, bank, tilt: opts.heroAnim && anim ? anim.zTilt : 0 };
  }
  function figure(px, py, pose, ph, speed, vy, color, outline, size, opts) {
    size = size || F;
    opts = opts || {};
    const ghost = !!opts.ghost;
    const reap = opts.reap || 0;
    const swing = opts.swing || 0;
    const glideT = opts.glideT || 0;
    const { lean, hipY, legs, arms, jumpOff, flexF, scX, scY, visY, bank } = bodyPose(pose, ph, speed, vy, opts);
    const limb = (x, y, a, b, l1, l2) => {
      const kx = x + Math.sin(a) * l1, ky = y + Math.cos(a) * l1;
      return [[x, y], [kx, ky], [kx + Math.sin(b) * l2, ky + Math.cos(b) * l2]];
    };

    g.save(); g.translate(px, py - jumpOff * size + visY * size); g.rotate(bank); g.scale(size * scX, size * scY);
    if (pose === 'stun' || pose === 'fall') { g.translate(0, -28); g.rotate(ph); g.translate(0, 28); }

    // ゴール後の上腕二頭筋アピール背後のださい集中線・後光
    if (pose === 'win' && !ghost) {
      const a0 = calm.matches ? 0 : clock * 1.4;
      g.save();
      g.translate(0, -34);
      g.globalAlpha = 0.18 + flexF * 0.14; disc(COL.gold, 0, 0, 44 + flexF * 8);
      for (let i = 0; i < 8; i++) {
        const a = a0 + i * Math.PI / 4;
        line(i % 2 ? COL.gold : COL.soul, 2.2, [[Math.cos(a) * 28, Math.sin(a) * 28], [Math.cos(a) * (46 + flexF * 10), Math.sin(a) * (46 + flexF * 10)]], 0.65);
      }
      g.restore();
    }

    const hx = -2, hy = -hipY;
    const sx = hx + Math.sin(lean) * 25, sy = hy - Math.cos(lean) * 25;
    const head = [sx + Math.sin(lean) * 14 + 2, sy - 13];
    const armBack = limb(sx, sy + 3, arms[1][0], arms[1][1], 13, 12);
    const legBack = limb(hx, hy, legs[1][0], legs[1][1], 16, 17);
    const legFront = limb(hx, hy, legs[0][0], legs[0][1], 16, 17);
    const armFront = limb(sx, sy + 3, arms[0][0], arms[0][1], 13, 12);

    const jerseyC = ghost ? color : COL.jersey;
    const shortsC = ghost ? color : COL.shorts;
    const skinC = ghost ? color : COL.skin;

    // 滑空時のバタバタ風リング＆残量アーク
    if (pose === 'glide' && !ghost) {
      g.save();
      if (glideT > 0) {
        const frac = clamp(glideT / C.GLIDE_MAX, 0, 1);
        g.globalAlpha = 0.9; g.strokeStyle = COL.soul; g.lineWidth = 3.5; g.lineCap = 'round';
        g.beginPath(); g.arc(sx, sy + 4, 36, Math.PI * 0.65, Math.PI * 0.65 + Math.PI * 0.7 * frac); g.stroke();
      }
      g.restore();
    }

    // 帯電中（障害物突破パワー）はサポーター・全身が蒼白オーラでビカビカ光る
    if ((reap > 0 || swing > 0) && !ghost) {
      g.save();
      g.globalAlpha = 0.28 + 0.14 * Math.sin(clock * 22);
      disc(swing > 0 ? COL.blood : COL.soul, (hx + sx) * 0.5, (hy + sy) * 0.5, 29);
      g.restore();
    }

    // ---- 後ろの腕（半袖ジャージ＋素腕＋力こぶ＋ひじサポーター） ----
    if (outline) line(COL.ink, 10.5, armBack);
    line(jerseyC, 7.5, [armBack[0], [(armBack[0][0] + armBack[1][0]) * 0.5, (armBack[0][1] + armBack[1][1]) * 0.5]]);
    line(skinC, 5.5, [[(armBack[0][0] + armBack[1][0]) * 0.5, (armBack[0][1] + armBack[1][1]) * 0.5], armBack[1], armBack[2]]);
    if (pose === 'win' && !ghost) {
      const bx = lerp(armBack[0][0], armBack[1][0], 0.58), by = lerp(armBack[0][1], armBack[1][1], 0.58) - 2.6 - flexF * 1.4;
      const br = 3.2 + flexF * 2.2;
      disc(COL.ink, bx, by, br + 1.8); disc(skinC, bx, by, br); disc(COL.white, bx - 0.8, by - 1.2, br * 0.28);
    }
    padShell(armBack[1], 4.8, ghost, color);   // 後ろひじのサポーター
    if (!ghost) {
      if (pose === 'win') { disc(COL.ink, armBack[2][0], armBack[2][1], 5.4); disc(skinC, armBack[2][0], armBack[2][1], 4.0); }
      else disc(skinC, armBack[2][0], armBack[2][1], 3.3);
    }

    // ---- 後ろの脚（短パン＋ひざサポーター＋長すぎる白ハイソックス＋運動靴） ----
    if (outline) line(COL.ink, 11.5, legBack);
    line(shortsC, 9.5, [legBack[0], [(legBack[0][0] + legBack[1][0]) * 0.55, (legBack[0][1] + legBack[1][1]) * 0.55]]);
    line(skinC, 6.5, [[(legBack[0][0] + legBack[1][0]) * 0.55, (legBack[0][1] + legBack[1][1]) * 0.55], legBack[1]]);
    line(ghost ? color : COL.white, 6.8, [legBack[1], legBack[2]]);   // 上まで引っ張り上げた白ソックス
    padShell(legBack[1], 5.6, ghost, color);   // 後ろひざのサポーター
    if (!ghost) {
      disc(COL.ink, legBack[2][0] + 2, legBack[2][1], 5);
      disc(COL.vermilion, legBack[2][0] + 2.5, legBack[2][1] - 0.5, 3.6);
    }

    // ---- 胴体（ダボッとした体操着ジャージ＋紺の短パン＋ちょっとぽっこり感） ----
    if (outline) line(COL.ink, 21, [[hx, hy + 2], [sx, sy + 1]]);
    line(jerseyC, 15.5, [[hx, hy], [sx, sy + 1]]);
    if (!ghost) {
      // 体操着のダサい2本白ライン＆紺のズボン腰
      line(COL.white, 2.2, [[sx - 4, sy + 4], [hx - 4, hy - 1]]);
      line(COL.white, 2.2, [[sx + 1, sy + 5], [hx + 1, hy]]);
      line(shortsC, 15, [[hx, hy + 1], [hx, hy + 6]]);
      line(COL.white, 2.2, [[hx - 7, hy + 1], [hx + 7, hy + 1]]);
    }

    // ---- 前の脚（短パン＋ひざサポーター＋長すぎる白ハイソックス＋運動靴） ----
    if (outline) line(COL.ink, 11.5, legFront);
    line(shortsC, 9.5, [legFront[0], [(legFront[0][0] + legFront[1][0]) * 0.55, (legFront[0][1] + legFront[1][1]) * 0.55]]);
    line(skinC, 6.5, [[(legFront[0][0] + legFront[1][0]) * 0.55, (legFront[0][1] + legFront[1][1]) * 0.55], legFront[1]]);
    line(ghost ? color : COL.white, 6.8, [legFront[1], legFront[2]]);
    if (!ghost) {
      // ソックスのダサい赤2本ライン
      const mx = (legFront[1][0] + legFront[2][0]) * 0.5, my = (legFront[1][1] + legFront[2][1]) * 0.5;
      line(COL.vermilion, 1.8, [[mx - 3, my], [mx + 3, my]]);
      disc(COL.ink, legFront[2][0] + 2, legFront[2][1], 5.2);
      disc(COL.vermilion, legFront[2][0] + 2.5, legFront[2][1] - 0.5, 3.8);
    }
    padShell(legFront[1], 6.0, ghost, color);  // 前ひざのサポーター（くっきり主張！）

    // ---- 前の腕（半袖ジャージ＋素腕＋力こぶ＋ひじサポーター） ----
    if (outline) line(COL.ink, 10.5, armFront);
    line(jerseyC, 7.5, [armFront[0], [(armFront[0][0] + armFront[1][0]) * 0.5, (armFront[0][1] + armFront[1][1]) * 0.5]]);
    line(skinC, 5.5, [[(armFront[0][0] + armFront[1][0]) * 0.5, (armFront[0][1] + armFront[1][1]) * 0.5], armFront[1], armFront[2]]);
    if (pose === 'win' && !ghost) {
      // 上腕二頭筋の力こぶアピール！（ムキッと膨らんでキラリ）
      const bx = lerp(armFront[0][0], armFront[1][0], 0.58), by = lerp(armFront[0][1], armFront[1][1], 0.58) - 2.6 - flexF * 1.6;
      const br = 3.5 + flexF * 2.5;
      disc(COL.ink, bx, by, br + 1.8); disc(skinC, bx, by, br); disc(COL.white, bx - 0.8, by - 1.3, br * 0.3);
      if (flexF > 0.65) {
        const sr = 5.5 + (flexF - 0.65) * 10;
        poly(COL.gold, bx, by - sr, bx + sr * 0.25, by - sr * 0.25, bx + sr, by, bx + sr * 0.25, by + sr * 0.25,
          bx, by + sr, bx - sr * 0.25, by + sr * 0.25, bx - sr, by, bx - sr * 0.25, by - sr * 0.25);
      }
    }
    padShell(armFront[1], 5.2, ghost, color);  // 前ひじのサポーター（くっきり主張！）
    if (!ghost) {
      if (pose === 'win') { disc(COL.ink, armFront[2][0], armFront[2][1], 5.6); disc(skinC, armFront[2][0], armFront[2][1], 4.2); }
      else disc(skinC, armFront[2][0], armFront[2][1], 3.5);
    }

    // ---- 頭：大きすぎる安全ヘルメット＋分厚いゴーグル＋あご紐＋必死な表情 ----
    const [hx0, hy0] = head;
    // 顔
    if (outline) disc(COL.ink, hx0 + 1, hy0 + 1, 11.5);
    disc(skinC, hx0 + 1, hy0 + 1, 9.2);

    // 大きくて野暮ったい安全ヘルメット（頭よりひと回りデカい黄色のドーム＋ツバ）
    g.save();
    g.fillStyle = ghost ? color : COL.helmet;
    g.strokeStyle = outline ? COL.ink : color;
    g.lineWidth = outline ? 3.4 : 1.5;
    g.beginPath();
    g.arc(hx0, hy0 - 2.5, 13.5, Math.PI * 0.98, -0.05);
    // 前に突き出たダサいツバ
    g.lineTo(hx0 + 17.5, hy0 - 3.5);
    g.lineTo(hx0 + 13, hy0 - 0.5);
    g.lineTo(hx0 - 13.5, hy0 - 1.5);
    g.closePath();
    g.fill(); g.stroke();
    if (!ghost) {
      // ヘルメットの通気穴＆白ストライプ
      line(COL.white, 2.8, [[hx0 - 8, hy0 - 11], [hx0 + 6, hy0 - 11.5]]);
      rr(COL.helmetShade, hx0 - 8, hy0 - 8.5, 6, 3, 1.5);
      rr(COL.helmetShade, hx0 + 1, hy0 - 8.5, 6, 3, 1.5);
      // あご紐（黒のV字ストラップ）
      line(COL.ink, 2.1, [[hx0 - 5, hy0 - 1], [hx0 - 1, hy0 + 10], [hx0 + 4, hy0 + 1]]);
    }
    g.restore();

    // ごついゴーグル（黒い太バンド＋白い厚フレーム＋大きい水色レンズ）
    line(ghost ? color : COL.ink, 4.2, [[hx0 - 12, hy0 + 0.5], [hx0 + 9, hy0 + 0.5]]);
    if (!ghost) {
      g.save();
      // 顔から少し飛び出すごついゴーグル本体
      rr(COL.ink, hx0 + 3.5, hy0 - 4.8, 10.5, 10.2, 4.2);
      rr(COL.white, hx0 + 4.8, hy0 - 3.6, 8.2, 7.8, 3.2);
      rr(reap > 0 ? COL.soul : COL.goggle, hx0 + 6.0, hy0 - 2.4, 5.8, 5.4, 2.2);
      // レンズの反射＋奥に透ける焦った小さな黒目
      disc(COL.ink, hx0 + 9.2, hy0 + 0.3, 1.2);
      line(COL.white, 1.4, [[hx0 + 7.2, hy0 - 1.5], [hx0 + 8.6, hy0 - 0.2]]);
      // 必死・パニック・ノリノリ・大喜びの口元
      if (pose === 'win' || pose === 'skate') {
        // 「へいへーい♪」／大喜びの満面の開口スマイル
        disc(COL.ink, hx0 + 6.5, hy0 + 6.1, 3.2);
        disc(COL.vermilion, hx0 + 6.5, hy0 + 6.3, 2.5);
        line(COL.white, 1.4, [[hx0 + 4.4, hy0 + 4.9], [hx0 + 8.6, hy0 + 4.9]]);
      } else if (pose === 'glide' || pose === 'air' || (pose === 'set' && countNum === 1)) {
        // 「うわぁぁ！」と焦る丸い口
        disc(COL.ink, hx0 + 6.5, hy0 + 6.2, 2.3);
        disc(COL.vermilion, hx0 + 6.5, hy0 + 6.7, 1.3);
      } else {
        line(COL.ink, 1.8, [[hx0 + 4.5, hy0 + 6.4], [hx0 + 8.5, hy0 + 5.8]]);
      }
      // 緊張・パニック・全力力み時の汗マーク（スタンディングスタート「1」、滑空、ゴール力こぶ全力時）
      if ((pose === 'set' && countNum === 1) || pose === 'glide' || (pose === 'win' && flexF > 0.55)) {
        const sb = calm.matches ? 0 : Math.sin(clock * 16) * 2;
        sweat(hx0 - 14, hy0 - 6 + sb, 0.95);
      }
      g.restore();
    }
    g.restore();
    return [px + sx * size * scX, py - jumpOff * size + visY * size + (sy - 2) * size * scY];
  }

  function shadow(x, z, y, a) {
    if (isPit(x, z)) return;
    const q = 1 / (1 + y * 0.35);
    g.globalAlpha = a; g.fillStyle = COL.shade; g.beginPath(); g.ellipse(X(x, z), Y(z), SX * q, SY * q, 0, 0, 7); g.fill(); g.globalAlpha = 1;
  }

  function ghostLook() {
    const p = ghostAt(); if (!p) return null;
    const [x, y, z, st] = p;
    if (X(x, z) < -60 || X(x, z) > W + 60 || y < -0.5) return null;
    const flags = p[4] || 0;
    const up = (flags & 1) && (st < 2 || st === 4);
    const gl = !!(flags & 2) && st === 1;
    const sw = !!(flags & 4);
    const rp = !!(flags & 8);
    const pose = up && st < 2 ? 'skate' : gl ? 'glide' : ['run', 'air', 'stun', 'fall', result && result.time < result.ghost ? 'lose' : 'win'][st];
    return { x, y, z, up, pose, ph: x * 1.55, opts: { ghost: true, swing: sw ? 0.14 : 0, reap: rp ? 1 : 0, glideT: gl ? 0.3 : 0 } };
  }
  function drawGhost() {
    const l = ghostLook(); if (!l) return;
    const { x, y, z, up } = l, gc = mix('#66D6DE', '#B0F7FF', vivid);
    shadow(x, z, y, 0.4);
    g.save(); g.globalAlpha = 0.56;
    if (up) drawBoard(X(x, z), Y(z, y), 0, gc, false, true);
    figure(X(x, z), Y(z, y) - (up ? 14 * F : 0), l.pose, l.ph, 10, 1, gc, false, F, l.opts);
    g.restore();
  }
  let ghostRec = null;
  function ghostAt() {
    if (!ghostRec || !ghostOn || mode === 'ready' || mode === 'count') return null;
    const f = raceT() * 30, i = Math.floor(f), n = ghostRec.length - 1;
    if (i >= n) {
      const p = ghostRec[n], v = Math.max(3, (p[0] - ghostRec[n - 1][0]) * 30), d = Math.max(0.5, course.length + 2.2 - p[0]);
      const q = Math.min((f - n) / 30, 2 * d / v), y = Math.max(0, p[1] - 8 * q), end = q >= 2 * d / v;
      return [p[0] + v * q - v * v / (4 * d) * q * q, y, p[2], end ? 4 : y > 0 ? 1 : 0, p[4]];
    }
    const a = ghostRec[i], b = ghostRec[i + 1], t = f - i;
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), a[3], a[4]];
  }

  const deckTilt = () => s.ground ? 0 : clamp(-s.vy * 0.03, -0.35, 0.25);
  function heroLook() {   // いまの姿勢の名前と位相。復活直後の点滅で見えないときは null
    let pose = 'run', ph = phase;
    if (mode === 'ready') pose = 'idle';
    else if (mode === 'count') pose = 'set';
    else if (s.fall) { pose = 'fall'; ph = -s.y * 0.5; }
    else if (s.stun > 0) { pose = 'stun'; ph = (1 - s.stun / C.STUN) * Math.PI * 2; }
    else if (!s.ground) pose = s.glide ? 'glide' : 'air';
    else if (mode === 'goal') pose = s.vx < 0.4 ? 'win' : 'brake';
    else if (mode === 'fail') pose = s.vx < 0.4 ? 'lose' : 'brake';
    if (s.wait > 0 && Math.floor(clock * 16) % 2) return null;
    if (s.board && (pose === 'run' || pose === 'air' || pose === 'glide')) pose = 'skate';
    return { pose, ph };
  }
  const heroOpts = dt => ({ reap: s.reap, swing: s.swing, glideT: s.glideT, winT, heroAnim: true, rdt: dt / C.PACE });
  // 着地加速タイミングの輪の大きさ（出さないときは 0）
  const hopRing = () => mode === 'run' && !s.board && !s.ground && !s.fall && s.vy < 0 && s.y > 0 && !isPit(s.x, s.z) ? 1 + s.y * 0.9 : 0;

  // stage3d.js に渡す、このコマの様子
  function scene3d(sx, sy, dt) {
    const up = y => rise(y) * 0.72 / rise(0.72);   // 2D版の高さの縮め方に合わせる
    const look = heroLook(), gh = ghostLook(), fade = (x, y, z) => isPit(x, z) ? 0 : 1 / (1 + Math.max(0, y) * 0.35);
    return {
      cam, oy, sx, sy, clock, dt, calm: calm.matches, vivid, hit: s.hit, sliced: s.sliced, souls: s.souls, got: s.got, hops,
      hero: {
        x: s.x, y: up(s.y), z: s.z, row: rowOf(s.z), board: s.board, tilt: deckTilt(), reap: s.reap, swing: s.swing, shade: fade(s.x, s.y, s.z),
        ring: hopRing(), glide: s.glide, look, body: look && bodyPose(look.pose, look.ph, s.vx, s.vy, heroOpts(dt)), shout: mode === 'count' && countNum === 1,
        towel: neck => { towel(neck, look.pose, dt); return scarf; },
      },
      ghost: gh && { x: gh.x, y: up(gh.y), z: gh.z, board: gh.up, tilt: 0, shade: fade(gh.x, gh.y, gh.z), look: gh, body: bodyPose(gh.pose, gh.ph, 10, 1, gh.opts) },
      loose: loose && { x: loose.x, y: up(loose.y), z: loose.z, a: loose.a, t: loose.t },
      reaper: { nose: trainPos(trainClock()), frozen: isFrozen(), t: isFrozen() ? trainClock() : clock },
    };
  }
  // 3Dの主人公に重ねる2Dの印: 滑空の残量と、焦りの汗
  function heroMarks(h) {
    const at = S3.hero; if (!at || !h.look) return;
    const { pose } = h.look, flex = h.body.flexF;
    if (pose === 'glide' && s.glideT > 0) {
      g.globalAlpha = 0.9; g.strokeStyle = COL.soul; g.lineWidth = 3.5 * F; g.lineCap = 'round';
      g.beginPath(); g.arc(at.neck[0], at.neck[1] + 4 * F, 40 * F, Math.PI * 0.65, Math.PI * 0.65 + Math.PI * 0.7 * clamp(s.glideT / C.GLIDE_MAX, 0, 1)); g.stroke(); g.globalAlpha = 1;
    }
    if (h.shout || pose === 'glide' || (pose === 'win' && flex > 0.55)) sweat(at.head[0] - 20 * F, at.head[1] - 8 * F + (calm.matches ? 0 : Math.sin(clock * 16) * 2), 0.95 * F);
  }

  function drawHero(dt) {
    const look = heroLook(); if (!look) return;
    const { pose, ph } = look;
    const px = X(s.x, s.z), py = Y(s.z, s.y) - (s.board ? 14 * F : 0);

    g.save();
    if (s.fall) { g.beginPath(); g.rect(0, 0, W, Y(rowOf(s.z))); g.clip(); }
    shadow(s.x, s.z, Math.max(0, s.y), 0.9);
    // 着地加速タイミングの魔法陣リング
    const q = hopRing();
    if (q) {
      g.strokeStyle = s.glide ? COL.soul : COL.gold; g.lineWidth = 3.5;
      g.beginPath(); g.ellipse(X(s.x, s.z), Y(s.z), SX * q, SY * q, 0, 0, 7); g.stroke();
    }
    // 首に巻いた汗拭きタオル（後ろへパタパタなびく）
    if (scarf.length) {
      line(COL.ink, 13.5, scarf, 0.85);
      line(COL.white, 9.5, scarf, 0.95);
      line(s.reap > 0 ? COL.soul : '#4A90D9', 3, scarf, 0.9);
    }
    const neck = figure(px, py, pose, ph, s.vx, s.vy, COL.jersey, true, F, heroOpts(dt));
    // 首元のタオル結び目
    disc(COL.white, neck[0], neck[1] + 2, 4.2 * F);
    if (s.board) drawBoard(px, py + 14 * F, deckTilt(), COL.bone, true, false);
    g.restore();
    towel(neck, pose, dt);
  }
  // 首のタオルのなびき
  function towel(neck, pose, dt) {
    const n = 9, seg = (5.5 + 4 * vivid) * F;
    if (!scarf.length) for (let i = 0; i < n; i++) scarf.push([neck[0] - i * seg, neck[1]]);
    scarf[0] = neck;
    for (let i = 1; i < n; i++) {
      const p = scarf[i], q = scarf[i - 1], wind = s.vx * 22 + (pose === 'win' ? 60 : pose === 'set' ? 32 : s.glide ? 28 : 14);
      p[0] -= wind * dt;
      p[1] += ((pose === 'win' ? 14 : 58) - s.vx * 5 + Math.sin(clock * 14 - i * 0.9) * (s.vx * 9 + (pose === 'win' ? 34 : 18))) * dt;
      const dx = p[0] - q[0], dy = p[1] - q[1], l = Math.hypot(dx, dy) || 1;
      p[0] = q[0] + dx / l * seg; p[1] = q[1] + dy / l * seg;
    }
  }

  // 下部マップ用：追走する死神ミニアイコン（フード＋骸骨＋大鎌）
  function trainIcon(x, y) {
    // 後ろへなびくマント
    poly('#251B3B', x - 16, y + 6, x - 4, y - 9, x + 6, y - 2, x + 2, y + 8);
    // フードと骸骨
    disc(COL.ink, x, y - 2, 8.5);
    disc(COL.bone, x + 1.5, y - 2, 5);
    disc(isFrozen() ? COL.soul : COL.blood, x + 3.2, y - 2.5, 2);
    // ミニ大鎌
    line(COL.boneShade, 2, [[x - 6, y + 7], [x + 9, y - 10]]);
    g.strokeStyle = isFrozen() ? COL.soul : COL.metal; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(x + 9, y - 10); g.quadraticCurveTo(x + 17, y - 6, x + 14, y + 4); g.stroke();
  }

  function drawMap() {
    const y = fy + Math.min(56, (H - fy) * 0.46), x0 = 50, x1 = W - 50, at = x => lerp(x0, x1, clamp(x / course.length, 0, 1));
    line('#3B3052', 7, [[x0, y], [x1, y]]);
    line(COL.bone, 7, [[x0, y], [at(s.x), y]]);
    course.stations.concat(course.length).forEach((x, i) => {
      const R = i === course.stations.length ? 12 : 8, px = at(x);
      disc(COL.bone, px, y, R); disc(s.x >= x ? COL.soul : COL.band, px, y, R - 3.5);
    });
    const tx = at(trainPos(trainClock()));
    trainIcon(tx, y + 22);
    if (isFrozen()) {
      g.strokeStyle = COL.soul; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(tx, y + 21, 22, 13, 0, 0, 7); g.stroke();
    }
    const gh = ghostAt(); if (gh) { disc('#7CEBF2', at(gh[0]), y, 7); }
    disc(COL.bone, at(s.x), y, 11); disc(s.reap > 0 ? COL.soul : COL.blood, at(s.x), y, 8);
  }

  // ---- 図記号 UI（ゴシック・ダーク調） ----
  function keycap(x, y, w, hot) {
    rr(COL.boneShade, x - w / 2 - 3, y - 20, w + 6, 44, 10);
    rr(hot ? COL.blood : '#1D172E', x - w / 2, y - 17, w, 34, 8);
  }
  function arrow(x, y, a, c) {
    g.save(); g.translate(x, y); g.rotate(a);
    line(c || COL.bone, 4.5, [[-8, 0], [8, 0]]); line(c || COL.bone, 4.5, [[2, -6], [8, 0], [2, 6]]);
    g.restore();
  }
  function jumpArc(x, y) {
    // 跳躍＋滑空の軌跡を示す図記号
    const p = [];
    for (let i = 0; i <= 10; i++) p.push([x - 28 + i * 5.6, y - Math.sin(i / 10 * Math.PI) * 26]);
    line(COL.bone, 4.5, p);
    line(COL.soul, 4, [[x + 16, y - 9], [x + 28, y - 1], [x + 31, y - 14]]);
  }
  function jumpKey(x, y, hot) {
    if (touch) finger(x, y - 12, hot);
    else if (pad.on) { disc(COL.boneShade, x, y, 21); disc(hot ? COL.blood : '#1D172E', x, y, 18); disc(COL.bone, x, y, 6); }
    else { keycap(x, y, 130, hot); line(COL.bone, 4, [[x - 24, y - 1], [x - 24, y + 6], [x + 24, y + 6], [x + 24, y - 1]]); }
  }
  function finger(x, y, hot) {
    disc(COL.boneShade, x, y + 6, hot ? 25 : 21); disc(hot ? COL.blood : '#1D172E', x, y + 6, hot ? 22 : 18);
    rr(COL.ink, x - 11, y - 4, 22, 46, 11); rr(COL.ink, x - 15, y + 20, 38, 32, 12);
    rr(COL.bone, x - 11, y + 24, 30, 24, 8); rr(COL.bone, x - 7, y, 14, 40, 7);
  }
  function retryIcon(x, y, r, c) {
    c = c || COL.bone; g.strokeStyle = c; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r, -0.6, 4.4); g.stroke();
    const ex = x + Math.cos(-0.6) * r, ey = y + Math.sin(-0.6) * r;
    poly(c, ex - 12, ey + 1, ex + 9, ey + 5, ex + 5, ey - 15);
  }
  function crown(x, y, c) { poly(c, x - 15, y + 10, x - 17, y - 9, x - 7, y, x, y - 13, x + 7, y, x + 17, y - 9, x + 15, y + 10); }
  function gear(x, y, c) {
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(c, 6, [[x + Math.cos(a) * 9, y + Math.sin(a) * 9], [x + Math.cos(a) * 13, y + Math.sin(a) * 13]]); }
    g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke();
  }
  function eye(x, y, open, c) {
    g.strokeStyle = c; g.lineWidth = 4.5; g.beginPath(); g.moveTo(x - 24, y); g.quadraticCurveTo(x, y - 27, x + 24, y); g.quadraticCurveTo(x, y + 27, x - 24, y); g.stroke();
    disc(open ? COL.soul : c, x, y, 7);
    if (!open) { line('#1B152C', 13, [[x - 20, y + 18], [x + 20, y - 18]]); line(COL.blood, 5.5, [[x - 20, y + 18], [x + 20, y - 18]]); }
  }
  function trash(x, y, c) {
    line(c, 4.5, [[x - 18, y - 15], [x + 18, y - 15]]); line(c, 4.5, [[x - 6, y - 16], [x - 6, y - 22], [x + 6, y - 22], [x + 6, y - 16]]);
    line(c, 4.5, [[x - 14, y - 14], [x - 11, y + 20], [x + 11, y + 20], [x + 14, y - 14]]);
    for (const o of [-4.5, 4.5]) line(c, 3.5, [[x + o, y - 5], [x + o, y + 11]]);
  }
  function drawMenu() {
    g.globalAlpha = 0.68; g.fillStyle = COL.ink; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    const p = menuBtn(0), has = !!(best && best.rec), sure = armed();
    g.save(); g.translate(W / 2, p.y); g.scale(p.q, p.q);
    rr(COL.boneShade, -185, -90, 370, 180, 28); rr('#140F24', -180, -85, 360, 170, 24);
    for (const i of [0, 1]) {
      const x = i ? 85 : -85, body = i && sure ? COL.blood : '#211938';
      if (!touch && menu.sel === i) rr(COL.soul, x - 81, -71, 162, 142, 22);
      rr(body, x - 75, -65, 150, 130, 16);
      if (i && sure) { trash(x - 28, 2, COL.white); g.fillStyle = COL.white; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 74px ${FONT}`; g.fillText('?', x + 32, 4); continue; }
      if (!i || has) figure(x - 36, 38, 'run', 0.9, 10, 1, i || ghostOn ? COL.soul : '#4E4668', false, 0.95, { ghost: true });
      if (i) trash(has ? x + 34 : x, 2, has ? COL.bone : '#534A6B'); else eye(x + 34, 0, ghostOn, COL.bone);
    }
    g.restore();
  }
  function digits(t, x, y, size, c) {
    g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px ${FONT}`; g.fillText((t / C.PACE).toFixed(2), x, y);
  }

  function drawUI() {
    const top = fy - 4 * D, beat = Math.floor(clock * 2) % 2 === 0;
    const cx = mode === 'goal' || mode === 'fail' ? W - 180 : W / 2;

    // ---- 上部中央：カウントダウン HUD（幽霊列車到着までの残り時間） ----
    {
      const rem = remTime(), frozen = isFrozen(), urgent = !frozen && mode === 'run' && rem < 7;
      const q = touch ? clamp(u * 0.85, 0.9, 1.35) : 1;
      const bw = 178, bh = 46, by = 32 * q;
      g.save(); g.translate(W / 2, by); g.scale(q, q);
      const borderC = frozen ? COL.soul : urgent ? COL.blood : COL.bandEdge;
      if (frozen || freezeFlash > 0.05) {
        g.globalAlpha = 0.25 + freezeFlash * 0.35;
        rr(COL.soul, -bw / 2 - 7, -bh / 2 - 7, bw + 14, bh + 14, 22);
        g.globalAlpha = 1;
      }
      rr(borderC, -bw / 2 - 3, -bh / 2 - 3, bw + 6, bh + 6, 17);
      rr(frozen ? '#102430' : '#140F24', -bw / 2, -bh / 2, bw, bh, 14);
      // 左アイコン（魂オーブ：停止中は蒼白く発光、危機時は血赤）
      drawSoulIcon(-bw / 2 + 27, 2, 0.72, frozen ? COL.soul : urgent ? COL.blood : COL.boneShade);
      // 残り秒数
      const numC = frozen ? COL.soul : urgent ? (beat ? COL.blood : '#FF8596') : COL.bone;
      digits(rem, 16, 1, 31, numC);
      // 魂による一時停止ゲージ（停止中のみ下に表示）
      const fLeft = mode === 'goal' ? Math.max(0, result.freeze - endT) : s.freeze;
      if (frozen && fLeft > 0) {
        const frac = clamp(fLeft / C.SOUL_FREEZE, 0, 1.5);
        const gw = (bw - 24) * Math.min(1, frac);
        rr(COL.ink, -(bw - 20) / 2, bh / 2 + 5, bw - 20, 8, 4);
        rr(COL.soul, -(bw - 24) / 2, bh / 2 + 6.5, gw, 5, 3);
      }
      g.restore();
    }

    if (mode === 'ready' && best) {
      const bx = touch ? W / 2 : W / 2 - 215, by = touch ? 78 : 34;
      crown(bx - 56, by - 1, COL.bone); digits(best.rem, bx + 14, by + 1, 30, COL.bone);
    }
    if (mode === 'ready' && touch) {
      const q = clamp(u, 1, 1.7), y = top - 56 * q, move = Math.sin(clock * 3), up = move > 0.3, dn = move < -0.3;
      for (const side of [0, 1]) {
        g.save(); g.translate(W * (side ? 0.76 : 0.24), y); g.scale(q, q);
        if (side) { jumpArc(0, -21); finger(0, 3, !beat); }
        else { arrow(-62, 0, Math.PI); arrow(-44, -42, -Math.PI / 2, up ? COL.soul : COL.bone); arrow(-44, 42, Math.PI / 2, dn ? COL.soul : COL.bone); finger(0, -14 - move * 22, up || dn); }
        g.restore();
      }
    } else if (mode === 'ready') {
      const x = cx - 100, y = top - 50;
      keycap(x, y - 48, 40); arrow(x, y - 48, -Math.PI / 2);
      keycap(x - 52, y, 40); arrow(x - 52, y, Math.PI);
      keycap(x, y, 40); arrow(x, y, Math.PI / 2);
      keycap(x + 52, y, 40, beat); arrow(x + 52, y, 0);
      jumpArc(x + 210, y - 34); jumpKey(x + 210, y, !beat);
    }
    // ---- スタート 3, 2, 1 カウントダウン & GO! 表示 ----
    if (mode === 'count' && countNum > 0) {
      const sub = (countT % COUNT_STEP) / COUNT_STEP;
      const sc = calm.matches ? 1 : lerp(1.55, 1.0, Math.min(1, sub * 3.5));
      const cy = top + D * 1.15;
      const col = countNum === 1 ? COL.blood : COL.bone;
      const ringC = countNum === 1 ? COL.blood : COL.soul;
      g.save();
      g.translate(W / 2, cy);
      // 鼓動する魔法陣リング
      g.globalAlpha = (1 - sub) * 0.85;
      g.strokeStyle = ringC; g.lineWidth = 6 * (1 - sub) + 2;
      g.beginPath(); g.arc(0, 0, 56 + sub * 52, 0, 7); g.stroke();
      g.globalAlpha = 1;
      g.scale(sc, sc);
      g.font = `700 128px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 14; g.strokeStyle = COL.ink; g.lineJoin = 'round';
      g.strokeText(String(countNum), 0, 0);
      g.fillStyle = col; g.fillText(String(countNum), 0, 0);
      g.restore();
    } else if (goFlash > 0) {
      const p = 1 - goFlash / 0.65;
      const sc = calm.matches ? 1 : lerp(1.35, 1.05, Math.min(1, p * 2.5));
      g.save();
      g.translate(W / 2, top + D * 1.15);
      g.globalAlpha = clamp((1 - p) * 1.4, 0, 1);
      g.scale(sc, sc);
      g.font = `700 112px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 14; g.strokeStyle = COL.ink; g.lineJoin = 'round';
      g.strokeText('GO!', 0, 0);
      g.fillStyle = COL.soul; g.fillText('GO!', 0, 0);
      g.restore();
    }

    if ((mode === 'goal' || mode === 'fail') && endT > 0.3) {
      const goal = mode === 'goal', h = goal ? 156 : 84, over = top - 130 - h, y = over > 100 ? over : top + 2 * D - h / 2;
      rr(COL.boneShade, cx - 165, y - 5, 330, h + 10, 25); rr('#140F24', cx - 160, y, 320, h, 20);
      if (goal) {
        if (result.isBest) { digits(result.rem, cx + 20, y + 50, 72, COL.soul); crown(cx - 108, y + 48, COL.blood); }
        else { digits(result.rem, cx - 52, y + 50, 72, COL.bone); crown(cx + 98, y + 30, COL.boneShade); digits(result.old, cx + 98, y + 62, 30, COL.boneShade); }
      }
      const by = y + h - 42;
      retryIcon(cx - 92, by, 17, COL.bone); jumpKey(cx + 30, by, beat);
    }
    if (paused) {
      const y = top + 2 * D - 50;
      rr(COL.boneShade, cx - 53, y - 3, 106, 106, 26); rr('#140F24', cx - 50, y, 100, 100, 24);
      g.fillStyle = COL.bone; g.fillRect(cx - 24, y + 25, 16, 50); g.fillRect(cx + 8, y + 25, 16, 50);
    }
    // 音・リトライ・オプションアイコン
    const c = COL.bone, mx = 0, my = 0, q = touch ? u : 1;
    if (touch && (mode === 'run' || mode === 'count')) {
      g.save(); g.scale(u, u);
      g.save(); g.translate(W / u - BTN * 1.5, 33); g.scale(0.7, 0.7); retryIcon(0, 0, 17, c); g.restore();
      g.globalAlpha = 0.25;
      if (stick.id !== null) {
        disc(COL.soul, stick.x, stick.y, 48); g.globalAlpha = 0.6;
        g.strokeStyle = COL.bone; g.lineWidth = 3; g.beginPath(); g.arc(stick.x, stick.y, 48, 0, 7); g.stroke(); disc(COL.bone, stick.px, stick.py, 20);
      }
      for (const [x, y] of taps.values()) { g.globalAlpha = 0.25; disc(COL.soul, x, y, 40); g.globalAlpha = 0.6; g.strokeStyle = COL.bone; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 40, 0, 7); g.stroke(); }
      g.restore();
    }
    if (menu) drawMenu();
    if (mode === 'ready') {
      g.save(); g.translate(34 * q, 32 * q); g.scale(q, q);
      if (menu) { line(COL.bone, 6, [[-11, -11], [11, 11]]); line(COL.bone, 6, [[11, -11], [-11, 11]]); } else gear(0, 0, c);
      g.restore();
    }
    g.save(); g.translate(W - 34 * q, 32 * q); g.scale(q, q);
    poly(c, mx - 14, my - 5, mx - 7, my - 5, mx + 1, my - 12, mx + 1, my + 12, mx - 7, my + 5, mx - 14, my + 5);
    if (SND.muted) { line(COL.blood, 3.5, [[mx + 7, my - 5], [mx + 17, my + 5]]); line(COL.blood, 3.5, [[mx + 17, my - 5], [mx + 7, my + 5]]); }
    else { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.arc(mx + 2, my, 8, -0.8, 0.8); g.stroke(); g.beginPath(); g.arc(mx + 2, my, 14, -0.8, 0.8); g.stroke(); }
    g.restore();
  }

  function render(dt) {
    const v = (mode === 'ready' || mode === 'count') ? 0 : s.vx, e = 1 - Math.exp(-dt * 5);
    vivid += (clamp((v - 9.5) / 5, 0, 1) - vivid) * e;
    lead += (clamp((v - 5) / 9, 0, 1) - lead) * (1 - Math.exp(-dt * 2));
    cam = camTarget();
    if (mode === 'goal' || mode === 'fail') { const q = calm.matches ? 1 : clamp(endT / (mode === 'goal' ? 0.9 : 0.7), 0, 1); cam = lerp(cam, course.length - W / S * 0.12, q * q * (3 - 2 * q)); }
    oy = 0; oy = s.fall ? 0 : Math.max(0, 106 - Y(s.z, s.y));
    shake = Math.max(0, shake - dt * 4);
    freezeFlash = Math.max(0, freezeFlash - dt * 2.5);
    goFlash = Math.max(0, goFlash - dt / C.PACE);
    phase += v * dt * 1.55;

    const wob = shake && !calm.matches, qx = wob ? Math.sin(clock * 90) * 7 * shake : 0, qy = wob ? Math.cos(clock * 70) * 5 * shake : 0;
    const d3 = in3d();
    if (d3) g = S3.sky;
    g.setTransform(k, 0, 0, k, qx * k, qy * k);
    drawSky();
    if (d3) {
      const now = scene3d(qx, qy, dt);
      S3.draw(now);
      g = main; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(k, 0, 0, k, qx * k, qy * k);
      heroMarks(now.hero);
    } else { drawTrain(); drawFloor(); drawStations(); }

    // 着地ホップの霊光波紋
    for (const h of hops) {
      h.t += dt; const q = h.t / 0.35; if (q > 1 || d3) continue;
      g.strokeStyle = COL.soul; g.lineWidth = 6 * (1 - q) + 1; g.globalAlpha = 1 - q;
      g.beginPath();
      g.ellipse(X(h.x, h.z), Y(h.z), 26 + (50 + 10 * Math.min(h.n, 8)) * q, 11 + (22 + 4 * Math.min(h.n, 8)) * q, 0, 0, 7);
      g.stroke(); g.globalAlpha = 1;
    }
    hops = hops.filter(h => h.t < 0.35);

    const a = Math.floor(cam) - 3, b = Math.ceil(cam + W / S) + 1, gh = ghostAt(), hr = rowOf(s.z), hc = s.x;
    if (!d3) for (let r = 3; r >= 0; r--) {
      const row = (from, to) => { for (let c = Math.max(a, from); c < Math.min(b, to); c++) { const t = cell(c, r); if (t === 'H') drawHurdle(c, r); else if (t === 'S') drawPickup(c, r); else if (t === 'o') drawSoul(c, r); } };
      if (gh && rowOf(gh[2]) === r) drawGhost();
      if (r === hr) { const m = Math.ceil(hc - 0.5); row(a, m); drawHero(dt); row(m, b); } else row(a, b);
    }

    // 大鎌斬撃の三日月エフェクト
    for (const sl of slashes) {
      sl.t += dt; const q = sl.t / 0.28; if (q > 1) continue;
      const sx = X(sl.x + q * 0.6, sl.z), sy = Y(sl.z, sl.y);
      g.save();
      g.translate(sx, sy);
      g.globalAlpha = 1 - q;
      g.strokeStyle = COL.blood; g.lineWidth = 14 * (1 - q); g.lineCap = 'round';
      g.beginPath(); g.arc(-18, 0, 56 + 18 * q, -1.25, 1.05); g.stroke();
      g.strokeStyle = COL.soul; g.lineWidth = 6 * (1 - q);
      g.beginPath(); g.arc(-14, 0, 54 + 18 * q, -1.2, 1.0); g.stroke();
      g.restore();
    }
    slashes = slashes.filter(sl => sl.t < 0.28);

    // 失った骨ボード
    if (loose) {
      const o = loose; o.t -= dt; o.vy -= 25 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
      if (o.y < 0 && !isPit(o.x, o.z)) { o.y = 0; o.vy = Math.abs(o.vy) * 0.4; }
      if (o.t <= 0 || o.y < 0) loose = null;
      else if (!d3) { g.globalAlpha = Math.min(1, o.t * 3); drawBoard(X(o.x, o.z), Y(o.z, o.y), o.a, COL.bone, true, false); g.globalAlpha = 1; }
    }
    // パーティクル
    for (const p of parts) {
      p.t -= dt; p.vy -= 25 * dt; p.x += p.vx * dt; p.y = Math.max(0, p.y + p.vy * dt);
      if (p.t > 0) disc(p.c, X(p.x, p.z), Y(p.z, p.y), 11 * p.t + 1);
    }
    parts = parts.filter(p => p.t > 0);
    g.setTransform(k, 0, 0, k, 0, 0);
    drawBand(); drawMap(); drawUI();
  }

  let last = 0, acc = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    pollPad();
    if (!paused) {
      clock += dt; acc += dt * C.PACE;
      while (acc >= C.DT) {
        if (mode === 'ready' || mode === 'count') ghostRec = best && best.rec;
        update(); acc -= C.DT;
      }
      SND.music(mode === 'run' ? Math.max(s.vx, 1) : 0);
    }
    render(paused ? 0 : dt * C.PACE);
    requestAnimationFrame(frame);
  }

  resize(); reset(); requestAnimationFrame(frame);
  window.GAME = {
    get state() {
      return {
        mode, count: countNum, winT, paused, touch, ghostOn, menu, armed: !!armed(), hasGhost: !!(best && best.rec), ghostTime: best && best.ghost,
        x: s.x, y: s.y, z: s.z, vx: s.vx, t: s.t, trainT: s.trainT, rem: remTime(), freeze: s.freeze, frozen: isFrozen(),
        souls: s.souls.length, board: s.board, glide: s.glide, glideT: s.glideT, reap: s.reap, swing: s.swing,
        sliced: s.sliced.length, floor: cell(Math.floor(s.x), rowOf(s.z)), best: best && best.rem, result, clock: raceT(),
        ghost: ghostAt(), train: trainPos(trainClock()),
      };
    },
  };
})();
