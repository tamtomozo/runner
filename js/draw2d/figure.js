// 主人公の体（2D版とメニューの絵）
(function (RUN) {
  'use strict';
  const { C } = SIM;
  const G = RUN.G, { COL, F, clamp, lerp, calm, g, disc, poly, line, rr, bodyPose } = RUN;

  // 焦りの汗マーク（かっこ悪い主人公用）
  function sweat(x, y, s0, plain) {   // plain: 黒いふちなし（3D版）
    g.save(); g.translate(x, y); g.scale(s0 || 1, s0 || 1);
    g.fillStyle = '#7CE8FF'; g.strokeStyle = COL.ink; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(0, -7); g.quadraticCurveTo(5, 1, 0, 5); g.quadraticCurveTo(-5, 1, 0, -7); g.closePath();
    g.fill(); if (!plain) g.stroke();
    disc(COL.white, -1, 1, 1.3);
    g.restore();
  }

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
    size = size || F;
    opts = opts || {};
    const ghost = !!opts.ghost;
    const reap = opts.reap || 0;
    const swing = opts.swing || 0;
    const glideT = opts.glideT || 0;
    const { lean, hipY, legs, arms, jumpOff, flexF, scX, scY, visY, bank } = bodyPose(pose, ph, speed, vy, opts);
    const limb = (x, y, a, b, l1, l2) => {
      const kx = x + Math.sin(a) * l1, ky = y + Math.cos(a) * l1;
      return [[x, y], [kx, ky], [kx + Math.sin(b) * l2, ky + Math.cos(b) * l2]];
    };

    g.save(); g.translate(px, py - jumpOff * size + visY * size); g.rotate(bank); g.scale(size * scX, size * scY);
    if (pose === 'stun' || pose === 'fall') { g.translate(0, -28); g.rotate(ph); g.translate(0, 28); }

    // ゴール後の上腕二頭筋アピール背後のださい集中線・後光
    if (pose === 'win' && !ghost) {
      const a0 = calm.matches ? 0 : G.clock * 1.4;
      g.save();
      g.translate(0, -34);
      g.globalAlpha = 0.18 + flexF * 0.14; disc(COL.gold, 0, 0, 44 + flexF * 8);
      for (let i = 0; i < 8; i++) {
        const a = a0 + i * Math.PI / 4;
        line(i % 2 ? COL.gold : COL.soul, 2.2, [[Math.cos(a) * 28, Math.sin(a) * 28], [Math.cos(a) * (46 + flexF * 10), Math.sin(a) * (46 + flexF * 10)]], 0.65);
      }
      g.restore();
    }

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

    // 滑空時のバタバタ風リング＆残量アーク
    if (pose === 'glide' && !ghost) {
      g.save();
      if (glideT > 0) {
        const frac = clamp(glideT / C.GLIDE_MAX, 0, 1);
        g.globalAlpha = 0.9; g.strokeStyle = COL.soul; g.lineWidth = 3.5; g.lineCap = 'round';
        g.beginPath(); g.arc(sx, sy + 4, 36, Math.PI * 0.65, Math.PI * 0.65 + Math.PI * 0.7 * frac); g.stroke();
      }
      g.restore();
    }

    // 帯電中（障害物突破パワー）はサポーター・全身が蒼白オーラでビカビカ光る
    if ((reap > 0 || swing > 0) && !ghost) {
      g.save();
      g.globalAlpha = 0.28 + 0.14 * Math.sin(G.clock * 22);
      disc(swing > 0 ? COL.blood : COL.soul, (hx + sx) * 0.5, (hy + sy) * 0.5, 29);
      g.restore();
    }

    // ---- 後ろの腕（半袖ジャージ＋素腕＋力こぶ＋ひじサポーター） ----
    if (outline) line(COL.ink, 10.5, armBack);
    line(jerseyC, 7.5, [armBack[0], [(armBack[0][0] + armBack[1][0]) * 0.5, (armBack[0][1] + armBack[1][1]) * 0.5]]);
    line(skinC, 5.5, [[(armBack[0][0] + armBack[1][0]) * 0.5, (armBack[0][1] + armBack[1][1]) * 0.5], armBack[1], armBack[2]]);
    if (pose === 'win' && !ghost) {
      const bx = lerp(armBack[0][0], armBack[1][0], 0.58), by = lerp(armBack[0][1], armBack[1][1], 0.58) - 2.6 - flexF * 1.4;
      const br = 3.2 + flexF * 2.2;
      disc(COL.ink, bx, by, br + 1.8); disc(skinC, bx, by, br); disc(COL.white, bx - 0.8, by - 1.2, br * 0.28);
    }
    padShell(armBack[1], 4.8, ghost, color);   // 後ろひじのサポーター
    if (!ghost) {
      if (pose === 'win') { disc(COL.ink, armBack[2][0], armBack[2][1], 5.4); disc(skinC, armBack[2][0], armBack[2][1], 4.0); }
      else disc(skinC, armBack[2][0], armBack[2][1], 3.3);
    }

    // ---- 後ろの脚（短パン＋ひざサポーター＋長すぎる白ハイソックス＋運動靴） ----
    if (outline) line(COL.ink, 11.5, legBack);
    line(shortsC, 9.5, [legBack[0], [(legBack[0][0] + legBack[1][0]) * 0.55, (legBack[0][1] + legBack[1][1]) * 0.55]]);
    line(skinC, 6.5, [[(legBack[0][0] + legBack[1][0]) * 0.55, (legBack[0][1] + legBack[1][1]) * 0.55], legBack[1]]);
    line(ghost ? color : COL.white, 6.8, [legBack[1], legBack[2]]);   // 上まで引っ張り上げた白ソックス
    padShell(legBack[1], 5.6, ghost, color);   // 後ろひざのサポーター
    if (!ghost) {
      disc(COL.ink, legBack[2][0] + 2, legBack[2][1], 5);
      disc(COL.vermilion, legBack[2][0] + 2.5, legBack[2][1] - 0.5, 3.6);
    }

    // ---- 胴体（ダボッとした体操着ジャージ＋紺の短パン＋ちょっとぽっこり感） ----
    if (outline) line(COL.ink, 21, [[hx, hy + 2], [sx, sy + 1]]);
    line(jerseyC, 15.5, [[hx, hy], [sx, sy + 1]]);
    if (!ghost) {
      // 体操着のダサい2本白ライン＆紺のズボン腰
      line(COL.white, 2.2, [[sx - 4, sy + 4], [hx - 4, hy - 1]]);
      line(COL.white, 2.2, [[sx + 1, sy + 5], [hx + 1, hy]]);
      line(shortsC, 15, [[hx, hy + 1], [hx, hy + 6]]);
      line(COL.white, 2.2, [[hx - 7, hy + 1], [hx + 7, hy + 1]]);
    }

    // ---- 前の脚（短パン＋ひざサポーター＋長すぎる白ハイソックス＋運動靴） ----
    if (outline) line(COL.ink, 11.5, legFront);
    line(shortsC, 9.5, [legFront[0], [(legFront[0][0] + legFront[1][0]) * 0.55, (legFront[0][1] + legFront[1][1]) * 0.55]]);
    line(skinC, 6.5, [[(legFront[0][0] + legFront[1][0]) * 0.55, (legFront[0][1] + legFront[1][1]) * 0.55], legFront[1]]);
    line(ghost ? color : COL.white, 6.8, [legFront[1], legFront[2]]);
    if (!ghost) {
      // ソックスのダサい赤2本ライン
      const mx = (legFront[1][0] + legFront[2][0]) * 0.5, my = (legFront[1][1] + legFront[2][1]) * 0.5;
      line(COL.vermilion, 1.8, [[mx - 3, my], [mx + 3, my]]);
      disc(COL.ink, legFront[2][0] + 2, legFront[2][1], 5.2);
      disc(COL.vermilion, legFront[2][0] + 2.5, legFront[2][1] - 0.5, 3.8);
    }
    padShell(legFront[1], 6.0, ghost, color);  // 前ひざのサポーター（くっきり主張！）

    // ---- 前の腕（半袖ジャージ＋素腕＋力こぶ＋ひじサポーター） ----
    if (outline) line(COL.ink, 10.5, armFront);
    line(jerseyC, 7.5, [armFront[0], [(armFront[0][0] + armFront[1][0]) * 0.5, (armFront[0][1] + armFront[1][1]) * 0.5]]);
    line(skinC, 5.5, [[(armFront[0][0] + armFront[1][0]) * 0.5, (armFront[0][1] + armFront[1][1]) * 0.5], armFront[1], armFront[2]]);
    if (pose === 'win' && !ghost) {
      // 上腕二頭筋の力こぶアピール！（ムキッと膨らんでキラリ）
      const bx = lerp(armFront[0][0], armFront[1][0], 0.58), by = lerp(armFront[0][1], armFront[1][1], 0.58) - 2.6 - flexF * 1.6;
      const br = 3.5 + flexF * 2.5;
      disc(COL.ink, bx, by, br + 1.8); disc(skinC, bx, by, br); disc(COL.white, bx - 0.8, by - 1.3, br * 0.3);
      if (flexF > 0.65) {
        const sr = 5.5 + (flexF - 0.65) * 10;
        poly(COL.gold, bx, by - sr, bx + sr * 0.25, by - sr * 0.25, bx + sr, by, bx + sr * 0.25, by + sr * 0.25,
          bx, by + sr, bx - sr * 0.25, by + sr * 0.25, bx - sr, by, bx - sr * 0.25, by - sr * 0.25);
      }
    }
    padShell(armFront[1], 5.2, ghost, color);  // 前ひじのサポーター（くっきり主張！）
    if (!ghost) {
      if (pose === 'win') { disc(COL.ink, armFront[2][0], armFront[2][1], 5.6); disc(skinC, armFront[2][0], armFront[2][1], 4.2); }
      else disc(skinC, armFront[2][0], armFront[2][1], 3.5);
    }

    // ---- 頭：大きすぎる安全ヘルメット＋分厚いゴーグル＋あご紐＋必死な表情 ----
    const [hx0, hy0] = head;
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
      rr(reap > 0 ? COL.soul : COL.goggle, hx0 + 6.0, hy0 - 2.4, 5.8, 5.4, 2.2);
      // レンズの反射＋奥に透ける焦った小さな黒目
      disc(COL.ink, hx0 + 9.2, hy0 + 0.3, 1.2);
      line(COL.white, 1.4, [[hx0 + 7.2, hy0 - 1.5], [hx0 + 8.6, hy0 - 0.2]]);
      // 必死・パニック・ノリノリ・大喜びの口元
      if (pose === 'win' || pose === 'skate') {
        // 「へいへーい♪」／大喜びの満面の開口スマイル
        disc(COL.ink, hx0 + 6.5, hy0 + 6.1, 3.2);
        disc(COL.vermilion, hx0 + 6.5, hy0 + 6.3, 2.5);
        line(COL.white, 1.4, [[hx0 + 4.4, hy0 + 4.9], [hx0 + 8.6, hy0 + 4.9]]);
      } else if (pose === 'glide' || pose === 'air' || (pose === 'set' && G.countNum === 1)) {
        // 「うわぁぁ！」と焦る丸い口
        disc(COL.ink, hx0 + 6.5, hy0 + 6.2, 2.3);
        disc(COL.vermilion, hx0 + 6.5, hy0 + 6.7, 1.3);
      } else {
        line(COL.ink, 1.8, [[hx0 + 4.5, hy0 + 6.4], [hx0 + 8.5, hy0 + 5.8]]);
      }
      // 緊張・パニック・全力力み時の汗マーク（スタンディングスタート「1」、滑空、ゴール力こぶ全力時）
      if ((pose === 'set' && G.countNum === 1) || pose === 'glide' || (pose === 'win' && flexF > 0.55)) {
        const sb = calm.matches ? 0 : Math.sin(G.clock * 16) * 2;
        sweat(hx0 - 14, hy0 - 6 + sb, 0.95);
      }
      g.restore();
    }
    g.restore();
    return [px + sx * size * scX, py - jumpOff * size + visY * size + (sy - 2) * size * scY];
  }

  Object.assign(RUN, { figure, sweat });
})(window.RUN);
