// ステージを選ぶマップと、結果の札
(function (RUN) {
  'use strict';
  const { course, stages } = SIM;
  const G = RUN.G, V = RUN.V, {
    CAST, COL, FONT, D, SHOW, clamp, lerp, calm, g, poly, line, disc, rr, figure, crown, digits, retryIcon, mapIcon, jumpKey, keycap, arrow, lock,
  } = RUN;

  const numeral = (n, x, y, size, c) => { g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px ${FONT}`; g.fillText(n + 1, x, y); };
  const oval = (c, x, y, rx, ry) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };

  // ---- 配置。主人公が立つ所を島の中心にする。縦長の画面では下から上へ、ほかは左から右へ ----
  const WIDE = [[0.18, 0.6], [0.5, 0.42], [0.82, 0.58]], TALL = [[0.3, 0.74], [0.7, 0.51], [0.32, 0.28]];
  const tall = () => V.H > V.W, size = () => tall() ? 1.75 : clamp(Math.min(V.u, V.W / 960), 1, 1.25);
  const spot = n => { const p = (tall() ? TALL : WIDE)[n]; return [p[0] * V.W, p[1] * V.H]; };
  const islandBox = n => { const [x, y] = spot(n), q = size(); return { x, y: y - 5 * q, w: 250 * q, h: 230 * q }; };
  // 島から島への、たわんだ橋の上の点。p: ステージの番号（小数なら橋の途中）
  function way(p) {
    const i = clamp(Math.floor(p), 0, stages.length - 2), t = p - i, a = spot(i), b = spot(i + 1), sag = 46 * size() * 4 * t * (1 - t);
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + sag];
  }

  // ---- 島。shut なら、霧の中の影だけにする ----
  function island(n, x, y, q, shut) {
    const c = (a, b) => shut ? b || '#1D1730' : a, t = calm.matches ? 0 : G.clock, bob = calm.matches ? 0 : Math.sin(G.clock * 0.9 + n * 2) * 3;
    g.save(); g.translate(x, y + bob); g.scale(q, q);
    poly(c('#1B1530', '#15102A'), -118, -4, -92, 34, -64, 46, -38, 88, -14, 116, 10, 90, 34, 78, 58, 44, 92, 32, 118, -4);
    poly(c('#28203F', '#181230'), -118, -4, -92, 34, -64, 46, -38, 88, -30, 30, 20, 26, 118, -4);
    oval(c('#4A3F66', '#221A3A'), 0, -4, 119, 35); oval(c('#352C4C', '#1B1531'), 0, -6, 114, 31);
    if (n === 0) {   // 墓標と、血の沼
      oval(c(COL.slow), 62, 4, 38, 12);
      if (!shut) line(COL.slowWave, 3, [...Array(9).keys()].map(i => [36 + i * 6.5, 4 + Math.sin(i * 1.5 + t * 2.5) * 3]));
      for (const [a, b, s] of [[-84, -14, 0.8], [-56, -24, 1.05], [48, -22, 0.9]]) {
        g.save(); g.translate(a, b); g.scale(s, s);
        g.fillStyle = c('#8C82A3'); g.beginPath(); g.moveTo(-14, 6); g.lineTo(-14, -22); g.arc(0, -22, 14, Math.PI, 0); g.lineTo(14, 6); g.fill();
        if (!shut) { line('#3A304F', 4, [[0, -29], [0, -6]]); line('#3A304F', 4, [[-7, -21], [7, -21]]); }
        g.restore();
      }
    } else if (n === 1) {   // 底なしの穴と、ジャンプ台
      oval(c(COL.blood), -66, -2, 40, 14); oval(c(COL.pit, '#0C0818'), -66, 0, 36, 11);
      poly(c(COL.pad), 40, 6, 52, -14, 92, -14, 80, 6);
      if (!shut) for (const k of [0, 1]) { const o = (t * 0.9 + k * 0.5) % 1; g.globalAlpha = 1 - o; g.strokeStyle = COL.padGlow; g.lineWidth = 3.5; g.beginPath(); g.ellipse(66, -6 - o * 46, 22, 7, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
      line(c('#5B4B75'), 6, [[-34, -22], [-30, -58], [-46, -80]]); line(c('#5B4B75'), 4, [[-31, -52], [-14, -72]]);
    } else {   // 大聖堂と、冥界の門
      const w = c('#3D3357');
      poly(w, -78, -14, -78, -78, -65, -112, -52, -78, -52, -14); poly(w, 52, -14, 52, -78, 65, -112, 78, -78, 78, -14);
      poly(w, -52, -16, -52, -62, 0, -100, 52, -62, 52, -16);
      if (!shut) {
        for (const a of [-65, 65]) disc('#FF9A3C', a, -66, 5);
        g.fillStyle = COL.ink; g.beginPath(); g.moveTo(-25, -14); g.lineTo(-25, -46); g.arc(0, -46, 25, Math.PI, 0); g.lineTo(25, -14); g.fill();
        g.globalAlpha = 0.75 + 0.2 * Math.sin(t * 3); g.fillStyle = COL.soul; g.beginPath(); g.moveTo(-18, -14); g.lineTo(-18, -46); g.arc(0, -46, 18, Math.PI, 0); g.lineTo(18, -14); g.fill(); g.globalAlpha = 1;
      }
    }
    if (shut) for (const [a, b, r] of [[-50, -8, 74], [44, -24, 80], [0, 26, 92]]) { g.globalAlpha = 0.3; oval('#4A3F70', a + Math.sin(t * 0.7 + r) * 10, b, r, 19); g.globalAlpha = 1; }
    g.restore();
  }
  // 島の下の札: 番号と自己ベスト。選んでいる島は赤く、出発の矢印が付く
  function plate(n, x, y, q, shut, lift) {
    const here = n === G.stage && G.map.show === null, best = G.bests[n], beat = calm.matches ? 0 : Math.sin(G.clock * 5) * 0.025;
    g.save(); g.translate(x, y + 74 * q); g.scale(q * (here ? 1.06 + beat : 1), q * (here ? 1.06 + beat : 1));
    if (here) rr(COL.soul, -91, -33, 182, 66, 21);
    rr(here ? COL.ink : COL.bandEdge, -86, -28, 172, 56, 17); rr(shut ? '#120E1F' : here ? COL.blood : '#2A2046', -82, -24, 164, 48, 14);
    if (shut) lock(0, -1, 0.95, lift ? COL.gold : '#6A5C8A', lift);
    else {
      numeral(n, best ? -65 : here ? -20 : 0, 1, 38, COL.white);
      if (best) { g.save(); g.translate(-37, 0); g.scale(0.58, 0.58); crown(0, 0, COL.gold); g.restore(); digits(stages[n].limit - best.rem, 10, 1, 24, COL.bone); }
      if (here) arrow(best ? 62 : 26, 0, 0, COL.white);
    }
    g.restore();
  }
  function bridge(i, grow, q) {
    const at = t => way(i + t), edge = 0.17, end = lerp(edge, 1 - edge, grow), pts = (a, b) => [...Array(17).keys()].map(k => at(lerp(a, b, k / 16)));
    g.setLineDash([2, 17 * q]); line('#3F3560', 7 * q, pts(edge, 1 - edge)); g.setLineDash([]);
    if (grow <= 0) return;
    line(COL.ink, 17 * q, pts(edge, end)); line('#6B5F86', 12 * q, pts(edge, end));
    for (let t = edge; t <= end; t += 0.045) { const [x, y] = at(t); line(COL.bone, 5 * q, [[x - 1.5 * q, y - 7 * q], [x + 1.5 * q, y + 7 * q]]); }   // 骨の踏み板
  }

  // ---- 主人公を選ぶ札。横長の画面では左上、縦長では右上（音の印の下）に並べる ----
  const castBox = n => { const q = size(), w = 88 * q, h = 104 * q; return { x: (tall() ? V.W - 20 * q - w * 2 - 10 * q : 20 * q) + w / 2 + n * (w + 10 * q), y: (tall() ? 74 * V.u : 20 * q) + h / 2, w, h }; };
  function drawCast(q) {
    for (let n = 0; n < CAST; n++) {
      const b = castBox(n), on = n === G.who;
      g.save(); g.translate(b.x, b.y); g.scale(q, q);
      rr(on ? COL.soul : COL.bandEdge, -45, -53, 90, 106, 18); rr(on ? '#2E2450' : '#140F24', -41, -49, 82, 98, 15);
      g.save(); g.beginPath(); g.roundRect(-41, -49, 82, 98, 15); g.clip(); figure(-2, 42, 'idle', 0, 0, 0, '', true, 0.98, { who: n });
      if (!on) { g.globalAlpha = 0.55; rr('#140F24', -41, -49, 82, 98, 15); g.globalAlpha = 1; }   // 選んでいないほうは暗くする
      g.restore();
      g.restore();
    }
    if (!G.touch) { const a = castBox(tall() ? 0 : CAST - 1), x = a.x + (a.w / 2 + 34 * q) * (tall() ? -1 : 1); keycap(x, a.y - 22, 36); arrow(x, a.y - 22, -Math.PI / 2); keycap(x, a.y + 26, 36); arrow(x, a.y + 26, Math.PI / 2); }
  }

  function drawWorld() {
    const q = size(), m = G.map, t = calm.matches ? 0 : G.clock, last = stages.length - 1;
    const sky = g.createLinearGradient(0, 0, 0, V.H); sky.addColorStop(0, COL.void); sky.addColorStop(0.55, COL.horizon); sky.addColorStop(1, '#0B0714');
    g.fillStyle = sky; g.fillRect(0, 0, V.W, V.H);
    const mx = V.W * (tall() ? 0.78 : 0.66), my = V.H * (tall() ? 0.12 : 0.15);
    g.globalAlpha = 0.12; disc(COL.moon, mx, my, 74 * q); g.globalAlpha = 0.2; disc(COL.moon, mx, my, 52 * q); g.globalAlpha = 0.95; disc(COL.moon, mx, my, 34 * q);
    g.globalAlpha = 0.16; disc(COL.void, mx - 9 * q, my - 6 * q, 9 * q); disc(COL.void, mx + 11 * q, my + 8 * q, 6 * q); g.globalAlpha = 1;
    // 遠くの山と、流れる霧
    const far = V.H * 0.8;
    for (const [c, h, w, o] of [['#1A1330', 150, 330, 0], ['#140E25', 95, 230, 120]]) for (let x = -o; x < V.W + w; x += w) poly(c, x - w * 0.6, V.H, x - w * 0.6, far + 40, x, far - h * q, x + w * 0.35, far - h * 0.4 * q, x + w * 0.6, far + 40, x + w * 0.6, V.H);
    for (let k = 0; k < 6; k++) { const per = V.W + 700; g.globalAlpha = 0.16; oval('#5A4C86', (k * 390 + t * (9 + k * 2)) % per - 350, far + 20 + (k % 3) * 38 * q, 300, 34 * q); }
    for (let k = 0; k < 16; k++) { const y = V.H - (k * 137 + t * (14 + k % 4 * 5)) % (V.H + 40); g.globalAlpha = 0.25 + 0.2 * Math.sin(t * 3 + k); disc(k % 4 ? COL.soul : COL.blood, (k * 211) % V.W + Math.sin(t + k) * 12, y, 2.5 + k % 2); }
    g.globalAlpha = 1;

    // 開く場面: 橋が架かり、錠が外れて、霧が晴れる
    const show = m.show, shut = n => n > G.open || show !== null && n === G.fresh && show < SHOW.LOCK + 0.2;
    for (let i = 0; i < last; i++) bridge(i, i + 1 > G.open ? 0 : show !== null && i + 1 === G.fresh ? clamp(show / SHOW.BRIDGE, 0, 1) : 1, q);
    const order = stages.map((s, n) => n).sort((a, b) => spot(a)[1] - spot(b)[1]);
    for (const n of order) {
      const [x, y] = spot(n), opening = show !== null && n === G.fresh, flash = opening ? clamp((show - SHOW.LOCK - 0.2) / 0.35, 0, 1) : 1;
      if (n === G.stage && show === null) { const p = calm.matches ? 0.5 : t * 0.8 % 1; g.globalAlpha = (1 - p) * 0.8; g.strokeStyle = COL.soul; g.lineWidth = 5 * q; g.beginPath(); g.ellipse(x, y - 4 * q, (122 + 26 * p) * q, (37 + 10 * p) * q, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
      island(n, x, y, q, shut(n)); plate(n, x, y, q, shut(n), opening ? clamp((show - SHOW.LOCK) / 0.15, 0, 1) : 0);
      if (opening && !shut(n) && flash < 1) { g.globalAlpha = 1 - flash; g.strokeStyle = COL.gold; g.lineWidth = 9 * q; g.beginPath(); g.ellipse(x, y, (90 + 110 * flash) * q, (40 + 60 * flash) * q, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
    }
    // 主人公。選んだ島まで橋を渡る
    const [hx, hy] = way(m.pos), d = G.stage - m.pos, walk = Math.abs(d) > 0.001, bob = walk || calm.matches ? 0 : Math.sin(G.clock * 0.9 + G.stage * 2) * 3;
    oval(COL.shade, hx, hy + 2 * q, 24 * q, 7 * q);
    g.save(); g.translate(hx, hy + bob); g.scale(d < 0 ? -1 : 1, 1);
    figure(0, 0, walk ? 'run' : 'idle', G.clock * 11, 8, 0, '', true, 1.15 * q, { who: G.who }); g.restore();
    drawCast(q);
    // 操作の図
    if (!G.touch) { const y = V.H - 40, x = V.W / 2; if (G.open) { keycap(x - 170, y, 40); arrow(x - 170, y, Math.PI); keycap(x - 118, y, 40); arrow(x - 118, y, 0); } jumpKey(x + (G.open ? 20 : 0), y, Math.floor(G.clock * 2) % 2 === 0); }
    RUN.drawSpeaker();
  }

  // ---- 結果の札。もう一度か、マップへ戻るかを選ばせる ----
  function panel() {
    const goal = G.mode === 'goal', top = V.fy - 4 * D, h = (goal ? 184 : 98) + (G.touch ? 0 : 42), over = top - 130 - h;
    return { goal, h, cx: V.W - 180, y: over > 100 ? over : top + 2 * D - h / 2 };
  }
  const resultBtn = i => { const p = panel(); return { x: p.cx + (i ? 76 : -76), y: p.y + (p.goal ? 134 : 49), w: 140, h: 76 }; };
  function drawResult(beat) {
    const { goal, h, cx, y } = panel(), r = G.result;
    rr(COL.boneShade, cx - 165, y - 5, 330, h + 10, 25); rr('#140F24', cx - 160, y, 320, h, 20);
    if (goal) {
      if (r.isBest) { digits(r.timer, cx + 20, y + 50, 72, COL.soul); crown(cx - 108, y + 48, COL.blood); }
      else { digits(r.timer, cx - 52, y + 50, 72, COL.bone); crown(cx + 98, y + 30, COL.boneShade); digits(course.limit - r.old, cx + 98, y + 62, 30, COL.boneShade); }
    }
    for (const i of [0, 1]) {
      const b = resultBtn(i), on = G.go === !!i;
      if (on) rr(COL.soul, b.x - 72, b.y - 40, 144, 80, 20);
      rr(on ? COL.blood : '#2A2046', b.x - 67, b.y - 35, 134, 70, 16);
      if (i) mapIcon(b.x, b.y, 1.35, G.fresh && beat ? COL.gold : COL.bone); else retryIcon(b.x, b.y, 18, COL.bone);   // 次のステージが開いたら、マップの印が光る
    }
    if (!G.touch) jumpKey(cx, y + h - 27, beat);
  }

  Object.assign(RUN, { numeral, islandBox, castBox, drawWorld, resultBtn, drawResult });
})(window.RUN);
