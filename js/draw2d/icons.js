// 画面表示とメニューで使う図記号
(function (RUN) {
  'use strict';
  const { C } = SIM;
  const G = RUN.G, { COL, FONT, g, poly, line, disc, rr, calm, pad } = RUN;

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
  // マップ: 点をつないだ道
  function mapIcon(x, y, s, c) {
    g.save(); g.translate(x, y); g.scale(s, s);
    line(c, 4, [[-15, 9], [0, -9], [15, 6]]); for (const [a, b] of [[-15, 9], [0, -9], [15, 6]]) disc(c, a, b, 6.5);
    g.restore();
  }
  // 錠。lift: 0 で閉じ、1 で掛け金が外れる
  function lock(x, y, s, c, lift) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.strokeStyle = c; g.lineWidth = 5; g.lineCap = 'round';
    g.save(); g.translate(0, -4 - lift * 7); g.rotate(-lift * 0.25); g.beginPath(); g.arc(0, -5, 9, Math.PI, 0); g.lineTo(9, 3 - lift * 5); g.moveTo(-9, -5); g.lineTo(-9, 3); g.stroke(); g.restore();
    rr(c, -15, -2, 30, 23, 5); disc('#140F24', 0, 7, 3.6); line('#140F24', 3, [[0, 8], [0, 14]]);
    g.restore();
  }
  // 自己ベストとの差。d は縮めた時間。速ければ青緑の −、遅ければ赤の + で出す（記録は時間なので、小さいほどよい）
  const gainCol = d => { const v = Math.round(d / C.PACE * 100); return v > 0 ? COL.soul : v < 0 ? '#FF5A70' : COL.bone; };
  function gain(d, x, y, size) {
    const v = Math.round(d / C.PACE * 100) / 100;
    g.fillStyle = gainCol(d); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px ${FONT}`;
    g.fillText((v > 0 ? '−' : v < 0 ? '+' : '±') + Math.abs(v).toFixed(2), x, y);
  }

  // 魂。残り時間の横に出す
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
  // 「魂」のエナジードリンク。パワーアップ中に、残り時間の横に出す
  function drinkIcon(x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(calm.matches ? 0.1 : 0.1 + Math.sin(G.clock * 9) * 0.08);
    rr('#D5DCEC', -10, -19, 20, 38, 4); rr(COL.gold, -12, -15, 24, 30, 3); rr('#1C2C6E', -12, -12, 24, 24, 1);
    g.fillStyle = COL.soul; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 20px "Yu Gothic","Hiragino Sans","Noto Sans JP",sans-serif`; g.fillText('魂', 0, 1);
    g.restore();
  }
  Object.assign(RUN, { drinkIcon, drawSoulIcon, lock, gain, gainCol, eye, trash, mapIcon, keycap, arrow, jumpArc, jumpKey, finger, retryIcon, crown, gear, digits });
})(window.RUN);
