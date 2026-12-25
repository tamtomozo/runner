// マップとメニューに出す、小さな主人公の絵（走る・立つ）。コースを走る主人公は js/draw3d/hero.js
(function (RUN) {
  'use strict';
  const { COL, g, disc, line, rr, bodyPose } = RUN;

  // ひじ・ひざの分厚いプロテクター（サポーター）
  function padShell(pt, r, ghost, color) {
    const [x, y] = pt;
    if (ghost) { disc(color, x, y, r); return; }
    // 黒ベルト＋丸っこい硬質プラスチックパッド＋テカリ
    disc(COL.ink, x, y, r + 2.2);
    disc(COL.padStrap, x, y, r + 0.8);
    disc(COL.padGear, x + 1.4, y - 0.5, r * 0.88);
    disc(COL.white, x + 2.4, y - 2.0, r * 0.28);
  }
  function figure(px, py, pose, ph, speed, vy, color, outline, size, opts) {
    opts = opts || {};
    const ghost = !!opts.ghost;
    const { lean, hipY, legs, arms, jumpOff, scX, scY, visY, bank } = bodyPose(pose, ph, speed, vy, opts);
    const limb = (x, y, a, b, l1, l2) => {
      const kx = x + Math.sin(a) * l1, ky = y + Math.cos(a) * l1;
      return [[x, y], [kx, ky], [kx + Math.sin(b) * l2, ky + Math.cos(b) * l2]];
    };

    g.save(); g.translate(px, py - jumpOff * size + visY * size); g.rotate(bank); g.scale(size * scX, size * scY);
    const hx = -2, hy = -hipY;

    const sx = hx + Math.sin(lean) * 25, sy = hy - Math.cos(lean) * 25;
    const head = [sx + Math.sin(lean) * 14 + 2, sy - 13];
    const armBack = limb(sx, sy + 3, arms[1][0], arms[1][1], 13, 12);
    const legBack = limb(hx, hy, legs[1][0], legs[1][1], 16, 17);
    const legFront = limb(hx, hy, legs[0][0], legs[0][1], 16, 17);
    const armFront = limb(sx, sy + 3, arms[0][0], arms[0][1], 13, 12);

    const jerseyC = ghost ? color : COL.jersey;
    const shortsC = ghost ? color : COL.shorts;
    const skinC = ghost ? color : COL.skin;

    // ---- 後ろの腕（半袖ジャージ＋素腕＋ひじサポーター） ----
    if (outline) line(COL.ink, 8.6, armBack);
    line(jerseyC, 5.8, [armBack[0], [(armBack[0][0] + armBack[1][0]) * 0.5, (armBack[0][1] + armBack[1][1]) * 0.5]]);
    line(skinC, 4.3, [[(armBack[0][0] + armBack[1][0]) * 0.5, (armBack[0][1] + armBack[1][1]) * 0.5], armBack[1], armBack[2]]);
    padShell(armBack[1], 3.8, ghost, color);   // 後ろひじのサポーター
    if (!ghost) disc(skinC, armBack[2][0], armBack[2][1], 3.3);

    // ---- 後ろの脚（短パン＋ひざサポーター＋長すぎる白ハイソックス＋運動靴） ----
    if (outline) line(COL.ink, 9.4, legBack);
    line(shortsC, 7.2, [legBack[0], [(legBack[0][0] + legBack[1][0]) * 0.55, (legBack[0][1] + legBack[1][1]) * 0.55]]);
    line(skinC, 5, [[(legBack[0][0] + legBack[1][0]) * 0.55, (legBack[0][1] + legBack[1][1]) * 0.55], legBack[1]]);
    line(ghost ? color : COL.white, 5.2, [legBack[1], legBack[2]]);   // 上まで引っ張り上げた白ソックス
    padShell(legBack[1], 4.4, ghost, color);   // 後ろひざのサポーター
    if (!ghost) {
      disc(COL.ink, legBack[2][0] + 2, legBack[2][1], 5);
      disc(COL.vermilion, legBack[2][0] + 2.5, legBack[2][1] - 0.5, 3.6);
    }

    // ---- 胴体（ダボッとした体操着ジャージ＋紺の短パン＋ちょっとぽっこり感） ----
    if (outline) line(COL.ink, 16.5, [[hx, hy + 2], [sx, sy + 1]]);
    line(jerseyC, 11.6, [[hx, hy], [sx, sy + 1]]);
    if (!ghost) {
      // 体操着のダサい2本白ライン＆紺のズボン腰
      line(COL.white, 1.8, [[sx - 3, sy + 4], [hx - 3, hy - 1]]);
      line(COL.white, 1.8, [[sx + 0.8, sy + 5], [hx + 0.8, hy]]);
      line(shortsC, 11.4, [[hx, hy + 1], [hx, hy + 4]]);
      line(COL.white, 2.2, [[hx - 5, hy + 1], [hx + 5, hy + 1]]);
    }

    // ---- 前の脚（短パン＋ひざサポーター＋長すぎる白ハイソックス＋運動靴） ----
    if (outline) line(COL.ink, 9.4, legFront);
    line(shortsC, 7.2, [legFront[0], [(legFront[0][0] + legFront[1][0]) * 0.55, (legFront[0][1] + legFront[1][1]) * 0.55]]);
    line(skinC, 5, [[(legFront[0][0] + legFront[1][0]) * 0.55, (legFront[0][1] + legFront[1][1]) * 0.55], legFront[1]]);
    line(ghost ? color : COL.white, 5.2, [legFront[1], legFront[2]]);
    if (!ghost) {
      // ソックスのダサい赤2本ライン
      const mx = (legFront[1][0] + legFront[2][0]) * 0.5, my = (legFront[1][1] + legFront[2][1]) * 0.5;
      line(COL.vermilion, 1.8, [[mx - 2.2, my], [mx + 2.2, my]]);
      disc(COL.ink, legFront[2][0] + 2, legFront[2][1], 5.2);
      disc(COL.vermilion, legFront[2][0] + 2.5, legFront[2][1] - 0.5, 3.8);
    }
    padShell(legFront[1], 4.7, ghost, color);  // 前ひざのサポーター（くっきり主張！）

    // ---- 前の腕（半袖ジャージ＋素腕＋ひじサポーター） ----
    if (outline) line(COL.ink, 8.6, armFront);
    line(jerseyC, 5.8, [armFront[0], [(armFront[0][0] + armFront[1][0]) * 0.5, (armFront[0][1] + armFront[1][1]) * 0.5]]);
    line(skinC, 4.3, [[(armFront[0][0] + armFront[1][0]) * 0.5, (armFront[0][1] + armFront[1][1]) * 0.5], armFront[1], armFront[2]]);
    padShell(armFront[1], 4.1, ghost, color);  // 前ひじのサポーター（くっきり主張！）
    if (!ghost) disc(skinC, armFront[2][0], armFront[2][1], 3.5);

    // ---- 頭：大きすぎる安全ヘルメット＋分厚いゴーグル＋あご紐＋必死な表情 ----
    const [hx0, hy0] = head;
    g.translate(hx0, hy0); g.scale(0.92, 0.92); g.translate(-hx0, -hy0);   // 細い体に合わせて少し小さく
    // 顔
    if (outline) disc(COL.ink, hx0 + 1, hy0 + 1, 11.5);
    disc(skinC, hx0 + 1, hy0 + 1, 9.2);

    // 大きくて野暮ったい安全ヘルメット（頭よりひと回りデカい黄色のドーム＋ツバ）
    g.save();
    g.fillStyle = ghost ? color : COL.helmet;
    g.strokeStyle = outline ? COL.ink : color;
    g.lineWidth = outline ? 3.4 : 1.5;
    g.beginPath();
    g.arc(hx0, hy0 - 2.5, 13.5, Math.PI * 0.98, -0.05);
    // 前に突き出たダサいツバ
    g.lineTo(hx0 + 17.5, hy0 - 3.5);
    g.lineTo(hx0 + 13, hy0 - 0.5);
    g.lineTo(hx0 - 13.5, hy0 - 1.5);
    g.closePath();
    g.fill(); g.stroke();
    if (!ghost) {
      // ヘルメットの通気穴＆白ストライプ
      line(COL.white, 2.8, [[hx0 - 8, hy0 - 11], [hx0 + 6, hy0 - 11.5]]);
      rr(COL.helmetShade, hx0 - 8, hy0 - 8.5, 6, 3, 1.5);
      rr(COL.helmetShade, hx0 + 1, hy0 - 8.5, 6, 3, 1.5);
      // あご紐（黒のV字ストラップ）
      line(COL.ink, 2.1, [[hx0 - 5, hy0 - 1], [hx0 - 1, hy0 + 10], [hx0 + 4, hy0 + 1]]);
    }
    g.restore();

    // ごついゴーグル（黒い太バンド＋白い厚フレーム＋大きい水色レンズ）
    line(ghost ? color : COL.ink, 4.2, [[hx0 - 12, hy0 + 0.5], [hx0 + 9, hy0 + 0.5]]);
    if (!ghost) {
      g.save();
      // 顔から少し飛び出すごついゴーグル本体
      rr(COL.ink, hx0 + 3.5, hy0 - 4.8, 10.5, 10.2, 4.2);
      rr(COL.white, hx0 + 4.8, hy0 - 3.6, 8.2, 7.8, 3.2);
      rr(COL.goggle, hx0 + 6.0, hy0 - 2.4, 5.8, 5.4, 2.2);
      // レンズの反射＋奥に透ける焦った小さな黒目
      disc(COL.ink, hx0 + 9.2, hy0 + 0.3, 1.2);
      line(COL.white, 1.4, [[hx0 + 7.2, hy0 - 1.5], [hx0 + 8.6, hy0 - 0.2]]);
      line(COL.ink, 1.8, [[hx0 + 4.5, hy0 + 6.4], [hx0 + 8.5, hy0 + 5.8]]);   // 口
      g.restore();
    }
    g.restore();
  }

  Object.assign(RUN, { figure });
})(window.RUN);
