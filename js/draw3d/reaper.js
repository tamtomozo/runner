// 死神
(function (S3) {
  'use strict';
  const V = S3.V, { reap, SOUL, C3, PAD, put, M, M2, M3, col, at, disc, tint } = S3;

  const RFLAT = 0.6;             // 奥行きのつぶし方

  const tierC = {}, colorOf = c => tierC[c] || (tierC[c] = C3(c));   // 段ごとの光の色

  // ---- 死神。鎌の先端の画面上の位置が、2D版の到達ラインと一致する ----
  function layReaper(o) {
    const { nose, frozen, t, z: RZ } = o.reaper, px = (nose - o.cam) * V.P.S + RZ * V.P.SH;
    if (px < -120 || px - 400 > V.W + 120) return;
    const glowC = frozen ? SOUL : colorOf(o.reaper.color), beat = o.calm ? 0.85 : 0.75 + 0.25 * Math.sin(t * 6.5);
    const x = nose + 0.5 * RFLAT * V.P.SH / V.P.S, y = 0.08 + (o.calm ? 0 : Math.sin(t * 3.4) * 0.1);
    reap.t.value = o.calm ? 0 : t % 1000; reap.rim.value.copy(glowC); reap.ice.value = frozen ? 1 : 0;
    const base = () => M.makeTranslation(x, y, -RZ).multiply(M2.makeScale(1, 1, RFLAT));
    put('ReaperBody', base(), glowC);
    put('ReaperCloak', base(), tint(glowC, 0.75));
    // 先端 (0, 0.79) を軸に揺らすので、到達ラインはずれない。追いついたときだけ大きく振る
    put('ReaperScythe', base().multiply(M2.makeTranslation(0, 0.79, 0)).multiply(M3.makeRotationZ((o.calm ? 0 : Math.sin(t * 3.8) * 0.045) + o.reaper.strike)).multiply(M2.makeTranslation(0, -0.79, 0)), glowC);
    disc('Halo', x - 0.76, y + 2.08, RZ - 0.3, 34, 34, tint(glowC, 0.75 * beat), -0.4);   // 瞳
    disc('Halo', x - 1.3, y + 1.2, RZ + 0.35, 150, 95, tint(glowC, 0.22 * beat), 0.5);
    put('Shade', at(x - 1.4, RZ + 0.05, 0.03).multiply(M2.makeRotationX(-Math.PI / 2)).multiply(M3.makeScale(3.4, 0.6, 1)), col.setRGB(0.75, 0, 0));
    if (!o.calm) for (let i = 0; i < 7; i++) {   // 後ろに引く霊気
      const q = (t * 1.2 + i * 0.143) % 1;
      disc('Halo', x - 1.5 - q * 3, y + 0.75 + Math.sin(t * 4 + i * 1.7) * 0.25, RZ + 0.3, 26 + q * 34, 22 + q * 26, tint(i % 2 ? SOUL : PAD, (1 - q) * (frozen ? 0.16 : 0.24)), 0.4);
    }
    if (frozen) {
      const c = () => M.makeTranslation(x - 1.12, y + 1.28, -RZ + 0.5);
      put('ReaperSeal', c().multiply(M2.makeRotationZ(o.calm ? 0 : o.clock * 0.7)), SOUL);
      put('ReaperChain', c().multiply(M2.makeTranslation(0, 0, 0.05)), SOUL);
    }
  }

  Object.assign(S3, { layReaper });
})(window.STAGE3D);
