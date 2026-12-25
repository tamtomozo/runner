// 導入: 深夜のオフィスで居眠り → 題名 → 目を開けると地獄のマップ
// 結末: 朝のオフィスで目を覚ます → 画面を消して出ていく → 最後の言葉
(function (RUN) {
  'use strict';
  const G = RUN.G, V = RUN.V, { COL, INTRO, ENDING, clamp, lerp, mix, calm, g, poly, line, disc, rr, S3, in3d, bodyPose } = RUN;

  const TITLE = '帰りたい', LAST = '帰ろう', MINCHO = '"Yu Mincho","Hiragino Mincho ProN","Noto Serif JP","Noto Serif CJK JP",serif';
  const ease = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const fill = (c, a) => { g.globalAlpha = a; g.fillStyle = c; g.fillRect(0, 0, V.W, V.H); g.globalAlpha = 1; };

  // ---- まぶた。open: 0 = 閉じている、1 = 開ききっている ----
  function lids(open) {
    if (open >= 1) return;
    if (calm.matches || open <= 0) return fill(COL.ink, 1 - clamp(open, 0, 1));   // 動きを減らす設定では、ただの明暗にする
    const y = V.H / 2, h = open * open * V.H * 2.2;
    g.fillStyle = COL.ink; g.beginPath(); g.rect(0, 0, V.W, V.H);
    g.moveTo(-0.3 * V.W, y); g.quadraticCurveTo(V.W / 2, y - h, 1.3 * V.W, y); g.quadraticCurveTo(V.W / 2, y + h, -0.3 * V.W, y);
    g.fill('evenodd');
  }

  // ---- オフィス。原点は画面の中央で、床は y = FLOOR ----
  const FLOOR = 190, DESK = 42, ZOOM = 4.2;   // 床、机の上面の手前の縁、主人公の大きさ（コースの何倍か）
  const LIT = new Set([3, 17, 29, 44, 58]);   // まだ明かりのついている、向かいのビルの窓
  // dawn: 夜 0 → 朝 1、clock: 壁の時計
  function room(x0, x1, y0, y1, dawn, clock) {
    g.fillStyle = mix('#171C2E', '#4A4A66', dawn); g.fillRect(x0, y0, x1 - x0, FLOOR - 70 - y0);
    g.fillStyle = mix('#10131F', '#34313F', dawn); g.fillRect(x0, FLOOR - 70, x1 - x0, y1 - FLOOR + 70);
    // 窓の外の夜の街。月は、このあと地獄で見るものと同じ
    for (let k = Math.floor(x0 / 250); k * 250 < x1; k++) {
      const x = k * 250 + 12;
      g.save(); g.beginPath(); g.rect(x, -205, 226, 205); g.clip();
      const sky = g.createLinearGradient(0, -205, 0, 0); sky.addColorStop(0, mix('#0B1024', '#5F7FB8', dawn)); sky.addColorStop(1, mix('#0B1024', '#FFB777', dawn));
      g.fillStyle = sky; g.fillRect(x, -205, 226, 205);
      if (k === -1) { g.globalAlpha = 0.15 * (1 - dawn); disc(COL.moon, x + 60, -150, 34); g.globalAlpha = 0.9 * (1 - dawn); disc(COL.moon, x + 60, -150, 20); g.globalAlpha = 1; }
      if (k === 0 && dawn) { const y = lerp(10, -92, dawn); g.globalAlpha = 0.3 * dawn; disc('#FFE2A8', x + 60, y, 46); g.globalAlpha = dawn; disc('#FFF1CF', x + 60, y, 26); g.globalAlpha = 1; }
      for (let b = 0; b < 4; b++) {
        const n = (k + 9) * 4 + b, top = -40 - (n * 47) % 90, bx = x + b * 58 - 4;
        g.fillStyle = mix(n % 2 ? '#141B34' : '#182040', n % 2 ? '#5A5478' : '#675C80', dawn); g.fillRect(bx, top, 60, 240);
        for (let i = 0; i < 12; i++) { g.fillStyle = mix(LIT.has((n * 7 + i * 5) % 67) ? '#FFD890' : '#1F294C', i % 4 ? '#7A6E92' : '#FFD2A0', dawn); g.fillRect(bx + 9 + i % 3 * 16, top + 12 + Math.floor(i / 3) * 20, 9, 10); }
      }
      g.restore();
      line('#2A314A', 6, [[x, -205], [x + 226, -205], [x + 226, 0], [x, 0], [x, -205]]);
    }
    // だれもいない、ほかの机
    for (const x of [-420, -255, 300, 465]) {
      g.fillStyle = '#0D101B'; g.fillRect(x - 62, 62, 124, 9); g.fillRect(x - 56, 70, 8, 66); g.fillRect(x + 48, 70, 8, 66);
      rr('#0D101B', x - 30, 14, 60, 40, 4); g.fillRect(x - 4, 52, 8, 12);
    }
    // 壁の時計
    rr('#0A0C15', 212, -182, 118, 50, 8);
    g.fillStyle = '#FF5A4E'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 34px "Courier New",monospace'; g.fillText(clock, 271, -155);
  }
  function chair(x) {
    line('#272D42', 9, [[x + 4, FLOOR - 125], [x + 4, FLOOR - 30]]);
    line('#272D42', 8, [[x - 40, FLOOR - 16], [x + 4, FLOOR - 32], [x + 48, FLOOR - 16]]);
    for (const a of [-40, 48]) disc('#0B0D16', x + a, FLOOR - 11, 7);
    line('#2C334C', 10, [[x - 30, FLOOR - 104], [x - 62, FLOOR - 112], [x - 72, FLOOR - 190]]);
    rr('#465073', x - 58, FLOOR - 116, 122, 17, 8);
    line('#465073', 21, [[x - 70, FLOOR - 165], [x - 80, FLOOR - 270]]);
  }
  const OX = 26, OY = -58;   // 机の奥行きの向き
  function deskTop() { poly('#5A5068', -40, DESK, -40 + OX, DESK + OY, 330 + OX, DESK + OY, 330, DESK); }
  function can(x, y, s) { rr('#C9D0E0', x - 9 * s, y - 34 * s, 18 * s, 34 * s, 3); rr(COL.gold, x - 10 * s, y - 30 * s, 20 * s, 26 * s, 2); rr('#1C2C6E', x - 10 * s, y - 25 * s, 20 * s, 16 * s, 0); }
  function deskFront() {
    poly('#3D3650', -40, DESK, 330, DESK, 330, DESK + 13, -40, DESK + 13);
    g.fillStyle = '#2A2539'; g.fillRect(-28, DESK + 13, 346, FLOOR - DESK - 13);
    for (const y of [0, 1]) { rr('#342E46', 196, DESK + 26 + y * 58, 108, 48, 4); rr('#59516E', 234, DESK + 44 + y * 58, 32, 6, 3); }
    // 積み上がった書類
    for (let i = 0; i < 13; i++) rr(i % 2 ? '#C9C6D2' : '#E6E3EA', 240 + (i * 37) % 9, DESK - 16 - i * 8, 78, 7, 1);
  }
  function monitor(t, on) {
    poly('#1A1E2C', 128, 24, 178, 10, 214, 24, 164, 40); line('#1A1E2C', 11, [[172, 24], [172, -10]]);
    poly('#12151F', 128, -140, 216, -122, 226, -124, 226, 6, 216, 10, 128, -18);
    if (!on) return poly('#1D2436', 134, -132, 210, -116, 210, 2, 134, -22);
    const w = calm.matches ? 1 : 0.96 + 0.04 * Math.sin(t * 21);
    g.globalAlpha = w; poly('#CFE8FF', 134, -132, 210, -116, 210, 2, 134, -22); g.globalAlpha = 1;
    // 終わらない表
    for (let i = 0; i < 8; i++) { const y = -120 + i * 12.5; for (let c = 0; c < 3; c++) line(i ? '#8FAACB' : '#4A79B8', i ? 3 : 5, [[140 + c * 24, y + c * 4.4 + i * 0.2], [140 + c * 24 + 8 + (i * 5 + c * 7) % 9, y + c * 4.4 + 2.4 + i * 0.2]]); }
  }

  // ---- 主人公。x は足元の位置。seated: 机に向かっている（カバンを持たない）、flip: 左を向く ----
  const rig = { w: {} }, SEAT = -92, zoom = () => V.H > V.W ? 1.3 : 1;
  const sit = o => ({ ...bodyPose('set', 0, 0, 0, { who: G.who }), open: [[0.1, -0.15], [0.1, -0.15], [0.12, 0.05], [0.12, 0.05]], roll: 0, bank: 0, scX: 1, scY: 1, ...o });
  function person(look, body, seated, x, y, flip, t, dt) {
    const drape = knot => [...Array(9).keys()].map(i => [knot[0] + i * 0.4, knot[1] + i * (seated ? 3 : 5)]);
    const { cv, w, h, BOX } = S3.portraits([{ who: G.who, look, seated, rig, body, tie: drape }], ZOOM * V.k * zoom(), t, dt);
    g.save(); g.translate(x, y); g.scale(flip ? -ZOOM : ZOOM, ZOOM); g.drawImage(cv, 0, 0, w, h, -BOX.W / 2, -BOX.FOOT, BOX.W, BOX.H); g.restore();
  }
  const SET = { pose: 'set', ph: 0 }, seatY = FLOOR - 14;
  // キーを打つ → うとうとする → 机に突っ伏す
  function sleeper(t, dt) {
    const still = calm.matches, nod = still ? 0 : ease(t, 0.7, 1.15) - ease(t, 1.2, 1.32), down = still ? 1 : ease(t, 1.5, 2.15);
    const type = still ? 0 : (1 - ease(t, 0.6, 0.9)) * (1 - down), k = i => Math.sin(t * 26 + i * 2) * 0.05 * type, breath = Math.sin(t * 2.4) * 0.015;
    person(SET, sit({
      roll: 0.1 * down, lean: 0.22 + 0.1 * nod + 0.62 * down + breath, nod: 0.12 + 0.42 * nod + 0.5 * down,
      legs: [[1.5, 0.05], [1.42, -0.08]], arms: [[lerp(0.6, 1.25, down), 1.5 + k(0)], [lerp(0.66, 1.3, down), 1.54 + k(1)]],
    }), true, SEAT, seatY, false, t, dt);
  }
  // 突っ伏している → はっと起きる → 手を伸ばして画面を消す → 立つ
  const RISE = { UP: 1.7, OFF: 3.5, STAND: 4.0, WALK: 4.7, GONE: 6.6 };
  function riser(t, dt) {
    const s = calm.matches, step = (a, b) => s ? +(t >= a) : ease(t, a, b);
    const up = step(RISE.UP, RISE.UP + 0.28), start = s ? 0 : up * (1 - ease(t, RISE.UP + 0.3, RISE.UP + 0.9)), reach = step(RISE.OFF - 0.4, RISE.OFF) - step(RISE.OFF + 0.1, RISE.OFF + 0.4), stand = step(RISE.STAND, RISE.WALK - 0.1);
    const breath = s ? 0 : Math.sin(t * 2.4) * 0.015, mid = (a, b, c) => lerp(lerp(a, b, up), c, stand);
    person(SET, sit({
      roll: 0.1 * (1 - up), lean: mid(0.84, 0.16, 0.04) - 0.2 * start + 0.16 * reach + breath, nod: mid(0.62, 0, -0.08) - 0.12 * start,
      legs: [[lerp(1.5, 0.12, stand), 0.05 * (1 - stand)], [lerp(1.42, -0.06, stand), -0.08]],
      arms: [[mid(1.25, 0.6, 0.1) + 0.75 * reach, mid(1.5, 1.4, 0.15) + 0.2 * reach], [mid(1.3, 0.66, 0.02), mid(1.54, 1.45, 0.1)]],
    }), true, SEAT, seatY, false, t, dt);
  }
  // カバンを持ち、背筋を伸ばして左へ歩いて出ていく
  function leaver(t, dt) {
    const x = lerp(SEAT - 20, -V.W / 2 / zoom() - 260, (t - RISE.WALK) / (RISE.GONE - RISE.WALK)), ph = -x / 150 * Math.PI;
    person({ pose: 'run', ph }, { ...bodyPose('run', ph, 3.5, 0, { who: G.who }), lean: 0.06, nod: -0.05, roll: 0, bank: 0 }, false, x, FLOOR + 16, true, t, dt);
  }

  // o: { t, dawn, clock, on: 画面がついているか, seat: 机に向かう主人公を描く, front: 手前を歩く主人公を描く, far: カメラを引く割合 }
  function office(o) {
    const q = zoom() * (1 - (o.far || 0)), cx = V.W / 2, cy = V.H / 2 + 20;
    g.save(); g.translate(cx, cy); g.scale(q, q);
    const x0 = -cx / q, x1 = (V.W - cx) / q, y0 = -cy / q, y1 = (V.H - cy) / q, night = 1 - 0.8 * o.dawn;
    room(x0, x1, y0, y1, o.dawn, o.clock); chair(SEAT); deskTop(); monitor(o.t, o.on); can(64, 22, 1); can(92, 10, 0.94); can(46, 4, 0.9);
    if (o.seat) o.seat();
    deskFront();
    if (o.front) o.front();
    // 夜の明かりはパソコンの画面だけ。朝は窓からの光で全体が見えてくる
    const dark = g.createRadialGradient(120, -60, 60, 60, -20, 470);
    dark.addColorStop(0, 'rgba(6,8,20,0)'); dark.addColorStop(0.45, `rgba(6,8,20,${0.42 * night})`); dark.addColorStop(1, `rgba(6,8,20,${0.86 * night})`);
    g.fillStyle = dark; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (o.on) {
      const glow = g.createRadialGradient(150, -66, 10, 120, -50, 300);
      glow.addColorStop(0, `rgba(150,200,255,${0.34 * night})`); glow.addColorStop(1, 'rgba(150,200,255,0)');
      g.fillStyle = glow; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    if (o.dawn) { g.fillStyle = `rgba(255,170,90,${0.14 * o.dawn})`; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
    g.restore();
  }

  // ---- 題名。心の中でつぶやくように、1文字ずつ浮かぶ ----
  function words(text, t, long) {
    const size = V.H > V.W ? 176 : 104, step = size * 1.24, n = text.length, out = 1 - ease(t, long - 0.35, long);
    g.fillStyle = COL.white; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `500 ${size}px ${MINCHO}`;
    [...text].forEach((c, i) => { g.globalAlpha = ease(t, 0.1 + i * 0.16, 0.55 + i * 0.16) * out; g.fillText(c, V.W / 2 + (i - (n - 1) / 2) * step, V.H / 2); });
    g.globalAlpha = 1;
  }

  function drawIntro(dt) {
    const t = G.intro.t;
    if (t >= INTRO.OFFICE) { fill(COL.ink, 1); return words(TITLE, t - INTRO.OFFICE, INTRO.TITLE); }
    if (!in3d()) return fill(COL.ink, 1);
    office({ t, dawn: 0, clock: '23:48', on: true, seat: () => sleeper(t, dt) });
    lids(calm.matches ? 1 - ease(t, 2.2, 2.6) : 1 - 0.42 * ease(t, 0.75, 1.15) + 0.42 * ease(t, 1.2, 1.35) - ease(t, 1.6, 2.5));   // うとうとして、はっとして、眠りに落ちる
    if (t < 0.4) fill(COL.ink, 1 - t / 0.4);
  }
  // マップの上に重ねる、開いていくまぶた。w: 目を覚ましてからの時間
  const drawWake = w => lids(calm.matches ? ease(w, 0, INTRO.WAKE) : 0.4 * ease(w, 0, 0.32) - 0.36 * ease(w, 0.36, 0.5) + 0.96 * ease(w, 0.54, INTRO.WAKE));

  function drawEnding(dt) {
    const t = G.ending.t, u = t - ENDING.OFFICE;
    if (u < 0) {
      const dawn = 0.25 + 0.75 * ease(t, 1.2, 5.5), gone = t >= RISE.GONE || calm.matches && t >= RISE.WALK;
      office({ t, dawn, far: 0.1 * ease(t, RISE.STAND - 0.3, RISE.WALK), clock: '05:12', on: t < RISE.OFF, seat: t < RISE.WALK && (() => riser(t, dt)), front: t >= RISE.WALK && !gone && (() => leaver(t, dt)) });
      lids(calm.matches ? ease(t, 0, 1) : 0.4 * ease(t, 0.2, 0.6) - 0.36 * ease(t, 0.66, 0.82) + 0.96 * ease(t, 0.88, 1.5));
    }
    // 朝焼けの空に、最後の言葉
    const show = ease(t, ENDING.OFFICE - 0.6, ENDING.OFFICE); if (!show) return;
    const sky = g.createLinearGradient(0, 0, 0, V.H); sky.addColorStop(0, '#2C4373'); sky.addColorStop(0.55, '#B5728A'); sky.addColorStop(1, '#FFB36B');
    fill(sky, show);
    if (u >= 0) { words(LAST, u - 0.2, ENDING.TITLE - 0.4); fill(COL.ink, ease(u, ENDING.TITLE - 0.5, ENDING.TITLE)); }   // 暗転して、マップへ
  }

  Object.assign(RUN, { drawIntro, drawEnding, drawWake });
})(window.RUN);
