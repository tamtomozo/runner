// 画面表示とメニューで使う図記号
(function (RUN) {
  'use strict';
  const { C } = SIM;
  const G = RUN.G, { COL, FONT, g, poly, line, disc, rr, isFrozen, pad } = RUN;

  // 下部マップ用：追走する死神ミニアイコン（フード＋骸骨＋大鎌）
  function trainIcon(x, y) {
    // 後ろへなびくマント
    poly('#251B3B', x - 16, y + 6, x - 4, y - 9, x + 6, y - 2, x + 2, y + 8);
    // フードと骸骨
    disc(COL.ink, x, y - 2, 8.5);
    disc(COL.bone, x + 1.5, y - 2, 5);
    disc(isFrozen() ? COL.soul : COL.blood, x + 3.2, y - 2.5, 2);
    // ミニ大鎌
    line(COL.boneShade, 2, [[x - 6, y + 7], [x + 9, y - 10]]);
    g.strokeStyle = isFrozen() ? COL.soul : COL.metal; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(x + 9, y - 10); g.quadraticCurveTo(x + 17, y - 6, x + 14, y + 4); g.stroke();
  }

  // 死神の顔
  function portrait(x, y, s, col) {
    g.save(); g.translate(x, y); g.scale(s, s);
    const hood = [-31, 27, -27, -12, -9, -31, 13, -29, 28, -9, 27, 25, 9, 32, -14, 32];
    poly('#33264F', ...hood);
    line(col, 2.5, [...Array(9).keys()].map(i => [hood[i % 8 * 2], hood[i % 8 * 2 + 1]]), 0.8);
    disc(COL.ink, 4, 3, 19);
    disc(COL.bone, 7, 0, 13); poly(COL.bone, -1, 7, 17, 7, 14, 19, 2, 19);
    for (const o of [4, 9, 13]) line(COL.ink, 1.6, [[o - 1, 13], [o - 1, 19]]);
    for (const o of [2, 13]) { disc(COL.ink, o, 0, 4.6); disc(col, o + 0.6, 0, 3); }
    g.restore();
  }

  // ---- 図記号 UI（ゴシック・ダーク調） ----
  function keycap(x, y, w, hot) {
    rr(COL.boneShade, x - w / 2 - 3, y - 20, w + 6, 44, 10);
    rr(hot ? COL.blood : '#1D172E', x - w / 2, y - 17, w, 34, 8);
  }
  function arrow(x, y, a, c) {
    g.save(); g.translate(x, y); g.rotate(a);
    line(c || COL.bone, 4.5, [[-8, 0], [8, 0]]); line(c || COL.bone, 4.5, [[2, -6], [8, 0], [2, 6]]);
    g.restore();
  }
  function jumpArc(x, y) {
    // 跳躍＋滑空の軌跡を示す図記号
    const p = [];
    for (let i = 0; i <= 10; i++) p.push([x - 28 + i * 5.6, y - Math.sin(i / 10 * Math.PI) * 26]);
    line(COL.bone, 4.5, p);
    line(COL.soul, 4, [[x + 16, y - 9], [x + 28, y - 1], [x + 31, y - 14]]);
  }
  function jumpKey(x, y, hot) {
    if (G.touch) finger(x, y - 12, hot);
    else if (pad.on) { disc(COL.boneShade, x, y, 21); disc(hot ? COL.blood : '#1D172E', x, y, 18); disc(COL.bone, x, y, 6); }
    else { keycap(x, y, 130, hot); line(COL.bone, 4, [[x - 24, y - 1], [x - 24, y + 6], [x + 24, y + 6], [x + 24, y - 1]]); }
  }
  function finger(x, y, hot) {
    disc(COL.boneShade, x, y + 6, hot ? 25 : 21); disc(hot ? COL.blood : '#1D172E', x, y + 6, hot ? 22 : 18);
    rr(COL.ink, x - 11, y - 4, 22, 46, 11); rr(COL.ink, x - 15, y + 20, 38, 32, 12);
    rr(COL.bone, x - 11, y + 24, 30, 24, 8); rr(COL.bone, x - 7, y, 14, 40, 7);
  }
  function retryIcon(x, y, r, c) {
    c = c || COL.bone; g.strokeStyle = c; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r, -0.6, 4.4); g.stroke();
    const ex = x + Math.cos(-0.6) * r, ey = y + Math.sin(-0.6) * r;
    poly(c, ex - 12, ey + 1, ex + 9, ey + 5, ex + 5, ey - 15);
  }
  function crown(x, y, c) { poly(c, x - 15, y + 10, x - 17, y - 9, x - 7, y, x, y - 13, x + 7, y, x + 17, y - 9, x + 15, y + 10); }
  function gear(x, y, c) {
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(c, 6, [[x + Math.cos(a) * 9, y + Math.sin(a) * 9], [x + Math.cos(a) * 13, y + Math.sin(a) * 13]]); }
    g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke();
  }
  function eye(x, y, open, c) {
    g.strokeStyle = c; g.lineWidth = 4.5; g.beginPath(); g.moveTo(x - 24, y); g.quadraticCurveTo(x, y - 27, x + 24, y); g.quadraticCurveTo(x, y + 27, x - 24, y); g.stroke();
    disc(open ? COL.soul : c, x, y, 7);
    if (!open) { line('#1B152C', 13, [[x - 20, y + 18], [x + 20, y - 18]]); line(COL.blood, 5.5, [[x - 20, y + 18], [x + 20, y - 18]]); }
  }
  function trash(x, y, c) {
    line(c, 4.5, [[x - 18, y - 15], [x + 18, y - 15]]); line(c, 4.5, [[x - 6, y - 16], [x - 6, y - 22], [x + 6, y - 22], [x + 6, y - 16]]);
    line(c, 4.5, [[x - 14, y - 14], [x - 11, y + 20], [x + 11, y + 20], [x + 14, y - 14]]);
    for (const o of [-4.5, 4.5]) line(c, 3.5, [[x + o, y - 5], [x + o, y + 11]]);
  }
  function digits(t, x, y, size, c) {
    g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px ${FONT}`; g.fillText((t / C.PACE).toFixed(2), x, y);
  }
  // 自己ベストとの差。d は縮めた時間。速ければ青緑の −、遅ければ赤の + で出す（記録は時間なので、小さいほどよい）
  const gainCol = d => { const v = Math.round(d / C.PACE * 100); return v > 0 ? COL.soul : v < 0 ? '#FF5A70' : COL.bone; };
  function gain(d, x, y, size) {
    const v = Math.round(d / C.PACE * 100) / 100;
    g.fillStyle = gainCol(d); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px ${FONT}`;
    g.fillText((v > 0 ? '−' : v < 0 ? '+' : '±') + Math.abs(v).toFixed(2), x, y);
  }

  Object.assign(RUN, { gain, gainCol, eye, trash, trainIcon, portrait, keycap, arrow, jumpArc, jumpKey, finger, retryIcon, crown, gear, digits });
})(window.RUN);
