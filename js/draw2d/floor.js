// 床・穴・燭台・門と、画面下の帯（帯は3D版でも使う）
(function (RUN) {
  'use strict';
  const { course, cell } = SIM;
  const G = RUN.G, V = RUN.V, { COL, D, SH, S, calm, X, Y, g, poly, line, quad, disc } = RUN;

  // ---- 床・ギミック・奈落 ----
  function drawFloor() {
    const a = Math.floor(G.cam) - 3, b = Math.ceil(G.cam + V.W / S) + 2;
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
        const shift = calm.matches ? 0 : G.clock * 2.5;
        for (const o of [-24, 0, 24]) {
          const p = [];
          for (let i = 0; i <= 8; i++) p.push([cx - 27 - o * SH / D + i * 6.75, cy + o + Math.sin(i * 1.57 + shift + c) * 4.5]);
          line(COL.slowWave, 3.8, p, 0.9);
        }
      } else if (t === '>') {
        // 呪術の加速ルーン床
        quad(COL.boost, c, c + 1.02, r, r + 1);
        const o = calm.matches ? 0 : (G.clock * 65) % (S / 2) - S / 4;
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
    g.fillStyle = COL.band; g.fillRect(0, V.fy, V.W, V.H - V.fy);
    g.fillStyle = COL.bandEdge; g.fillRect(0, V.fy, V.W, 4);
    for (let c = Math.floor(G.cam); c < G.cam + V.W / S; c++) if (cell(c, 0) === '_') { g.fillStyle = COL.pit; g.fillRect(X(c, 0), V.fy, S + 1, 4); }
  }

  // チェックポイント（魂火の燭台）と終点（冥界の門）
  function drawStations() {
    course.stations.concat(course.length).forEach((x, n) => {
      const px = X(x, 4), py = Y(4), goal = n === course.stations.length, passed = G.s.x >= x;
      if (px < -100 || px > V.W + 100) return;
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

  Object.assign(RUN, { drawFloor, drawBand, drawStations });
})(window.RUN);
