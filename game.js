// 入力・進行・描画
(function () {
  'use strict';
  const { C, course, cell, rowOf, isPit, newState, step, trainX } = SIM;
  const cv = document.getElementById('c'), g = cv.getContext('2d');

  const COL = {
    ink: '#14181F', white: '#FFFFFF', tile: '#C9D0DA', shade: '#7C8594',
    route: '#1457E0', band: '#0A2A78', pale: '#E3E8EF',
    boost: '#FFC400', slow: '#1E9E57', slowWave: '#BDF0D2', pad: '#E0359A', board: '#7B3FF2',
    pit: '#0B1430', pitWall: '#46557F', hero: '#F0382B',
  };
  const FONT = '"Bahnschrift","DIN Alternate","Helvetica Neue",Arial,sans-serif';
  const D = 77, SH = 24, S = Math.hypot(D, SH), V = 54;   // 1タイルの奥行・ずれ・横・高さ (px)。横の辺と斜めの辺を同じ長さにして正方形に見せる
  const F = 1.3, SX = 31, SY = 13;              // 走者とスケボーの倍率、影の大きさ
  const TOP = 158, STOP = 4;                    // 奥の電車エリアの高さ (px)、ゴール後に流れる距離 (タイル)
  // 記録を全員分リセットしたいときは SAVE の数字を上げる（古い記録は次に開いたとき消える）
  const SAVE = 'run.best.2.', KEY = SAVE + hash(course.rows.join());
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
  let mode, s, rec, tick, endT, press = false, lead, vivid = 0, shake = 0, cam = 0, phase = 0, clock = 0;
  let loose = null, result = null, paused = false, parts = [], hops = [], scarf = [];
  let best = null;   // time: 自己ベスト、rec と ghost: ゴーストの走りとそのタイム（消すと、次の完走が新しいゴーストになる）
  try { best = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (best && best.rec && !best.ghost) best.ghost = best.time;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(best)); } catch (e) {} };
  let ghostOn = true, menu = null;   // menu: 開いているときだけ { sel, armed }
  try { ghostOn = localStorage.getItem('run.ghost') !== '0'; } catch (e) {}

  function reset() {
    mode = 'ready'; s = newState(); rec = []; tick = 0; endT = 0; press = false;
    result = null; loose = null; parts = []; hops = []; scarf = []; lead = 0; shake = 0; cam = camTarget();
  }
  // レースの時計。ゴール後も止めず、後続のゴーストと電車を走らせる
  const raceT = () => mode === 'ready' ? 0 : mode === 'goal' ? result.time + endT : s.t;
  // 電車の先頭。制限時間ちょうどに終点の線へ着き、そこから少し先まで流れて止まる
  const trainPos = t => t <= C.LIMIT ? trainX(t) : course.length + STOP * (1 - Math.exp(-(trainX(1) - trainX(0)) * (t - C.LIMIT) / STOP));
  function finish() {
    mode = 'goal'; endT = 0;
    const old = best ? best.time : null, isBest = old === null || s.finish < old;
    const ghost = best && best.rec ? best.ghost : null, lead = ghost === null || s.finish < ghost;
    result = { time: s.finish, old, isBest, ghost };
    if (isBest || lead) { best = { time: isBest ? s.finish : old, rec: lead ? rec : best.rec, ghost: lead ? s.finish : ghost }; save(); }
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
  const halt = () => { held.clear(); stick.id = null; taps.clear(); if (mode === 'run') paused = true; };
  addEventListener('blur', halt);
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });

  // タッチ: 左半分に置いた指で上下（左へ引くとブレーキ）、右半分でジャンプ。前へは自動で走る
  let touch = matchMedia('(pointer: coarse)').matches;
  const stick = { id: null, x: 0, y: 0, px: 0, py: 0 }, taps = new Map();   // 位置は CSS px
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
    if (mode === 'run' && fromRight < BTN * 2 && y < BTN) return down('R');
    if (mode === 'goal' || mode === 'fail') return down('j');
    const resumed = paused; paused = false;
    if (x < innerWidth / 2 && stick.id === null) { stick.id = e.pointerId; stick.x = stick.px = x; stick.y = stick.py = y; }
    else { taps.set(e.pointerId, [x, y]); if (!resumed) down('j'); }
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerId !== stick.id) return;
    stick.px = e.clientX; stick.py = e.clientY;
    // 中心は指に引きずられる。どこまで動かしても、少し戻すだけで切り返せる
    stick.x = clamp(stick.x, stick.px - REACH, stick.px + REACH);
    stick.y = clamp(stick.y, stick.py - REACH, stick.py + REACH);
  });
  const lift = e => { if (e.pointerId === stick.id) stick.id = null; taps.delete(e.pointerId); };
  addEventListener('pointerup', e => { SND.unlock(); lift(e); });   // スマホは指を離したときに音の許可が下りる
  addEventListener('pointercancel', lift);
  cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false });   // 画面端のスワイプや拡大を防ぐ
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
    } else if (best && best.rec) {   // 1回目で確認、2回目で消す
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
      if (i.dx > 0 || i.dz || i.press) mode = 'run'; else return;
    }
    if (mode === 'goal' || mode === 'fail') {
      const was = raceT(); endT += C.DT;
      if (mode === 'goal') {
        const passed = t => was < t && raceT() >= t;
        if (ghostOn && result.ghost && passed(result.ghost)) SND.play('respawn');
        if (passed(C.LIMIT)) SND.play('station');
        if (!s.ground) s.vx = Math.min(s.vx, 9);
      }
      i = { dx: 0, dz: 0, jump: false, press: false };
      if (s.ground && !s.fall && s.wait <= 0) {   // 流して止まる
        // ゴール後は、線が画面に残る距離で止まる
        const brake = mode === 'goal' ? Math.max(4, s.vx * s.vx / (2 * Math.max(0.5, course.length + STOP - s.x))) : 11;
        s.vx = Math.max(0, s.vx - brake * C.DT); s.x += s.vx * C.DT; s.t += C.DT; s.stun = 0; s.landT += C.DT;
        return;
      }
    }
    const ev = []; step(s, i, ev);
    tick++;
    if (mode === 'run' && s.t * 30 >= rec.length) {   // ゲーム内の1/30秒ごと
      rec.push([+s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2), s.fall ? 3 : s.stun > 0 ? 2 : s.ground ? 0 : 1, s.board ? 1 : 0]);
    }
    for (const e of ev) {
      if (mode !== 'run' && e !== 'land') continue;
      SND.play(e, s.chain);
      if (e === 'hop') hops.push({ x: s.x, z: s.z, t: 0, n: s.chain });
      if (e === 'hit') { shake = 1; burst(8, COL.hero); }
      if (e === 'boost') burst(8, COL.boost);
      if (e === 'board') burst(10, COL.board);
      if (e === 'drop') loose = { x: s.x, y: Math.max(s.y, 0.2), z: s.z, vx: 11, vy: 7, a: 0, va: 9, t: 1.2 };
      if (e === 'ditch') loose = { x: s.x, y: 0, z: s.z, vx: s.vx * 0.7, vy: 0, a: 0, va: 0, t: 1 };
      if (e === 'pad') burst(8, COL.pad);
      if (e === 'fall') shake = 0.5;
      if (e === 'goal') { burst(30, COL.hero); burst(30, COL.boost); finish(); }
    }
    if (s.board && s.ground && s.vx > 3 && tick % 7 === 0 && cell(Math.floor(s.x), rowOf(s.z)) === 'g') {   // 沼のしぶき
      parts.push({ x: s.x - 0.4, y: 0.1, z: s.z, vx: s.vx * 0.3, vy: 3 + Math.random() * 4, t: 0.45, c: COL.slow });
    }
    if (mode === 'run' && trainX(s.t) >= course.length) { mode = 'fail'; endT = 0; SND.play('fail'); }
  }
  function burst(n, c) {
    for (let k = 0; k < n; k++) parts.push({ x: s.x, y: s.y + 0.5, z: s.z, vx: s.vx * 0.5 + (Math.random() - 0.5) * 10, vy: Math.random() * 9, t: 0.6, c });
  }

  // ---- 画面 ----
  let W = 960, H = 540, k = 1, fy = 466, oy = 0, u = 1;   // fy: パネルの手前の端、oy: 高く跳んだとき世界を下げる量
  // u: CSS 1px が仮想画面で何pxか
  function resize() {
    const r = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
    cv.width = w * r; cv.height = h * r; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const flip = W > H !== w > h;
    k = Math.min(w / 960, h / 540); u = 1 / k; W = w / k; H = h / k; k *= r;
    if (touch && flip) halt();   // 持ち替え中は止める
    fy = TOP + 4 * D + (H - 540) / 2;   // 縦に余る画面では、余りを上下に分ける
  }
  addEventListener('resize', resize);
  // 横持ちのタッチでは、左の親指に隠れないよう走者を中央寄りに置く
  const camTarget = () => s.x - W / S * ((touch && W > H ? 0.26 : 0.2) - 0.09 * lead);
  const X = (x, z) => (x - cam) * S + z * SH;
  // 高いところほど詰めて描き、ジャンプ台でも画面に収める
  const rise = y => y > 0 ? y / (1 + y * 0.09) * V : (y || 0) * V;
  const Y = (z, y) => fy + oy - z * D - rise(y);

  function poly(c, ...p) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); }
  const quad = (c, x0, x1, z0, z1) => poly(c, X(x0, z0), Y(z0), X(x1, z0), Y(z0), X(x1, z1), Y(z1), X(x0, z1), Y(z1));
  function line(c, w, pts, a) {
    g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = a === undefined ? 1 : a;
    g.beginPath(); for (const p of pts) g.lineTo(p[0], p[1]); g.stroke(); g.globalAlpha = 1;
  }
  function disc(c, x, y, r) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  function rr(c, x, y, w, h, r) { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }

  function drawSky() {
    g.fillStyle = mix(COL.pale, COL.route, vivid); g.fillRect(0, 0, W, H);
    // 遠景の路線図
    const top = Y(4);
    [[0.10, -124, 11, 620], [0.18, -76, 14, 760], [0.30, -24, 17, 900]].forEach(([par, y, w, per], n) => {
      const off = -((cam * S * par) % per), pts = [];
      for (let x = off - per; x < W + per; x += per) {
        const a = y + top, b = a + (n % 2 ? -26 : 26);
        pts.push([x, a], [x + per * 0.35, a], [x + per * 0.35 + 26, b], [x + per * 0.8, b], [x + per * 0.8 + 26, a]);
      }
      const c = mix('#FFFFFF', '#7FA6F5', vivid * 0.7);
      line(c, w, pts);
      for (let x = off - per; x < W + per; x += per) { disc(c, x + per * 0.2, y + top, w * 1.1); disc(mix(COL.pale, COL.route, vivid), x + per * 0.2, y + top, w * 0.6); }
    });
    // 速度の線
    if (vivid > 0.05 && !calm.matches) for (let n = 0; n < 14; n++) {
      const per = W + 500, len = 60 + 260 * vivid;
      const x = per - ((cam * S * (0.7 + (n % 4) * 0.2) + n * 317) % per) - 300;
      const y = top - 150 + (n * 47) % 140; line('#FFFFFF', 3, [[x, y], [x + len, y]], vivid * 0.5);
    }
  }

  function drawTrain() {
    const t = raceT();
    const nose = trainPos(t), z = 4.15, y0 = Y(z), h = 104;
    line(COL.ink, 4, [[0, y0], [W, y0]], 0.35);
    for (let c = 0; c < 3; c++) {
      const w = 336, x1 = X(nose, z) - c * (w + 10);
      if (x1 < -20 || x1 - w > W + 20) continue;
      g.fillStyle = COL.white; g.strokeStyle = COL.ink; g.lineWidth = 5;
      g.beginPath(); g.roundRect(x1 - w, y0 - h - 8, w, h, c ? 8 : [8, 44, 8, 8]); g.fill(); g.stroke();
      g.fillStyle = COL.ink; g.fillRect(x1 - w, y0 - 40, w, 10);
      for (let i = 0; i < 4; i++) rr(COL.ink, x1 - w + 18 + i * 74, y0 - h + 10, 52, 36, 6);
      if (!c) disc(COL.boost, x1 - 14, y0 - 24, 7);
    }
  }

  function drawFloor() {
    const a = Math.floor(cam) - 3, b = Math.ceil(cam + W / S) + 2;
    quad(COL.white, a, b, 0, 4);
    // 白とグレーの市松
    const panel = (c, r) => (c + r) & 1 ? COL.tile : COL.white;
    for (let r = 0; r < 4; r++) for (let c = a; c < b; c++) if ((c + r) & 1) quad(panel(c, r), c, c + 1, r, r + 1);
    for (let r = 3; r >= 0; r--) for (let c = a; c < b; c++) {
      const t = cell(c, r);
      if (t === '.' || t === 'H' || t === 'S') continue;
      const cx = X(c + 0.5, r + 0.5), cy = Y(r + 0.5);
      if (t === 'g') {
        quad(COL.slow, c, c + 1.02, r, r + 1);
        for (const o of [-24, 0, 24]) {
          const p = []; for (let i = 0; i <= 8; i++) p.push([cx - 27 - o * SH / D + i * 6.75, cy + o + Math.sin(i * 1.57) * 4.5]);
          line(COL.slowWave, 4, p);
        }
      } else if (t === '>') {
        quad(COL.boost, c, c + 1.02, r, r + 1);
        const o = calm.matches ? 0 : (clock * 60) % (S / 2) - S / 4;
        g.save(); g.beginPath(); g.moveTo(X(c, r), Y(r)); g.lineTo(X(c + 1, r), Y(r)); g.lineTo(X(c + 1, r + 1), Y(r + 1)); g.lineTo(X(c, r + 1), Y(r + 1)); g.clip();
        for (const q of [-S / 2, 0, S / 2]) line(COL.ink, 7, [[cx + q + o - 6, cy - 20], [cx + q + o + 7, cy], [cx + q + o - 6, cy + 20]]);
        g.restore();
      } else if (t === '^') {
        quad(COL.pad, c, c + 1, r, r + 1);
        for (const o of [-20, 0, 20]) line(COL.white, 7, [[cx - 15 - o * SH / D, cy + o + 7], [cx - o * SH / D, cy + o - 7], [cx + 15 - o * SH / D, cy + o + 7]]);
      }
    }
    // 穴: 先に全部塗り、あとから奥と左の壁を足す
    const pits = f => { for (let r = 3; r >= 0; r--) for (let c = a; c < b; c++) if (cell(c, r) === '_') f(c, r); };
    const dp = 26, sk = dp * SH / D;
    pits((c, r) => quad(COL.pit, c, c + 1.02, r - 0.02, r + 1));
    pits((c, r) => {
      const x0 = X(c, r + 1), x1 = X(c + 1, r + 1), y1 = Y(r + 1);
      if (r === 3 || cell(c, r + 1) !== '_') poly(COL.pitWall, x0, y1, x1 + 0.6, y1, x1 - sk + 0.6, y1 + dp, x0 - sk, y1 + dp);
      if (cell(c - 1, r) !== '_') poly(COL.pitWall, X(c, r), Y(r) + 0.5, x0, y1, x0 + sk, y1, X(c, r) + sk, Y(r) + 0.5);
    });
    // 壁が隣の床にはみ出した分を戻す
    pits((c, r) => { const l = cell(c - 1, r); if (l !== '_') quad(l === 'g' ? COL.slow : l === '>' ? COL.boost : l === '^' ? COL.pad : panel(c - 1, r), c - 0.2, c, r + 0.5, r + 1); });
    // 穴の縁。ひと目で危険とわかるよう赤で囲む
    pits((c, r) => {
      const e = (x0, z0, x1, z1) => line(COL.hero, 4, [[X(x0, z0), Y(z0)], [X(x1, z1), Y(z1)]]), open = (q, w) => w < 0 || w > 3 || cell(q, w) !== '_';
      if (open(c - 1, r)) e(c, r, c, r + 1);
      if (open(c + 1, r)) e(c + 1, r, c + 1, r + 1);
      if (open(c, r + 1)) e(c, r + 1, c + 1, r + 1);
      if (open(c, r - 1)) e(c, r, c + 1, r);
    });
    // ゴールの線
    quad(COL.white, course.length, course.length + 1, 0, 4);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) if ((r + c) % 2) quad(COL.route, course.length + c * 0.5, course.length + c * 0.5 + 0.5, r, r + 1);
  }

  // 位置情報エリア
  function drawBand() {
    g.fillStyle = COL.band; g.fillRect(0, fy, W, H - fy);
    g.fillStyle = COL.white; g.fillRect(0, fy, W, 5);
    for (let c = Math.floor(cam); c < cam + W / S; c++) if (cell(c, 0) === '_') { g.fillStyle = COL.pit; g.fillRect(X(c, 0), fy, S + 1, 5); }
  }

  function drawStations() {
    course.stations.concat(course.length).forEach((x, n) => {
      const px = X(x, 4), py = Y(4), goal = n === course.stations.length, passed = s.x >= x;
      if (px < -80 || px > W + 80) return;
      const R = goal ? 34 : 22, h = goal ? 98 : 84;
      line(COL.ink, 8, [[px, py], [px, py - h]]);
      disc(COL.ink, px, py - h, R + 5); disc(COL.white, px, py - h, R);
      disc(passed ? COL.hero : COL.ink, px, py - h, R * 0.62); if (!passed || goal) disc(COL.white, px, py - h, R * 0.32);
    });
  }

  function drawHurdle(c, r) {
    const id = c * 4 + r, down = s.hit.includes(id), x = c + 0.5, h = 0.72;
    if (down) {
      for (let i = 0; i < 4; i++) quad(i % 2 ? COL.white : COL.hero, x, x + h, r + i / 4, r + (i + 1) / 4);
      line(COL.ink, 3, [[X(x, r), Y(r)], [X(x + h, r), Y(r)], [X(x + h, r + 1), Y(r + 1)], [X(x, r + 1), Y(r + 1)], [X(x, r), Y(r)]]);
      return;
    }
    // 上の面にも幅を持たせ、真横に近い角度でも縞が見えるようにする
    const w = 0.17, p = (z, y, o) => [X(x + (o || 0), z), Y(z, y)];
    for (const z of [r + .08, r + .92]) line(COL.white, 12, [p(z, 0), p(z, h)]);
    for (const z of [r + .08, r + .92]) line(COL.ink, 6, [p(z, 0), p(z, h)]);
    for (let i = 0; i < 4; i++) {
      const z0 = r + i / 4, z1 = r + (i + 1) / 4, c = i % 2 ? COL.white : COL.hero;
      if (!i) poly(c, ...p(r, .3, -w), ...p(r, .3, w), ...p(r, h, w), ...p(r, h, -w));
      poly(COL.ink, ...p(z0, .3, w), ...p(z1, .3, w), ...p(z1, h, w), ...p(z0, h, w));   // 側面は細いので影にする
      poly(c, ...p(z0, h, -w), ...p(z0, h, w), ...p(z1, h, w), ...p(z1, h, -w));
    }
    line(COL.ink, 4, [p(r, .3, -w), p(r, .3, w), p(r + 1, .3, w), p(r + 1, h, w), p(r + 1, h, -w), p(r, h, -w), p(r, .3, -w)]);
    line(COL.ink, 2.5, [p(r, h, -w), p(r, h, w), p(r, .3, w)]); line(COL.ink, 2.5, [p(r, h, w), p(r + 1, h, w)]);
  }

  // スケボー（真横から）。y は車輪の接地面
  function drawBoard(x, y, a, c, outline) {
    g.save(); g.translate(x, y - 8 * F); g.rotate(a); g.scale(F, F);
    const deck = [[-34, -7], [-25, 0], [25, 0], [34, -7]];
    if (outline) { line(COL.white, 12, deck); disc(COL.white, -15, 4, 8); disc(COL.white, 15, 4, 8); }
    line(c, 7, deck); const w = c === COL.board ? COL.ink : c; disc(w, -15, 4, 4.5); disc(w, 15, 4, 4.5);
    g.restore();
  }
  function drawPickup(c, r) {
    if (s.got.includes(c * 4 + r)) return;
    const x = X(c + 0.5, r + 0.5), y = Y(r + 0.5), q = calm.matches ? 0.5 : (clock * 1.2) % 1;
    g.strokeStyle = COL.board; g.lineWidth = 3; g.globalAlpha = 1 - q; g.beginPath(); g.ellipse(x, y, SX + 28 * q, SY + 12 * q, 0, 0, 7); g.stroke(); g.globalAlpha = 1;
    g.globalAlpha = 0.9; g.fillStyle = COL.shade; g.beginPath(); g.ellipse(x, y, SX, SY - 2, 0, 0, 7); g.fill(); g.globalAlpha = 1;
    drawBoard(x, y - 10 - (calm.matches ? 0 : Math.abs(Math.sin(clock * 4)) * 8), -0.12, COL.board, true);
  }

  // 走者。pose: run air stun fall idle win lose
  function figure(px, py, pose, ph, speed, vy, color, outline, size) {
    size = size || F;
    const limb = (x, y, a, b, l1, l2) => {
      const kx = x + Math.sin(a) * l1, ky = y + Math.cos(a) * l1;
      return [[x, y], [kx, ky], [kx + Math.sin(b) * l2, ky + Math.cos(b) * l2]];
    };
    const u = clamp(speed / 10, 0, 1.5);
    let lean = 0.12 + 0.22 * u, hipY = 31, legs, arms;
    const sw = 0.35 + 0.6 * Math.min(u, 1.1);
    const leg = q => { const a = Math.sin(q) * sw + 0.12; return [a, a - 0.25 - Math.max(0, Math.cos(q)) * 1.5 * Math.min(1, u + .2)]; };
    const arm = q => { const a = -Math.sin(q) * sw * 1.1; return [a, a + 1.5]; };
    if (pose === 'run') { legs = [leg(ph), leg(ph + Math.PI)]; arms = [arm(ph), arm(ph + Math.PI)]; hipY += Math.abs(Math.cos(ph)) * 4; }
    else if (pose === 'air') {
      legs = vy > 0 ? [[1.25, -0.1], [-0.5, -1.4]] : [[0.9, 0.35], [-0.35, -0.8]];
      arms = vy > 0 ? [[2.3, 2.7], [-0.9, 0.2]] : [[1.7, 2.2], [-1.8, -1.2]];
    } else if (pose === 'skate') {
      const w = Math.sin(clock * 7) * 0.12, d = clamp(-vy / 12, -0.4, 0.5);
      legs = [[0.95 - d * 0.3, 0.1], [-0.35, -0.75]]; arms = [[1.5 + w + d, 1.8 + w + d], [-1.5 + w - d, -1.9 + w - d]]; lean = 0.3; hipY = 27;
    } else if (pose === 'win') { const w = Math.sin(clock * 10) * 0.15; legs = [[0.35, 0.2], [-0.35, -0.2]]; arms = [[2 + w, 2.7 + w], [-2 - w, -2.7 - w]]; lean = 0; }
    else if (pose === 'lose') { legs = [[0.35, -0.2], [-0.05, -0.3]]; arms = [[0.5, 0.2], [0.35, 0.1]]; lean = 0.65; hipY = 29; }
    else if (pose === 'idle') { const w = Math.sin(clock * 3) * 0.05; legs = [[0.55, -0.35], [-0.35, -0.7]]; arms = [[-0.6 + w, 0.8], [0.7 + w, 1.9]]; lean = 0.4; hipY = 29; }
    else { legs = [[1.5, 0], [0.7, -0.9]]; arms = [[2.4, 2.8], [-2, -1.6]]; lean = 0.2; }

    g.save(); g.translate(px, py); g.scale(size, size);
    if (pose === 'stun' || pose === 'fall') { g.translate(0, -28); g.rotate(ph); g.translate(0, 28); }
    const hx = -2, hy = -hipY, sx = hx + Math.sin(lean) * 26, sy = hy - Math.cos(lean) * 26;
    const head = [sx + Math.sin(lean) * 15 + 2, sy - 14];
    const L = [limb(sx, sy + 3, arms[1][0], arms[1][1], 13, 13), limb(hx, hy, legs[1][0], legs[1][1], 17, 17),
      [[hx, hy], [sx, sy]], limb(hx, hy, legs[0][0], legs[0][1], 17, 17), limb(sx, sy + 3, arms[0][0], arms[0][1], 13, 13)];
    const w = [7, 9, 14, 9, 7];
    if (outline) { L.forEach((p, i) => line(COL.white, w[i] + 7, p)); disc(COL.white, head[0], head[1], 14.5); }
    L.forEach((p, i) => line(color, w[i], p)); disc(color, head[0], head[1], 11);
    g.restore();
    return [px + sx * size, py + (sy - 2) * size];
  }

  function shadow(x, z, y, a) {
    if (isPit(x, z)) return;
    const q = 1 / (1 + y * 0.35);
    g.globalAlpha = a; g.fillStyle = COL.shade; g.beginPath(); g.ellipse(X(x, z), Y(z), SX * q, SY * q, 0, 0, 7); g.fill(); g.globalAlpha = 1;
  }

  function drawGhost() {
    const p = ghostAt(); if (!p) return;
    const [x, y, z, st] = p;
    if (X(x, z) < -60 || X(x, z) > W + 60 || y < -0.5) return;
    shadow(x, z, y, 0.45);
    g.save(); g.globalAlpha = 1;
    const gc = mix('#8FB2F7', '#BFD3FB', vivid), up = p[4] && (st < 2 || st === 4);
    if (up) drawBoard(X(x, z), Y(z, y), 0, gc, false);
    figure(X(x, z), Y(z, y) - (up ? 14 * F : 0), up && st < 2 ? 'skate' : ['run', 'air', 'stun', 'fall', result && result.time < result.ghost ? 'lose' : 'win'][st], x * 1.55, 10, 1, gc, false);
    g.restore();
  }
  let ghostRec = null;
  function ghostAt() {
    if (!ghostRec || !ghostOn || mode === 'ready') return null;
    const f = raceT() * 30, i = Math.floor(f), n = ghostRec.length - 1;
    if (i >= n) {   // 記録の終わり = ゴール。線の少し先まで流して止まる
      const p = ghostRec[n], v = Math.max(3, (p[0] - ghostRec[n - 1][0]) * 30), d = Math.max(0.5, course.length + 2.2 - p[0]);
      const q = Math.min((f - n) / 30, 2 * d / v), y = Math.max(0, p[1] - 8 * q), end = q >= 2 * d / v;
      return [p[0] + v * q - v * v / (4 * d) * q * q, y, p[2], end ? 4 : y > 0 ? 1 : 0, p[4]];
    }
    const a = ghostRec[i], b = ghostRec[i + 1], t = f - i;
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), a[3], a[4]];
  }

  function drawHero(dt) {
    let pose = 'run', ph = phase;
    if (mode === 'ready') pose = 'idle';
    else if (s.fall) { pose = 'fall'; ph = -s.y * 0.5; }
    else if (s.stun > 0) { pose = 'stun'; ph = (1 - s.stun / C.STUN) * Math.PI * 2; }
    else if (!s.ground) pose = 'air';
    else if (s.vx < 0.4 && mode === 'goal') pose = 'win';
    else if (s.vx < 0.4 && mode === 'fail') pose = 'lose';
    if (s.wait > 0 && Math.floor(clock * 16) % 2) return;
    if (s.board && (pose === 'run' || pose === 'air')) pose = 'skate';
    const px = X(s.x, s.z), py = Y(s.z, s.y) - (s.board ? 14 * F : 0);
    g.save();
    if (s.fall) { g.beginPath(); g.rect(0, 0, W, Y(rowOf(s.z))); g.clip(); }
    shadow(s.x, s.z, Math.max(0, s.y), 0.9);
    if (mode === 'run' && !s.board && !s.ground && !s.fall && s.vy < 0 && s.y > 0 && !isPit(s.x, s.z)) {
      const q = 1 + s.y * 0.9;   // 影に重なった瞬間が着地加速のタイミング
      g.strokeStyle = COL.hero; g.lineWidth = 3.5; g.beginPath(); g.ellipse(X(s.x, s.z), Y(s.z), SX * q, SY * q, 0, 0, 7); g.stroke();
    }
    // マフラーは1コマ前の首の位置から描き、体の後ろに置く
    if (scarf.length) {
      line(COL.white, 16, scarf); line(COL.hero, 10, scarf);
    }
    const neck = figure(px, py, pose, ph, s.vx, s.vy, COL.ink, true);
    disc(COL.hero, neck[0], neck[1], 6.5 * F);
    if (s.board) drawBoard(px, py + 14 * F, s.ground ? 0 : clamp(-s.vy * 0.03, -0.35, 0.25), COL.board, true);
    g.restore();
    const n = 9, seg = (5 + 4 * vivid) * F;
    if (!scarf.length) for (let i = 0; i < n; i++) scarf.push([neck[0] - i * seg, neck[1]]);
    scarf[0] = neck;
    for (let i = 1; i < n; i++) {
      const p = scarf[i], q = scarf[i - 1], wind = s.vx * 22 + 14;
      p[0] -= wind * dt; p[1] += (70 - s.vx * 5 + Math.sin(clock * 14 - i * 0.9) * s.vx * 9) * dt;
      const dx = p[0] - q[0], dy = p[1] - q[1], l = Math.hypot(dx, dy) || 1;
      p[0] = q[0] + dx / l * seg; p[1] = q[1] + dy / l * seg;
    }
  }

  function trainIcon(x, y) { rr(COL.white, x - 15, y - 8, 30, 16, [3, 9, 3, 3]); for (let i = 0; i < 3; i++) { g.fillStyle = COL.band; g.fillRect(x - 11 + i * 8, y - 4, 5, 5); } }

  function drawMap() {
    const y = fy + Math.min(56, (H - fy) * 0.46), x0 = 50, x1 = W - 50, at = x => lerp(x0, x1, clamp(x / course.length, 0, 1));
    line('#5F86DB', 7, [[x0, y], [x1, y]]); line(COL.white, 7, [[x0, y], [at(s.x), y]]);
    course.stations.concat(course.length).forEach((x, i) => {
      const R = i === course.stations.length ? 12 : 8, px = at(x);
      disc(COL.white, px, y, R); disc(s.x >= x ? COL.hero : COL.band, px, y, R - 3.5);
    });
    const t = raceT();
    trainIcon(at(trainPos(t)), y + 22);
    const gh = ghostAt(); if (gh) { disc('#BFD3FB', at(gh[0]), y, 7); }
    disc(COL.white, at(s.x), y, 11); disc(COL.hero, at(s.x), y, 8);
  }

  // ---- 絵文字がわりの図記号 ----
  function keycap(x, y, w, hot) { rr(COL.ink, x - w / 2 - 3, y - 20, w + 6, 44, 10); rr(hot ? COL.boost : COL.white, x - w / 2, y - 17, w, 34, 8); }
  function arrow(x, y, a, c) {
    g.save(); g.translate(x, y); g.rotate(a); line(c || COL.ink, 4.5, [[-8, 0], [8, 0]]); line(c || COL.ink, 4.5, [[2, -6], [8, 0], [2, 6]]); g.restore();
  }
  function jumpArc(x, y) {
    const p = []; for (let i = 0; i <= 10; i++) p.push([x - 26 + i * 5.2, y - Math.sin(i / 10 * Math.PI) * 26]);
    line(COL.ink, 4.5, p); line(COL.ink, 4.5, [[x + 15, y - 7], [x + 26, y], [x + 29, y - 13]]);
  }
  function jumpKey(x, y, hot) {
    if (touch) finger(x, y - 12, hot);
    else if (pad.on) { disc(COL.ink, x, y, 21); disc(hot ? COL.boost : COL.white, x, y, 18); disc(COL.ink, x, y, 6); }
    else { keycap(x, y, 130, hot); line(COL.ink, 4, [[x - 24, y - 1], [x - 24, y + 6], [x + 24, y + 6], [x + 24, y - 1]]); }
  }
  // 指。(x, y) が指先
  function finger(x, y, hot) {
    disc(COL.ink, x, y + 6, hot ? 25 : 21); disc(hot ? COL.boost : COL.white, x, y + 6, hot ? 22 : 18);
    rr(COL.ink, x - 11, y - 4, 22, 46, 11); rr(COL.ink, x - 15, y + 20, 38, 32, 12);
    rr(COL.white, x - 11, y + 24, 30, 24, 8); rr(COL.white, x - 7, y, 14, 40, 7);
  }
  function retryIcon(x, y, r, c) {
    c = c || COL.ink; g.strokeStyle = c; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r, -0.6, 4.4); g.stroke();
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
    disc(c, x, y, 7);
    if (!open) { line(COL.white, 13, [[x - 20, y + 18], [x + 20, y - 18]]); line(COL.hero, 5.5, [[x - 20, y + 18], [x + 20, y - 18]]); }
  }
  function trash(x, y, c) {
    line(c, 4.5, [[x - 18, y - 15], [x + 18, y - 15]]); line(c, 4.5, [[x - 6, y - 16], [x - 6, y - 22], [x + 6, y - 22], [x + 6, y - 16]]);
    line(c, 4.5, [[x - 14, y - 14], [x - 11, y + 20], [x + 11, y + 20], [x + 14, y - 14]]);
    for (const o of [-4.5, 4.5]) line(c, 3.5, [[x + o, y - 5], [x + o, y + 11]]);
  }
  function drawMenu() {
    g.globalAlpha = 0.55; g.fillStyle = COL.ink; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    const p = menuBtn(0), has = !!(best && best.rec), sure = armed();
    g.save(); g.translate(W / 2, p.y); g.scale(p.q, p.q);
    rr(COL.ink, -185, -90, 370, 180, 28); rr(COL.white, -180, -85, 360, 170, 24);
    for (const i of [0, 1]) {
      const x = i ? 85 : -85, body = i && sure ? COL.hero : COL.pale;
      if (!touch && menu.sel === i) rr(COL.boost, x - 81, -71, 162, 142, 22);
      rr(body, x - 75, -65, 150, 130, 16);
      if (i && sure) { trash(x - 28, 2, COL.white); g.fillStyle = COL.white; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 74px ${FONT}`; g.fillText('?', x + 32, 4); continue; }
      if (!i || has) figure(x - 36, 38, 'run', 0.9, 10, 1, i || ghostOn ? '#6E97F2' : '#C6D0E2', false, 1);
      if (i) trash(has ? x + 34 : x, 2, has ? COL.ink : '#B4BDCA'); else eye(x + 34, 0, ghostOn, COL.ink);
    }
    g.restore();
  }
  function digits(t, x, y, size, c) {
    g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px ${FONT}`; g.fillText((t / C.PACE).toFixed(2), x, y);   // 実際の秒で出す
  }

  function drawUI() {
    const top = fy - 4 * D, beat = Math.floor(clock * 2) % 2 === 0;
    const cx = mode === 'goal' || mode === 'fail' ? W - 180 : W / 2;   // ゴールの線・ゴースト・電車を隠さない
    if (mode === 'ready' && best) { const x = touch ? cx : cx - 280; crown(x - 62, top - 108, COL.ink); digits(best.time, x + 14, top - 106, 36, COL.ink); }
    if (mode === 'ready' && touch) {   // 左右それぞれの側に、その側の操作を出す
      const q = clamp(u, 1, 1.7), y = top - 56 * q, move = Math.sin(clock * 3), up = move > 0.3, dn = move < -0.3;
      for (const side of [0, 1]) {
        g.save(); g.translate(W * (side ? 0.76 : 0.24), y); g.scale(q, q);
        if (side) { jumpArc(0, -21); finger(0, 3, !beat); }
        else { arrow(-62, 0, Math.PI); arrow(-44, -42, -Math.PI / 2, up ? COL.route : COL.ink); arrow(-44, 42, Math.PI / 2, dn ? COL.route : COL.ink); finger(0, -14 - move * 22, up || dn); }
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
    if ((mode === 'goal' || mode === 'fail') && endT > 0.3) {
      const goal = mode === 'goal', h = goal ? 156 : 84, over = top - 130 - h, y = over > 100 ? over : top + 2 * D - h / 2;   // 縦長の画面では電車の上、横長ではパネルの右側
      rr(COL.ink, cx - 165, y - 5, 330, h + 10, 25); rr(COL.white, cx - 160, y, 320, h, 20);
      if (goal) {
        if (result.isBest) { digits(result.time, cx + 20, y + 50, 72, COL.hero); crown(cx - 108, y + 48, COL.hero); }
        else { digits(result.time, cx - 52, y + 50, 72, COL.ink); crown(cx + 98, y + 30, COL.ink); digits(result.old, cx + 98, y + 62, 30, COL.ink); }
      }
      const by = y + h - 42;
      retryIcon(cx - 92, by, 17); jumpKey(cx + 30, by, beat);
    }
    if (paused) { const y = top + 2 * D - 50; rr(COL.ink, cx - 50, y, 100, 100, 24); g.fillStyle = COL.white; g.fillRect(cx - 24, y + 25, 16, 50); g.fillRect(cx + 8, y + 25, 16, 50); }
    // 音
    const c = vivid > 0.5 || menu ? COL.white : COL.ink, mx = 0, my = 0, q = touch ? u : 1;
    if (touch && mode === 'run') {
      g.save(); g.scale(u, u);
      g.save(); g.translate(W / u - BTN * 1.5, 33); g.scale(0.7, 0.7); retryIcon(0, 0, 17, c); g.restore();
      // 触れている指のまわり
      g.globalAlpha = 0.3;
      if (stick.id !== null) {
        disc(COL.white, stick.x, stick.y, 48); g.globalAlpha = 0.55;
        g.strokeStyle = COL.ink; g.lineWidth = 3; g.beginPath(); g.arc(stick.x, stick.y, 48, 0, 7); g.stroke(); disc(COL.ink, stick.px, stick.py, 20);
      }
      for (const [x, y] of taps.values()) { g.globalAlpha = 0.3; disc(COL.white, x, y, 40); g.globalAlpha = 0.55; g.strokeStyle = COL.ink; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 40, 0, 7); g.stroke(); }
      g.restore();
    }
    if (menu) drawMenu();
    if (mode === 'ready') {   // 左上: オプションを開く／閉じる
      g.save(); g.translate(34 * q, 32 * q); g.scale(q, q);
      if (menu) { line(COL.white, 6, [[-11, -11], [11, 11]]); line(COL.white, 6, [[11, -11], [-11, 11]]); } else gear(0, 0, c);
      g.restore();
    }
    g.save(); g.translate(W - 34 * q, 32 * q); g.scale(q, q);
    poly(c, mx - 14, my - 5, mx - 7, my - 5, mx + 1, my - 12, mx + 1, my + 12, mx - 7, my + 5, mx - 14, my + 5);
    if (SND.muted) { line(c, 3, [[mx + 7, my - 5], [mx + 17, my + 5]]); line(c, 3, [[mx + 17, my - 5], [mx + 7, my + 5]]); }
    else { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.arc(mx + 2, my, 8, -0.8, 0.8); g.stroke(); g.beginPath(); g.arc(mx + 2, my, 14, -0.8, 0.8); g.stroke(); }
    g.restore();
  }

  function render(dt) {
    const v = mode === 'ready' ? 0 : s.vx, e = 1 - Math.exp(-dt * 5);
    vivid += (clamp((v - 9.5) / 5, 0, 1) - vivid) * e;
    lead += (clamp((v - 5) / 9, 0, 1) - lead) * (1 - Math.exp(-dt * 2));
    cam = camTarget();
    if (mode === 'goal' || mode === 'fail') { const q = calm.matches ? 1 : clamp(endT / (mode === 'goal' ? 0.9 : 0.7), 0, 1); cam = lerp(cam, course.length - W / S * 0.12, q * q * (3 - 2 * q)); }
    oy = 0; oy = s.fall ? 0 : Math.max(0, 106 - Y(s.z, s.y));   // 頭が画面の上に出る分だけ下げる
    shake = Math.max(0, shake - dt * 4);
    phase += v * dt * 1.55;

    g.setTransform(k, 0, 0, k, 0, 0);
    if (shake && !calm.matches) g.translate(Math.sin(clock * 90) * 7 * shake, Math.cos(clock * 70) * 5 * shake);
    drawSky(); drawTrain(); drawFloor(); drawStations();

    for (const h of hops) {
      h.t += dt; const q = h.t / 0.35; if (q > 1) continue;
      g.strokeStyle = COL.hero; g.lineWidth = 6 * (1 - q) + 1; g.beginPath();
      g.ellipse(X(h.x, h.z), Y(h.z), 26 + (50 + 10 * Math.min(h.n, 8)) * q, 11 + (22 + 4 * Math.min(h.n, 8)) * q, 0, 0, 7); g.stroke();
    }
    hops = hops.filter(h => h.t < 0.35);

    const a = Math.floor(cam) - 3, b = Math.ceil(cam + W / S) + 1, gh = ghostAt(), hr = rowOf(s.z), hc = s.x;
    for (let r = 3; r >= 0; r--) {
      const row = (from, to) => { for (let c = Math.max(a, from); c < Math.min(b, to); c++) { const t = cell(c, r); if (t === 'H') drawHurdle(c, r); else if (t === 'S') drawPickup(c, r); } };
      if (gh && rowOf(gh[2]) === r) drawGhost();
      if (r === hr) { const m = Math.ceil(hc - 0.5); row(a, m); drawHero(dt); row(m, b); } else row(a, b);
    }
    if (loose) {   // 失ったスケボーは前へ飛んでいく
      const o = loose; o.t -= dt; o.vy -= 25 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
      if (o.y < 0 && !isPit(o.x, o.z)) { o.y = 0; o.vy = Math.abs(o.vy) * 0.4; }
      if (o.t <= 0 || o.y < 0) loose = null;
      else { g.globalAlpha = Math.min(1, o.t * 3); drawBoard(X(o.x, o.z), Y(o.z, o.y), o.a, COL.board, true); g.globalAlpha = 1; }
    }
    for (const p of parts) {
      p.t -= dt; p.vy -= 25 * dt; p.x += p.vx * dt; p.y = Math.max(0, p.y + p.vy * dt);
      if (p.t > 0) disc(p.c, X(p.x, p.z), Y(p.z, p.y), 12 * p.t + 1);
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
        if (mode === 'ready') ghostRec = best && best.rec;   // 記録更新中に入れ替わらないよう出走時に固定
        update(); acc -= C.DT;
      }
      SND.music(mode === 'run' ? Math.max(s.vx, 1) : 0);
    }
    render(paused ? 0 : dt * C.PACE);
    requestAnimationFrame(frame);
  }

  resize(); reset(); requestAnimationFrame(frame);
  window.GAME = { get state() { return { mode, paused, touch, ghostOn, menu, armed: !!armed(), hasGhost: !!(best && best.rec), ghostTime: best && best.ghost, x: s.x, y: s.y, z: s.z, vx: s.vx, t: s.t, board: s.board, floor: cell(Math.floor(s.x), rowOf(s.z)), best: best && best.time, result, clock: raceT(), ghost: ghostAt(), train: trainPos(raceT()) }; } };
})();
