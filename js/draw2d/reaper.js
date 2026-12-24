// 死神（2D版）
(function (RUN) {
  'use strict';
  const G = RUN.G, V = RUN.V, { COL, calm, X, Y, g, poly, line, disc, trainClock, isFrozen, trainPos, trainZ, strike } = RUN;

  // ---- 奥を追走する巨大な死神（マントを翻して浮遊追走） ----
  function drawTrain() {
    const tr = trainClock(), frozen = isFrozen(), tierC = COL.tiers[G.tier];
    const nose = trainPos(tr), z = trainZ(), y0 = Y(z);
    // 死神が滑走する冥界の境界線（微かな霊気の軌跡）
    if (G.mode !== 'fail') line(COL.soulDeep, 5, [[0, y0 + 2], [V.W, y0 + 2]], frozen ? 0.6 : 0.25);

    const x1 = X(nose, z);   // 大鎌の刃先・到達ライン
    if (x1 < -120 || x1 - 360 > V.W + 120) return;

    const animT = frozen ? tr : G.clock;
    const hover = calm.matches ? 0 : Math.sin(animT * 3.4) * 7;
    const pulse = calm.matches ? 0.85 : frozen ? 0.95 : 0.75 + 0.25 * Math.sin(animT * 6.5);
    const bx = x1 - 86, by = y0 - 66 + hover;   // 巨大死神の胴体中心

    g.save();
    // 死神が引きずる不気味な黒煙・霊気のオーラ
    if (!calm.matches) {
      for (let k = 0; k < 7; k++) {
        const q = (animT * 1.2 + k * 0.143) % 1;
        g.globalAlpha = (1 - q) * (frozen ? 0.2 : 0.32);
        disc(k % 2 ? COL.soul : '#2D1A47', bx - 30 - q * 240, by + 18 + Math.sin(animT * 4 + k * 1.7) * 14, 16 + q * 26);
      }
      g.globalAlpha = 1;
    }

    // 地面に落ちる巨大な暗黒の影＆霊光
    g.globalAlpha = 0.45; g.fillStyle = COL.ink;
    g.beginPath(); g.ellipse(bx - 42, y0 - 2, 130, 14, 0, 0, 7); g.fill();
    g.globalAlpha = (frozen ? 0.34 : 0.2) * pulse; g.fillStyle = frozen ? COL.soul : tierC;
    g.beginPath(); g.ellipse(bx - 16, y0 - 6, 95, 11, 0, 0, 7); g.fill();
    g.globalAlpha = 1;

    // 大きく後ろへ翻る巨大なボロマント（3層のたなびくシルエット）
    const w1 = calm.matches ? 0 : Math.sin(animT * 6.2) * 14;
    const w2 = calm.matches ? 0 : Math.cos(animT * 5.1) * 16;
    const w3 = calm.matches ? 0 : Math.sin(animT * 7.4 + 1.2) * 12;
    const cloakOuter = [
      bx + 10, by - 46,
      bx - 55, by - 58 + w1 * 0.4,
      bx - 165, by - 44 + w2,
      bx - 270, by - 22 + w1,
      bx - 225, by + 4 + w3,
      bx - 260, by + 30 - w2 * 0.7,
      bx - 155, by + 42 + w1 * 0.6,
      bx - 95, by + 56 - w3 * 0.5,
      bx - 25, by + 46,
      bx + 18, by + 22,
    ];
    // マントの蒼白い外光縁取り
    g.save();
    g.strokeStyle = frozen ? COL.soul : tierC; g.lineWidth = 4; g.globalAlpha = 0.55; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < cloakOuter.length; i += 2) i ? g.lineTo(cloakOuter[i], cloakOuter[i + 1]) : g.moveTo(cloakOuter[i], cloakOuter[i + 1]);
    g.closePath(); g.stroke();
    g.restore();
    poly('#0E0A19', ...cloakOuter);
    // マントの内側うねり＆裂け目ハイライト
    poly('#1B132E', bx - 6, by - 36, bx - 115, by - 26 + w2 * 0.6, bx - 210, by + 2 + w1 * 0.7, bx - 110, by + 28 - w3 * 0.5, bx + 4, by + 18);
    line(frozen ? COL.soul : '#573F7A', 2.5, [[bx - 20, by - 32], [bx - 125, by - 22 + w2 * 0.6], [bx - 220, by - 8 + w1]], 0.55);
    line(frozen ? COL.soul : '#573F7A', 2.2, [[bx - 24, by + 4], [bx - 135, by + 16 + w3 * 0.7], [bx - 215, by + 24 - w2 * 0.5]], 0.45);

    // 巨大死神の胴体と肋骨の透け感
    poly('#120D20', bx - 34, by - 40, bx + 26, by - 36, bx + 18, by + 48, bx - 44, by + 52);
    for (let i = 0; i < 3; i++) {
      line(COL.boneShade, 3, [[bx - 14, by - 8 + i * 11], [bx + 12, by - 6 + i * 11]], 0.45);
    }

    // 巨大な大鎌（先端がちょうど x1 = X(nose, z) の到達ラインを示す）
    {
      const sw = calm.matches ? 0 : Math.sin(animT * 3.8) * 0.06, hit = strike();
      g.save();
      g.translate(bx + 18, by - 2);
      g.rotate(sw - hit);
      // 鎌の長柄
      line(COL.ink, 11, [[-68, 52], [38, -54]]);
      line('#5C4E73', 6, [[-68, 52], [38, -54]]);
      disc(COL.boneShade, 38, -54, 6);
      // 巨大な三日月刃（前方へ大きく湾曲し、先端が x1 付近に迫る）
      g.fillStyle = frozen ? COL.soul : COL.metal;
      g.strokeStyle = COL.ink; g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(38, -56);
      g.quadraticCurveTo(80, -48, 70, 28);
      g.quadraticCurveTo(56, -24, 24, -36);
      g.closePath();
      g.fill(); g.stroke();
      // 刃先の血紅／蒼白の光
      g.strokeStyle = frozen ? COL.white : tierC; g.lineWidth = 3;
      g.beginPath(); g.moveTo(40, -54); g.quadraticCurveTo(77, -45, 69, 25); g.stroke();
      g.restore();
    }

    // 前方へ伸ばす骸骨の鉤爪の手
    line(COL.ink, 11, [[bx + 10, by - 14], [bx + 42, by - 6], [bx + 54, by - 10]]);
    line(COL.bone, 5.5, [[bx + 10, by - 14], [bx + 42, by - 6], [bx + 54, by - 10]]);
    line(COL.bone, 2.8, [[bx + 54, by - 10], [bx + 66, by - 15]]);
    line(COL.bone, 2.8, [[bx + 54, by - 10], [bx + 67, by - 7]]);
    line(COL.bone, 2.8, [[bx + 54, by - 10], [bx + 63, by - 1]]);

    // 巨大なフード＋威圧的な頭蓋骨＋燃える瞳
    const hx = bx + 6, hy = by - 52;
    const hood = [hx - 34, hy + 14, hx - 22, hy - 26, hx + 6, hy - 34, hx + 30, hy - 14, hx + 26, hy + 20, hx - 16, hy + 26];
    g.save();
    g.strokeStyle = frozen ? COL.soul : COL.boneShade; g.lineWidth = 4; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < hood.length; i += 2) i ? g.lineTo(hood[i], hood[i + 1]) : g.moveTo(hood[i], hood[i + 1]);
    g.closePath(); g.stroke();
    g.restore();
    poly('#110C1E', ...hood);
    // フード奥の漆黒と巨大な骸骨の横顔
    disc(COL.ink, hx + 6, hy + 2, 18);
    disc(COL.bone, hx + 10, hy - 2, 13.5);
    poly(COL.bone, hx + 4, hy + 6, hx + 22, hy + 4, hx + 18, hy + 18, hx + 5, hy + 16);
    // 歯の刻み
    line(COL.ink, 2, [[hx + 10, hy + 11], [hx + 10, hy + 17]]);
    line(COL.ink, 2, [[hx + 15, hy + 10], [hx + 15, hy + 17]]);
    // 眼窩と燃える瞳（通常：血紅＋白芯／魂停止中：凍てつくシアン）
    disc(COL.ink, hx + 15, hy - 3, 5.5);
    const eyeC = frozen ? COL.soul : tierC;
    g.globalAlpha = 0.4 * pulse; disc(eyeC, hx + 15, hy - 3, 11); g.globalAlpha = 1;
    disc(eyeC, hx + 15.5, hy - 3.2, 4.2);
    disc(COL.white, hx + 16, hy - 3.5, 1.8);

    // 魂による時間停止中：巨大死神を縛り上げる蒼白い封印陣＆霊鎖
    if (frozen) {
      g.strokeStyle = COL.soul; g.lineWidth = 3.5; g.globalAlpha = 0.85;
      g.beginPath(); g.ellipse(bx - 10, by - 6, 92, 68, 0, 0, 7); g.stroke();
      g.setLineDash([8, 6]);
      line(COL.soul, 3.5, [[bx - 90, by - 58], [bx + 68, by + 44]], 0.8);
      line(COL.soul, 3.5, [[bx - 90, by + 44], [bx + 68, by - 58]], 0.8);
      g.setLineDash([]);
    }
    g.restore();
  }

  Object.assign(RUN, { drawTrain });
})(window.RUN);
