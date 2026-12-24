// 画面の大きさ・カメラ・座標変換と、2Dで描く道具
(function (RUN) {
  'use strict';
  const G = RUN.G, V = RUN.V, { D, TOP, S, SH, RISE } = RUN;

  const cv = document.getElementById('c'), main = cv.getContext('2d');
  const S3 = window.STAGE3D || null, in3d = () => !!(S3 && S3.ready);   // index.html（3D版）のときだけ、世界と主人公を js/draw3d/ が描く

  // ---- 画面 ----
  V.W = 960; V.H = 540; V.k = 1; V.fy = 466; V.oy = 0; V.u = 1;
  function resize() {
    const r = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
    cv.width = w * r; cv.height = h * r; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const flip = V.W > V.H !== w > h;
    V.k = Math.min(w / 960, h / 540); V.u = 1 / V.k; V.W = w / V.k; V.H = h / V.k; V.k *= r;
    if (G.touch && flip) RUN.halt();
    V.fy = TOP + 4 * D + (V.H - 540) / 2;
    V.resized = true;
    if (S3) S3.resize(V.W, V.H, V.k, w, h, V.fy);
  }
  addEventListener('resize', resize);
  const camTarget = () => G.s.x - V.W / S * ((G.touch && V.W > V.H ? 0.26 : 0.2) - 0.09 * G.lead);
  const X = (x, z) => (x - G.cam) * S + z * SH;
  const rise = y => y > 0 ? y / (1 + y * 0.09) * RISE : (y || 0) * RISE;
  const Y = (z, y) => V.fy + V.oy - z * D - rise(y);

  // 描く道具。描く先のキャンバスごとに作る
  function pen(g) {
    function poly(c, ...p) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); }
    function line(c, w, pts, a) {
      g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = a === undefined ? 1 : a;
      g.beginPath(); for (const p of pts) g.lineTo(p[0], p[1]); g.stroke(); g.globalAlpha = 1;
    }
    function disc(c, x, y, r) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    function rr(c, x, y, w, h, r) { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }
    return { g, poly, line, disc, rr };
  }
  const mainPen = pen(main), { g, poly, line, disc, rr } = mainPen;
  const quad = (c, x0, x1, z0, z1) => poly(c, X(x0, z0), Y(z0), X(x1, z0), Y(z0), X(x1, z1), Y(z1), X(x0, z1), Y(z1));

  Object.assign(RUN, { camTarget, cv, in3d, Y, X, g, poly, line, disc, quad, rr, rise, S3, mainPen, pen, resize });
})(window.RUN);
