// 導入: 深夜のオフィスで居眠り → 題名 → 目を開けると地獄のマップ
(function (RUN) {
  'use strict';
  const G = RUN.G, V = RUN.V, { COL, INTRO, clamp, lerp, calm, g, poly, line, disc, rr, S3, in3d, bodyPose } = RUN;

  const TITLE = '帰りたい', MINCHO = '"Yu Mincho","Hiragino Mincho ProN","Noto Serif JP","Noto Serif CJK JP",serif';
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
  function room(x0, x1, y0, y1) {
    g.fillStyle = '#171C2E'; g.fillRect(x0, y0, x1 - x0, FLOOR - 70 - y0);
    g.fillStyle = '#10131F'; g.fillRect(x0, FLOOR - 70, x1 - x0, y1 - FLOOR + 70);
    // 窓の外の夜の街。月は、このあと地獄で見るものと同じ
    for (let k = Math.floor(x0 / 250); k * 250 < x1; k++) {
      const x = k * 250 + 12;
      g.save(); g.beginPath(); g.rect(x, -205, 226, 205); g.clip();
      g.fillStyle = '#0B1024'; g.fillRect(x, -205, 226, 205);
      if (k === -1) { g.globalAlpha = 0.15; disc(COL.moon, x + 60, -150, 34); g.globalAlpha = 0.9; disc(COL.moon, x + 60, -150, 20); g.globalAlpha = 1; }
      for (let b = 0; b < 4; b++) {
        const n = (k + 9) * 4 + b, top = -40 - (n * 47) % 90, bx = x + b * 58 - 4;
        g.fillStyle = n % 2 ? '#141B34' : '#182040'; g.fillRect(bx, top, 60, 240);
        for (let i = 0; i < 12; i++) { g.fillStyle = LIT.has((n * 7 + i * 5) % 67) ? '#FFD890' : '#1F294C'; g.fillRect(bx + 9 + i % 3 * 16, top + 12 + Math.floor(i / 3) * 20, 9, 10); }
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
    g.fillStyle = '#FF5A4E'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 34px "Courier New",monospace'; g.fillText('23:48', 271, -155);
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
  function deskFront(t) {
    poly('#3D3650', -40, DESK, 330, DESK, 330, DESK + 13, -40, DESK + 13);
    g.fillStyle = '#2A2539'; g.fillRect(-28, DESK + 13, 346, FLOOR - DESK - 13);
    for (const y of [0, 1]) { rr('#342E46', 196, DESK + 26 + y * 58, 108, 48, 4); rr('#59516E', 234, DESK + 44 + y * 58, 32, 6, 3); }
    // 積み上がった書類
    for (let i = 0; i < 13; i++) rr(i % 2 ? '#C9C6D2' : '#E6E3EA', 240 + (i * 37) % 9, DESK - 16 - i * 8, 78, 7, 1);
  }
  function monitor(t) {
    poly('#1A1E2C', 128, 24, 178, 10, 214, 24, 164, 40); line('#1A1E2C', 11, [[172, 24], [172, -10]]);
    poly('#12151F', 128, -140, 216, -122, 226, -124, 226, 6, 216, 10, 128, -18);
    const w = calm.matches ? 1 : 0.96 + 0.04 * Math.sin(t * 21);
    g.globalAlpha = w; poly('#CFE8FF', 134, -132, 210, -116, 210, 2, 134, -22); g.globalAlpha = 1;
    // 終わらない表
    for (let i = 0; i < 8; i++) { const y = -120 + i * 12.5; for (let c = 0; c < 3; c++) line(i ? '#8FAACB' : '#4A79B8', i ? 3 : 5, [[140 + c * 24, y + c * 4.4 + i * 0.2], [140 + c * 24 + 8 + (i * 5 + c * 7) % 9, y + c * 4.4 + 2.4 + i * 0.2]]); }
  }

  // 主人公。キーを打つ → うとうとする → 机に突っ伏す
  const rig = { w: {} };
  function sleeper(t, dt) {
    const still = calm.matches, nod = still ? 0 : ease(t, 0.7, 1.15) - ease(t, 1.2, 1.32), down = still ? 1 : ease(t, 1.5, 2.15);
    const type = still ? 0 : (1 - ease(t, 0.6, 0.9)) * (1 - down), k = i => Math.sin(t * 26 + i * 2) * 0.05 * type, breath = Math.sin(t * 2.4) * 0.015;
    const pose = {
      ...bodyPose('set', 0, 0, 0, { who: G.who }), open: [[0.1, -0.15], [0.1, -0.15], [0.12, 0.05], [0.12, 0.05]], roll: 0.1 * down, bank: 0, scX: 1, scY: 1,
      lean: 0.22 + 0.1 * nod + 0.62 * down + breath, nod: 0.12 + 0.42 * nod + 0.5 * down,
      legs: [[1.5, 0.05], [1.42, -0.08]], arms: [[lerp(0.6, 1.25, down), 1.5 + k(0)], [lerp(0.66, 1.3, down), 1.54 + k(1)]],
    };
    const { cv, w, h, BOX } = S3.portraits([{ who: G.who, look: { pose: 'set', ph: 0 }, seated: true, rig, body: pose, tie: knot => [...Array(9).keys()].map(i => [knot[0] + i * 0.4, knot[1] + i * 3]) }], ZOOM * V.k * zoom(), t, dt);
    g.drawImage(cv, 0, 0, w, h, SEAT - BOX.W / 2 * ZOOM, FLOOR - 14 - BOX.FOOT * ZOOM, BOX.W * ZOOM, BOX.H * ZOOM);
  }
  const SEAT = -92, zoom = () => V.H > V.W ? 1.3 : 1;
  function office(t, dt) {
    const q = zoom(), cx = V.W / 2, cy = V.H / 2 + 20;
    g.save(); g.translate(cx, cy); g.scale(q, q);
    const x0 = -cx / q, x1 = (V.W - cx) / q, y0 = -cy / q, y1 = (V.H - cy) / q;
    room(x0, x1, y0, y1); chair(SEAT); deskTop(); monitor(t); can(64, 22, 1); can(92, 10, 0.94); can(46, 4, 0.9);
    sleeper(t, dt); deskFront(t);
    // 明かりはパソコンの画面だけ
    const dark = g.createRadialGradient(120, -60, 60, 60, -20, 470);
    dark.addColorStop(0, 'rgba(6,8,20,0)'); dark.addColorStop(0.45, 'rgba(6,8,20,0.42)'); dark.addColorStop(1, 'rgba(6,8,20,0.86)');
    g.fillStyle = dark; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    const glow = g.createRadialGradient(150, -66, 10, 120, -50, 300);
    glow.addColorStop(0, 'rgba(150,200,255,0.34)'); glow.addColorStop(1, 'rgba(150,200,255,0)');
    g.fillStyle = glow; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.restore();
  }

  // ---- 題名。心の中でつぶやくように、1文字ずつ浮かぶ ----
  function title(t) {
    const size = V.H > V.W ? 176 : 104, step = size * 1.24, n = TITLE.length, out = 1 - ease(t, INTRO.TITLE - 0.35, INTRO.TITLE);
    g.fillStyle = COL.white; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `500 ${size}px ${MINCHO}`;
    [...TITLE].forEach((c, i) => { g.globalAlpha = ease(t, 0.1 + i * 0.16, 0.55 + i * 0.16) * out; g.fillText(c, V.W / 2 + (i - (n - 1) / 2) * step, V.H / 2); });
    g.globalAlpha = 1;
  }

  function drawIntro(dt) {
    const t = G.intro.t;
    if (t >= INTRO.OFFICE) { fill(COL.ink, 1); return title(t - INTRO.OFFICE); }
    if (!in3d()) return fill(COL.ink, 1);
    office(t, dt);
    lids(calm.matches ? 1 - ease(t, 2.2, 2.6) : 1 - 0.42 * ease(t, 0.75, 1.15) + 0.42 * ease(t, 1.2, 1.35) - ease(t, 1.6, 2.5));   // うとうとして、はっとして、眠りに落ちる
    if (t < 0.4) fill(COL.ink, 1 - t / 0.4);
  }
  // マップの上に重ねる、開いていくまぶた。w: 目を覚ましてからの時間
  const drawWake = w => lids(calm.matches ? ease(w, 0, INTRO.WAKE) : 0.4 * ease(w, 0, 0.32) - 0.36 * ease(w, 0.36, 0.5) + 0.96 * ease(w, 0.54, INTRO.WAKE));

  Object.assign(RUN, { drawIntro, drawWake });
})(window.RUN);
