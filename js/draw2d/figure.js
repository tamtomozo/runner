// マップとメニューに出す、小さな主人公の絵（走る・立つ）。opts.who: 0 = 疲れたサラリーマン、1 = やる気のないOL。コースを走る主人公は js/draw3d/hero.js
(function (RUN) {
  'use strict';
  const { COL, g, disc, line, rr, poly, bodyPose } = RUN;

  function figure(px, py, pose, ph, speed, vy, color, outline, size, opts) {
    opts = opts || {};
    const ghost = !!opts.ghost, of = c => ghost ? color : c;
    const { lean, nod, hipY, legs, arms, jumpOff, scX, scY, visY, bank } = bodyPose(pose, ph, speed, vy, opts);
    const limb = (x, y, a, b, l1, l2) => {
      const kx = x + Math.sin(a) * l1, ky = y + Math.cos(a) * l1;
      return [[x, y], [kx, ky], [kx + Math.sin(b) * l2, ky + Math.cos(b) * l2]];
    };
    function drawOl() {
      const arm = (p, front) => {   // 肩はブラウス、ずり落ちたカーディガンのそでが指先まで
        if (outline) line(COL.ink, 8.8, p);
        line(of(COL.white), 5.6, [p[0], part(p[0], p[1], 0.4)]); line(of(front ? COL.cardi : COL.cardiShade), 6.4, [part(p[0], p[1], 0.42), p[1], part(p[1], p[2], 0.94)]);
        if (!ghost) disc(COL.skin, p[2][0], p[2][1] + 0.6, 2.3);
      };
      const leg = p => {   // 細い脚と、オフィスサンダル
        const [x, y] = p[2];
        if (outline) { line(COL.ink, 8, p); line(COL.ink, 7.6, [[x - 2, y + 1], [x + 6, y + 1.4]]); }
        line(of(COL.tights), 4.8, p); line(of(COL.white), 3.4, [[x - 2.4, y + 2.2], [x + 6.2, y + 2.4]]); if (!ghost) line(COL.sandal, 3, [[x + 1.6, y - 0.6], [x + 4, y + 1]]);
      };
      const nx = Math.cos(lean), ny = Math.sin(lean), at = (t, o) => { const [x, y] = part([sx, sy], [hx, hy], t); return [x + nx * o, y + ny * o]; };
      // 奥の手に提げたコンビニ袋
      const [bx, by] = armBack[2];
      g.save(); g.translate(bx, by); g.rotate(-arms[1][1] * 0.3);
      if (outline) { line(COL.ink, 4, [[-3, 7], [0, 0], [3, 7]]); disc(COL.ink, 0, 13, 9); }
      line(of(COL.white), 1.6, [[-3, 7], [0, 0], [3, 7]]); disc(of(COL.white), 0, 13, 7.2); if (!ghost) line(COL.shop, 3, [[-5.6, 14.5], [5.6, 14.5]]);
      g.restore();
      arm(armBack, false); leg(legBack);
      if (outline) line(COL.ink, 15, [[hx, hy], [sx, sy + 1]]);
      line(of(COL.white), 10.4, [part([sx, sy], [hx, hy], 0.7), [sx, sy + 1]]);
      leg(legFront);
      // 前後の太ももに合わせて広がるスカート
      const k = [legFront, legBack].map(p => part(p[0], p[1], 0.85)).sort((a, b) => a[0] - b[0]), hem = Math.max(k[0][1], k[1][1]) + 1;
      const skirt = [...at(0.72, -5.4), ...at(0.72, 5.6), k[1][0] + 5, hem - 0.5, k[0][0] - 5, hem];
      if (outline) { g.strokeStyle = COL.ink; g.lineWidth = 3.6; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < 8; i += 2) g.lineTo(skirt[i], skirt[i + 1]); g.closePath(); g.stroke(); }
      poly(of(COL.skirt), ...skirt);
      poly(of(COL.cardi), ...at(0.28, -6.6), ...at(0.3, 0.5), ...at(1.02, 1.5), ...at(1.06, -7));   // カーディガンの後ろ身ごろ
      if (!ghost) {   // 社員証
        const [cx, cy] = at(0.55, 5); line(COL.cord, 1.5, [at(-0.02, 1), [cx, cy]]); line(COL.cord, 1.5, [at(-0.02, 4), [cx, cy]]); rr(COL.white, cx - 2.6, cy, 5.2, 6.6, 1); rr(COL.cord, cx - 1.4, cy + 1.4, 2.8, 2.4, 0.5);
      }
      arm(armFront, true);
      // ---- 頭: 斜め上を向き、口は開いたまま。結んだ髪は下へ垂れる ----
      const a = lean * 0.4 + nod * 1.05;
      g.translate(sx + 2 - Math.sin(-a) * 2, sy - 13.5); g.rotate(a); g.scale(0.95, 0.95);
      g.save(); g.translate(-9.5, 2); g.rotate(-a + (pose === 'run' ? 0.7 + 0.3 * Math.sin(ph * 2) : 0.12));
      const tail = [0, -2, -5, 4, -5, 11, -1, 18, 3, 10, 3.4, 2];
      if (outline) { g.strokeStyle = COL.ink; g.lineWidth = 3.6; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < tail.length; i += 2) g.lineTo(tail[i], tail[i + 1]); g.closePath(); g.stroke(); }
      poly(of(COL.olHair), ...tail); g.restore();
      if (outline) disc(COL.ink, 0.6, -0.6, 12.2);
      disc(of(COL.olHair), 0, -1, 10.6);
      if (!ghost) {
        disc(COL.skin, 2.6, 1.2, 8.4); disc(COL.skin, 11, 1.4, 1.4);
        poly(COL.olHair, -4, -8, 5, -9.6, 10, -5.5, 5.5, -5.6, 2, -2.5, 1.6, 4, -0.6, 10.5, -4.4, 8);
        disc(COL.sandal, -9.6, 1.6, 2.4);
        disc(COL.white, 6.9, 0, 2.6); disc(COL.ink, 7.9, -0.4, 1.2); g.fillStyle = COL.skin; g.beginPath(); g.arc(6.9, -0.2, 2.9, Math.PI, 0); g.fill(); line(COL.ink, 1.5, [[4, 0.2], [9.6, -0.4]]);
        g.fillStyle = COL.ink; g.beginPath(); g.ellipse(7.4, 6.2, 2.3, 2.7, 0.2, 0, 7); g.fill(); g.fillStyle = COL.blood; g.beginPath(); g.ellipse(7.2, 7.4, 1.5, 1.2, 0.2, 0, 7); g.fill();
      }
      poly(of(COL.olHair), -6, -9, -3, -14.5, 0, -10.5, 4, -13, 4, -8.5);
    }

    const part = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

    g.save(); g.translate(px, py - jumpOff * size + visY * size); g.rotate(bank); g.scale(size * scX, size * scY);
    const hx = -2, hy = -hipY, sx = hx + Math.sin(lean) * 25, sy = hy - Math.cos(lean) * 25;
    const drop = lean * 0.55 + nod, head = [sx + Math.sin(drop) * 15 + 2, sy - Math.cos(drop) * 14 + 1];   // 猫背で、頭が前に落ちる
    const [armFront, armBack] = arms.map(a => limb(sx, sy + 3, a[0], a[1], 13, 12)), [legFront, legBack] = legs.map(a => limb(hx, hy, a[0], a[1], 16, 17));

    if (opts.who) { drawOl(); g.restore(); return; }

    const drawArm = (p, c) => {   // 上着のそで、シャツの袖口、手
      if (outline) line(COL.ink, 9.4, p);
      line(of(c), 6.4, [p[0], p[1], part(p[1], p[2], 0.72)]);
      if (!ghost) { line(COL.white, 5.4, [part(p[1], p[2], 0.76), part(p[1], p[2], 0.84)]); disc(COL.skin, p[2][0], p[2][1], 3.2); }
    };
    const drawLeg = (p, c) => {   // よれたズボンと革靴
      if (outline) line(COL.ink, 10.4, p);
      line(of(c), 7.4, [p[0], p[1], part(p[1], p[2], 0.86)]);
      const [x, y] = p[2];
      if (outline) line(COL.ink, 8.4, [[x - 1, y], [x + 6, y + 0.6]]);
      line(of(COL.shoe), 5.4, [[x - 1, y], [x + 6, y + 0.6]]);
    };

    // 奥の手に提げた、書類のはみ出たカバン
    const [bx, by] = armBack[2];
    g.save(); g.translate(bx, by); g.rotate(-arms[1][1] * 0.25);
    if (outline) rr(COL.ink, -10.5, 2.5, 21, 16, 3.5);
    if (!ghost) { poly(COL.white, -6, 5, -7.5, 0.5, -2.5, -0.5, -1.5, 5); poly(COL.white, 3, 5, 4.5, -0.5, 8.5, 1, 7, 5); }
    rr(of(COL.bag), -8.8, 4.2, 17.6, 12.6, 2); if (!ghost) { rr(COL.bagShade, -8.8, 4.2, 17.6, 5, 2); rr(COL.gold, -1.6, 7.6, 3.2, 3.2, 0.8); }
    g.restore();
    drawArm(armBack, COL.suitShade);
    drawLeg(legBack, COL.suitShade);

    // 上着と、前からのぞくシャツ
    if (outline) line(COL.ink, 17, [[hx, hy + 2], [sx, sy + 1]]);
    line(of(COL.suit), 12.2, [[hx, hy + 1], [sx, sy + 1]]);
    drawLeg(legFront, COL.pants);
    if (!ghost) {
      const nx = Math.cos(lean), ny = Math.sin(lean), at = (t, o) => { const [x, y] = part([sx, sy], [hx, hy], t); return [x + nx * o, y + ny * o]; };
      poly(COL.white, ...at(-0.12, 0.5), ...at(-0.1, 6), ...at(0.95, 6), ...at(1.12, 4.6), ...at(0.55, 3));
      line(COL.suitShade, 1.6, [at(-0.12, 0.5), at(0.55, 3), at(1.05, 4)]);
      // 緩んで垂れたネクタイ
      const [tx, ty] = at(0.12, 5);
      line(COL.tie, 2.4, [at(-0.08, 1.5), [tx, ty]]); poly(COL.tie, tx - 1.4, ty, tx + 1.4, ty, tx + 3, ty + 12, tx + 0.6, ty + 15.5, tx - 2, ty + 12);
    }
    drawArm(armFront, COL.suit);

    // ---- 頭：ボサボサの髪、冷却シート、ずれたメガネ、半開きの目とクマ ----
    g.translate(head[0], head[1]); g.rotate(drop * 0.6); g.scale(0.95, 0.95);
    const hair = [-9, 3, -13.5, 3.5, -10.5, -1, -15.5, -3, -11, -5.5, -14, -10.5, -8.5, -9.5, -8.5, -15, -4, -11.5, -1, -17.5, 1.5, -11.8, 6.5, -14.5, 7, -9.5, 11, -8.5, 8.5, -5, 3, -6, -1, -2, -3, 4];
    if (outline) { disc(COL.ink, 1, 0, 11.6); g.strokeStyle = COL.ink; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < hair.length; i += 2) g.lineTo(hair[i], hair[i + 1]); g.closePath(); g.stroke(); }
    disc(of(COL.skin), 1, 0, 9.6);
    if (!ghost) {
      g.globalAlpha = 0.45; g.fillStyle = COL.bruise; g.beginPath(); g.arc(1, 0, 9.6, 0.35, 1.9); g.closePath(); g.fill(); g.globalAlpha = 1;   // 無精ひげ
      disc(COL.skin, 10.8, 1.6, 2);
    }
    poly(of(COL.hair), ...hair);
    if (!ghost) {
      disc(COL.skin, -2.5, 1.4, 2.2);
      g.save(); g.translate(6.6, -5.6); g.rotate(0.45); rr(COL.sheet, -3.6, -2, 7.2, 4, 1.4); g.restore();
      g.globalAlpha = 0.85; line(COL.bruise, 2.2, [[4.4, 4], [8.4, 4.3]]); g.globalAlpha = 1;
      disc(COL.white, 6.6, 0.9, 2.7); disc(COL.ink, 7.6, 1.7, 1.2);
      g.fillStyle = COL.skin; g.beginPath(); g.arc(6.6, 0.7, 3, Math.PI, 0); g.fill(); line(COL.ink, 1.3, [[3.8, 1], [9.4, 0.6]]);
      g.strokeStyle = COL.ink; g.lineWidth = 1.4; g.beginPath(); g.arc(6.8, 1.7, 3.9, 0, 7); g.stroke(); line(COL.ink, 1.4, [[3, 1.4], [-2.5, 0]]);
      line(COL.ink, 1.6, [[4.8, 7.6], [6.6, 6.8], [8.2, 7.4]]);
    }
    g.restore();
  }

  Object.assign(RUN, { figure });
})(window.RUN);
