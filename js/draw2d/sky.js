// 空・月・魂火の粒。奥のキャンバス（#sky）に描く
(function (RUN) {
  'use strict';
  const G = RUN.G, V = RUN.V, { COL, mix, S, calm, Y } = RUN;

  // to: 描く先の道具（奥のキャンバス）
  function drawSky(to) {
    const { g, disc } = to;
    const top = Y(4);
    const skyGrad = g.createLinearGradient(0, 0, 0, Math.max(top, 120));
    skyGrad.addColorStop(0, mix(COL.void, COL.skyHot, G.vivid));
    skyGrad.addColorStop(1, mix(COL.horizon, COL.horizonHot, G.vivid));
    g.fillStyle = skyGrad; g.fillRect(0, 0, V.W, V.H);

    // 満月 -> 加速で紅い血月へ
    const mx = V.W * 0.78, my = top - 105, mc = mix(COL.moon, COL.moonHot, G.vivid * 0.85);
    g.globalAlpha = 0.14 + 0.12 * G.vivid; disc(mc, mx, my, 76);
    g.globalAlpha = 0.24 + 0.12 * G.vivid; disc(mc, mx, my, 54);
    g.globalAlpha = 0.95; disc(mc, mx, my, 36);
    g.globalAlpha = 0.16; disc(COL.void, mx - 10, my - 6, 10); disc(COL.void, mx + 12, my + 8, 7);
    g.globalAlpha = 1;

    drawAir(to, top);
  }
  function drawAir({ g, line, disc }, top) {
    // 漂う魂火の微粒子（静的な動き軽減時は抑える）
    if (!calm.matches) {
      for (let n = 0; n < 10; n++) {
        const per = V.W + 240;
        const wx = per - ((G.cam * S * (0.22 + (n % 3) * 0.08) + G.clock * 18 + n * 193) % per) - 120;
        const wy = top - 26 - (n * 31) % 115 + Math.sin(G.clock * 2.5 + n) * 8;
        g.globalAlpha = 0.28 + 0.2 * Math.sin(G.clock * 4 + n);
        disc(n % 3 === 0 ? COL.blood : COL.soul, wx, wy, 2.5 + (n % 2));
      }
      g.globalAlpha = 1;
    }

    // 高速時の霊風スピード線
    if (G.vivid > 0.05 && !calm.matches) for (let n = 0; n < 14; n++) {
      const per = V.W + 500, len = 65 + 260 * G.vivid;
      const x = per - ((G.cam * S * (0.7 + (n % 4) * 0.2) + n * 317) % per) - 300;
      const y = top - 150 + (n * 47) % 140;
      line(n % 2 ? COL.soul : COL.blood, 2.5, [[x, y], [x + len, y]], G.vivid * 0.42);
    }
  }

  Object.assign(RUN, { drawSky });
})(window.RUN);
