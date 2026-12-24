// 波紋・斬撃・火花などの演出と、2D版の描く順番
(function (RUN) {
  'use strict';
  const { cell, rowOf, isPit } = SIM;
  const G = RUN.G, V = RUN.V, { COL, S, X, Y, g, disc, ghostAt, drawHurdle, drawPickup, drawSoul, drawBoard, drawGhost, drawHero } = RUN;

  // d3: 3D版。波紋と骨ボードは js/draw3d/ が描くので、ここでは時間だけ進める
  function drawHops(dt, d3) {
    // 着地ホップの霊光波紋
    for (const h of G.hops) {
      h.t += dt; const q = h.t / 0.35; if (q > 1 || d3) continue;
      g.strokeStyle = COL.soul; g.lineWidth = 6 * (1 - q) + 1; g.globalAlpha = 1 - q;
      g.beginPath();
      g.ellipse(X(h.x, h.z), Y(h.z), 26 + (50 + 10 * Math.min(h.n, 8)) * q, 11 + (22 + 4 * Math.min(h.n, 8)) * q, 0, 0, 7);
      g.stroke(); g.globalAlpha = 1;
    }
    G.hops = G.hops.filter(h => h.t < 0.35);
  }
  // 障害物・小物・主人公・ゴーストを、奥の列から順に描く
  function drawRows(dt) {
    const a = Math.floor(G.cam) - 3, b = Math.ceil(G.cam + V.W / S) + 1, gh = ghostAt(), hr = rowOf(G.s.z), hc = G.s.x;
    for (let r = 3; r >= 0; r--) {
      const row = (from, to) => { for (let c = Math.max(a, from); c < Math.min(b, to); c++) { const t = cell(c, r); if (t === 'H') drawHurdle(c, r); else if (t === 'S') drawPickup(c, r); else if (t === 'o') drawSoul(c, r); } };
      if (gh && rowOf(gh[2]) === r) drawGhost();
      if (r === hr) { const m = Math.ceil(hc - 0.5); row(a, m); drawHero(dt); row(m, b); } else row(a, b);
    }
  }
  function drawEffects(dt, d3) {
    // 大鎌斬撃の三日月エフェクト
    for (const sl of G.slashes) {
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
    G.slashes = G.slashes.filter(sl => sl.t < 0.28);

    // 失った骨ボード
    if (G.loose) {
      const o = G.loose; o.t -= dt; o.vy -= 25 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
      if (o.y < 0 && !isPit(o.x, o.z)) { o.y = 0; o.vy = Math.abs(o.vy) * 0.4; }
      if (o.t <= 0 || o.y < 0) G.loose = null;
      else if (!d3) { g.globalAlpha = Math.min(1, o.t * 3); drawBoard(X(o.x, o.z), Y(o.z, o.y), o.a, COL.bone, true, false); g.globalAlpha = 1; }
    }
    // パーティクル
    for (const p of G.parts) {
      p.t -= dt; p.vy -= 25 * dt; p.x += p.vx * dt; p.y = Math.max(0, p.y + p.vy * dt);
      if (p.t > 0) disc(p.c, X(p.x, p.z), Y(p.z, p.y), 11 * p.t + 1);
    }
    G.parts = G.parts.filter(p => p.t > 0);
  }

  Object.assign(RUN, { drawHops, drawRows, drawEffects });
})(window.RUN);
