// オプションに出す、ゴーストの小さな印（走る主人公の影絵）。who: 0 = 疲れたサラリーマン、1 = やる気のないOL
(function (RUN) {
  'use strict';
  const { g, disc, line, rr, poly, bodyPose } = RUN;

  const part = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const limb = (x, y, [a, b], l1, l2) => {
    const kx = x + Math.sin(a) * l1, ky = y + Math.cos(a) * l1;
    return [[x, y], [kx, ky], [kx + Math.sin(b) * l2, ky + Math.cos(b) * l2]];
  };
  function runnerIcon(px, py, size, c, who) {
    const { lean, nod, hipY, legs, arms } = bodyPose('run', 0.9, 10, 1, { ghost: true, who });
    const hx = -2, hy = -hipY, sx = hx + Math.sin(lean) * 25, sy = hy - Math.cos(lean) * 25;
    const armP = arms.map(a => limb(sx, sy + 3, a, 13, 12)), legP = legs.map(a => limb(hx, hy, a, 16, 17));
    g.save(); g.translate(px, py); g.scale(size, size);
    g.save(); g.translate(...armP[1][2]); g.rotate(-arms[1][1] * (who ? 0.3 : 0.25));   // 奥の手に提げたカバン（OLはコンビニ袋）
    if (who) { line(c, 1.6, [[-3, 7], [0, 0], [3, 7]]); disc(c, 0, 13, 7.2); } else rr(c, -8.8, 4.2, 17.6, 12.6, 2);
    g.restore();
    for (const p of armP) line(c, 6.4, who ? [p[0], p[1], part(p[1], p[2], 0.94)] : [p[0], p[1], part(p[1], p[2], 0.72)]);
    for (const p of legP) {
      const [x, y] = p[2];
      line(c, who ? 4.8 : 7.4, who ? p : [p[0], p[1], part(p[1], p[2], 0.86)]);
      line(c, who ? 3.4 : 5.4, who ? [[x - 2.4, y + 2.2], [x + 6.2, y + 2.4]] : [[x - 1, y], [x + 6, y + 0.6]]);
    }
    line(c, 12.2, [[hx, hy + 1], [sx, sy + 1]]);
    if (who) {
      const nx = Math.cos(lean), ny = Math.sin(lean), at = (t, o) => { const [x, y] = part([sx, sy], [hx, hy], t); return [x + nx * o, y + ny * o]; };
      const k = legP.map(p => part(p[0], p[1], 0.85)).sort((a, b) => a[0] - b[0]), hem = Math.max(k[0][1], k[1][1]) + 1, a = lean * 0.4 + nod * 1.05;
      poly(c, ...at(0.72, -5.4), ...at(0.72, 5.6), k[1][0] + 5, hem - 0.5, k[0][0] - 5, hem);   // スカート
      g.translate(sx + 2 + Math.sin(a) * 2, sy - 13.5); g.rotate(a); g.scale(0.95, 0.95);
      g.save(); g.translate(-9.5, 2); g.rotate(-a + 0.7 + 0.3 * Math.sin(1.8)); poly(c, 0, -2, -5, 4, -5, 11, -1, 18, 3, 10, 3.4, 2); g.restore();   // 結んだ髪
      disc(c, 0, -1, 10.6); poly(c, -6, -9, -3, -14.5, 0, -10.5, 4, -13, 4, -8.5);
    } else {
      const drop = lean * 0.55 + nod;   // 猫背で、頭が前に落ちる
      g.translate(sx + Math.sin(drop) * 15 + 2, sy - Math.cos(drop) * 14 + 1); g.rotate(drop * 0.6); g.scale(0.95, 0.95);
      disc(c, 1, 0, 9.6); poly(c, -9, 3, -13.5, 3.5, -10.5, -1, -15.5, -3, -11, -5.5, -14, -10.5, -8.5, -9.5, -8.5, -15, -4, -11.5, -1, -17.5, 1.5, -11.8, 6.5, -14.5, 7, -9.5, 11, -8.5, 8.5, -5, 3, -6, -1, -2, -3, 4);
    }
    g.restore();
  }

  Object.assign(RUN, { runnerIcon });
})(window.RUN);
