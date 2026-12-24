// 障害物・骨ボード・魂（2D版）
(function (RUN) {
  'use strict';
  const { rowOf } = SIM;
  const G = RUN.G, { COL, F, SX, SY, calm, X, Y, poly, line, quad, g, disc } = RUN;

  // ハードル（墓標・鉄柵バリケード）：通常／転倒／大鎌で真っ二つに斬断
  function drawHurdle(c, r) {
    const id = c * 4 + r, down = G.s.hit.includes(id), sliced = G.s.sliced.includes(id), x = c + 0.5, h = 0.72;
    if (sliced) {
      // 大鎌で斬り伏せられた墓標（真っ二つに分断＋霊光の斬跡）
      quad('#3A314F', x - 0.12, x + 0.25, r + 0.05, r + 0.44);
      quad('#3A314F', x + 0.22, x + 0.62, r + 0.55, r + 0.95);
      line(COL.boneShade, 2.5, [[X(x - 0.12, r + 0.05), Y(r + 0.05)], [X(x + 0.25, r + 0.05), Y(r + 0.05)], [X(x + 0.25, r + 0.44), Y(r + 0.44)], [X(x - 0.12, r + 0.44), Y(r + 0.44)], [X(x - 0.12, r + 0.05), Y(r + 0.05)]]);
      line(COL.boneShade, 2.5, [[X(x + 0.22, r + 0.55), Y(r + 0.55)], [X(x + 0.62, r + 0.55), Y(r + 0.55)], [X(x + 0.62, r + 0.95), Y(r + 0.95)], [X(x + 0.22, r + 0.95), Y(r + 0.95)], [X(x + 0.22, r + 0.55), Y(r + 0.55)]]);
      line(COL.soul, 3, [[X(x - 0.05, r + 0.05), Y(r + 0.05)], [X(x + 0.55, r + 0.95), Y(r + 0.95)]], 0.65);
      return;
    }
    if (down) {
      for (let i = 0; i < 4; i++) quad(i % 2 ? '#4D4266' : COL.bloodDark, x, x + h, r + i / 4, r + (i + 1) / 4);
      line(COL.boneShade, 2.5, [[X(x, r), Y(r)], [X(x + h, r), Y(r)], [X(x + h, r + 1), Y(r + 1)], [X(x, r + 1), Y(r + 1)], [X(x, r), Y(r)]]);
      return;
    }
    // 立っている墓標・茨鉄柵（暗闇でハッキリ見える骨白ハイライト＋血紅の呪印縞）
    const w = 0.17, p = (z, y, o) => [X(x + (o || 0), z), Y(z, y)];
    // 鉄槍の支柱
    for (const z of [r + 0.1, r + 0.5, r + 0.9]) {
      line(COL.bone, 9, [p(z, 0), p(z, h + 0.1)]);
      line(COL.ink, 5, [p(z, 0), p(z, h + 0.1)]);
    }
    // 墓石バー（骨白と血赤の呪詛ストライプ）
    for (let i = 0; i < 4; i++) {
      const z0 = r + i / 4, z1 = r + (i + 1) / 4, col = i % 2 ? COL.bone : COL.blood;
      if (!i) poly(col, ...p(r, 0.28, -w), ...p(r, 0.28, w), ...p(r, h, w), ...p(r, h, -w));
      poly('#1A1426', ...p(z0, 0.28, w), ...p(z1, 0.28, w), ...p(z1, h, w), ...p(z0, h, w));
      poly(col, ...p(z0, h, -w), ...p(z0, h, w), ...p(z1, h, w), ...p(z1, h, -w));
    }
    // 輪郭と上の鉄棘
    line(COL.ink, 4, [p(r, 0.28, -w), p(r, 0.28, w), p(r + 1, 0.28, w), p(r + 1, h, w), p(r + 1, h, -w), p(r, h, -w), p(r, 0.28, -w)]);
    line(COL.bone, 2, [p(r, h, -w), p(r + 1, h, -w)], 0.85);
    // 帯電中は「斬れる！」と直感的にわかる蒼白いターゲット光
    if (G.s.reap > 0 && Math.abs(c + 0.5 - G.s.x) < 10 && rowOf(G.s.z) === r) {
      line(COL.soul, 3, [p(r, h + 0.05, 0), p(r + 1, h + 0.05, 0)], 0.85);
    }
  }

  // ---- 骨ボード（スケボー枠） ----
  function drawBoard(x, y, a, c, outline, ghost) {
    g.save(); g.translate(x, y - 8 * F); g.rotate(a); g.scale(F, F);
    const deck = [[-35, -8], [-25, 0], [24, 0], [36, -9]];
    // 蒼白い霊気アンダードロップ
    if (!ghost) {
      g.globalAlpha = 0.28;
      g.fillStyle = COL.soul;
      g.beginPath(); g.ellipse(0, 4, 34, 6, 0, 0, 7); g.fill();
      g.globalAlpha = 1;
    }
    // 外枠
    if (outline) {
      line(COL.ink, 14, deck);
      disc(COL.ink, -16, 4.5, 8); disc(COL.ink, 16, 4.5, 8);
    }
    // 脊椎・大腿骨デッキ
    line(c, 8.5, deck);
    // 背骨の節（骨らしさのディテール）
    const ribC = ghost ? c : COL.boneShade;
    for (let bx = -18; bx <= 16; bx += 8.5) {
      line(ribC, 2.5, [[bx, -4], [bx, 3.5]]);
    }
    // 後端の骨の関節ノブ
    disc(c, -35, -10, 4); disc(c, -33, -5, 3.5);
    // 先端のミニ頭蓋骨プロウ
    if (outline) disc(COL.ink, 35, -10, 8.5);
    disc(c, 35, -10, 6);
    disc(ghost ? COL.ink : COL.soul, 37, -11, 2.2);   // 光る眼窩
    // 霊魂オーブ車輪（蒼白い光＋骨のハブ）
    const wc = ghost ? c : COL.soul;
    disc(wc, -16, 4.5, 5.5); disc(wc, 16, 4.5, 5.5);
    disc(COL.ink, -16, 4.5, 2.2); disc(COL.ink, 16, 4.5, 2.2);
    g.restore();
  }
  function drawPickup(c, r) {
    if (G.s.got.includes(c * 4 + r)) return;
    const x = X(c + 0.5, r + 0.5), y = Y(r + 0.5), q = calm.matches ? 0.5 : (G.clock * 1.2) % 1;
    g.strokeStyle = COL.soul; g.lineWidth = 3; g.globalAlpha = (1 - q) * 0.9;
    g.beginPath(); g.ellipse(x, y, SX + 30 * q, SY + 13 * q, 0, 0, 7); g.stroke();
    g.globalAlpha = 0.75; g.fillStyle = COL.shade;
    g.beginPath(); g.ellipse(x, y, SX, SY - 2, 0, 0, 7); g.fill();
    g.globalAlpha = 1;
    drawBoard(x, y - 10 - (calm.matches ? 0 : Math.abs(Math.sin(G.clock * 4)) * 8), -0.12, COL.bone, true, false);
  }

  // ---- 魂（人魂オーブ：取得でカウントダウン＆幽霊列車を一時停止） ----
  function drawSoulIcon(x, y, sc, col) {
    g.save(); g.translate(x, y); g.scale(sc, sc);
    // 揺らめく人魂の涙滴シルエット
    const sway = calm.matches ? 0 : Math.sin(G.clock * 7 + x * 0.05) * 2.5;
    g.fillStyle = col || COL.soul;
    g.beginPath();
    g.moveTo(sway, -18);
    g.quadraticCurveTo(13, -6, 11, 5);
    g.arc(0, 5, 11, 0, Math.PI);
    g.quadraticCurveTo(-13, -6, sway, -18);
    g.closePath();
    g.fill();
    disc(COL.white, 0, 5, 5.2);
    g.restore();
  }
  function drawSoul(c, r) {
    if (G.s.souls.includes(c * 4 + r)) return;
    const x = X(c + 0.5, r + 0.5), y = Y(r + 0.5);
    const bob = calm.matches ? 0 : Math.sin(G.clock * 4.5 + c) * 6;
    const pulse = calm.matches ? 0.5 : (G.clock * 1.1 + c * 0.17) % 1;
    // 床の霊光リングと影
    g.strokeStyle = COL.soul; g.lineWidth = 2.5; g.globalAlpha = (1 - pulse) * 0.75;
    g.beginPath(); g.ellipse(x, y, 18 + 20 * pulse, 7 + 8 * pulse, 0, 0, 7); g.stroke();
    g.globalAlpha = 0.65; g.fillStyle = COL.shade;
    g.beginPath(); g.ellipse(x, y, 16, 7, 0, 0, 7); g.fill();
    // 浮かぶ魂本体
    const sy = y - 30 + bob;
    g.globalAlpha = 0.25; disc(COL.soul, x, sy + 2, 26);
    g.globalAlpha = 0.95; disc(COL.ink, x, sy + 5, 13.5);
    g.globalAlpha = 1;
    drawSoulIcon(x, sy, 1.1, COL.soul);
    if (!calm.matches) {
      const a = G.clock * 3.8 + c;
      disc(COL.white, x + Math.cos(a) * 18, sy + Math.sin(a) * 10, 2.5);
    }
  }

  Object.assign(RUN, { drawBoard, drawHurdle, drawPickup, drawSoul, drawSoulIcon });
})(window.RUN);
