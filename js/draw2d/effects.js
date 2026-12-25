// 斬撃・火花などの演出と、波紋や飛んだ骨ボードの動き
(function (RUN) {
  'use strict';
  const { isPit } = SIM;
  const G = RUN.G, { COL, X, Y, g, disc } = RUN;

  function drawEffects(dt) {
    for (const h of G.hops) h.t += dt;   // 着地の波紋。描くのは js/draw3d/hero.js
    G.hops = G.hops.filter(h => h.t < 0.35);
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

    // 失った骨ボード。描くのは js/draw3d/items.js
    if (G.loose) {
      const o = G.loose; o.t -= dt; o.vy -= 25 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
      if (o.y < 0 && !isPit(o.x, o.z)) { o.y = 0; o.vy = Math.abs(o.vy) * 0.4; }
      if (o.t <= 0 || o.y < 0) G.loose = null;
    }
    // パーティクル
    for (const p of G.parts) {
      p.t -= dt; p.vy -= 25 * dt; p.x += p.vx * dt; p.y = Math.max(0, p.y + p.vy * dt);
      if (p.t > 0) disc(p.c, X(p.x, p.z), Y(p.z, p.y), 11 * p.t + 1);
    }
    G.parts = G.parts.filter(p => p.t > 0);
  }

  Object.assign(RUN, { drawEffects });
})(window.RUN);
