// 空・月・遠景・魂火の粒（3D版でも空と粒はこれを使う）
(function (RUN) {
  'use strict';
  const G = RUN.G, V = RUN.V, { COL, mix, S, calm, in3d, Y } = RUN;

  // ---- 空・月・ゴシック遠景・霧 ----
  // to: 描く先の道具（3D版では奥のキャンバス）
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

    if (!in3d()) drawScenery(to, top);
    drawAir(to, top);
  }
  function drawScenery({ g, line }, top) {
    // 遠景1: 遠い山脈と大聖堂の尖塔シルエット
    const farC = mix('#181129', '#2E0D1E', G.vivid);
    const farPer = 560, farOff = -((G.cam * S * 0.08) % farPer);
    g.fillStyle = farC;
    for (let x = farOff - farPer; x < V.W + farPer; x += farPer) {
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
    const midC = mix('#130D21', '#220916', G.vivid);
    const midPer = 420, midOff = -((G.cam * S * 0.18) % midPer);
    for (let x = midOff - midPer; x < V.W + midPer; x += midPer) {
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
    const mistPer = 320, mistOff = -((G.cam * S * 0.28 + (calm.matches ? 0 : G.clock * 16)) % mistPer);
    g.fillStyle = mix('#3B315C', '#6B1C34', G.vivid);
    g.globalAlpha = 0.28;
    for (let x = mistOff - mistPer; x < V.W + mistPer; x += mistPer) {
      g.beginPath(); g.ellipse(x + 90, top - 8, 130, 26, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(x + 230, top - 14, 110, 20, 0, 0, 7); g.fill();
    }
    g.globalAlpha = 1;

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
