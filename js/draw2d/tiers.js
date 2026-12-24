// 死神の段: 振り切ったときに鎌を受け取り、次の死神が姿を見せる場面
(function (RUN) {
  'use strict';
  const { C } = SIM;
  const G = RUN.G, V = RUN.V, { COL, FONT, calm, clamp, lerp, g, poly, line, disc, rr, arrow, crown } = RUN;

  // 死神の顔。shut は、まだ現れていない死神の影
  function portrait(x, y, s, col, shut) {
    g.save(); g.translate(x, y); g.scale(s, s);
    const hood = [-31, 27, -27, -12, -9, -31, 13, -29, 28, -9, 27, 25, 9, 32, -14, 32];
    poly(shut ? '#241B3A' : '#33264F', ...hood);
    line(shut ? '#43375F' : col, 2.5, [...Array(9).keys()].map(i => [hood[i % 8 * 2], hood[i % 8 * 2 + 1]]), shut ? 1 : 0.8);
    disc(shut ? '#171028' : COL.ink, 4, 3, 19);
    if (!shut) {
      disc(COL.bone, 7, 0, 13); poly(COL.bone, -1, 7, 17, 7, 14, 19, 2, 19);
      for (const o of [4, 9, 13]) line(COL.ink, 1.6, [[o - 1, 13], [o - 1, 19]]);
      for (const o of [2, 13]) { disc(COL.ink, o, 0, 4.6); disc(col, o + 0.6, 0, 3); }
    }
    g.restore();
  }
  function scythe(x, y, s, col, rot) {
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(rot || 0);
    line(COL.ink, 9, [[-20, 30], [10, -26]]); line(COL.boneShade, 5, [[-20, 30], [10, -26]]);
    g.beginPath(); g.moveTo(8, -30); g.quadraticCurveTo(46, -26, 40, 20); g.quadraticCurveTo(30, -10, 2, -17); g.closePath();
    g.fillStyle = COL.metal; g.fill(); g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = 4; g.stroke();
    g.restore();
  }
  // 1段目の何倍の速さか
  const speed = (k, x, y, size, c) => { g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px ${FONT}`; g.fillText('×' + (C.TIERS[0] / C.TIERS[k]).toFixed(1), x, y); };

  // ---- 振り切った死神の鎌を1本ずつ受け取り、次の死神が姿を見せる ----
  // 結果の札の上（下の端が y）に出す。時間の区切りは RUN.SPOILS
  function drawSpoils(cx, y) {
    const { AT, EACH } = RUN.SPOILS, fresh = G.result.fresh, t0 = G.winT - AT;
    if (!fresh.length || t0 < 0) return;
    const i = Math.min(fresh.length - 1, Math.floor(t0 / EACH)), t = t0 - i * EACH, k = fresh[i], last = k + 1 >= C.TIERS.length;
    const p = calm.matches ? 1 : Math.min(1, t / 0.22), pop = calm.matches ? 1 : clamp((t - 0.45) / 0.18, 0, 1);
    g.save(); g.translate(cx, y - 52);
    rr(COL.tiers[k], -165, -49, 330, 98, 25); rr('#140F24', -160, -44, 320, 88, 20);
    g.globalAlpha = Math.min(1, p * 2);
    scythe(-92, 2, lerp(3, 1.15, p * p), COL.tiers[k], lerp(-2.6, 0, p));
    g.globalAlpha = 1;
    if (last) { if (t > 0.45) { g.save(); g.translate(60, 2); g.scale(2.1 * pop, 2.1 * pop); crown(0, 0, COL.tiers[k]); g.restore(); } }
    else {
      arrow(-18, 0, 0, COL.boneShade);
      const seen = t > 0.45;
      portrait(48, -2, 1.05 * (seen ? lerp(1.3, 1, pop) : 1), COL.tiers[k + 1], !seen);
      if (seen) speed(k + 1, 117, 2, 34, COL.tiers[k + 1]);
    }
    g.restore();
  }

  Object.assign(RUN, { drawSpoils, portrait });
})(window.RUN);
