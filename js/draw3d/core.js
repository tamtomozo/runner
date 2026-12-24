// 3D描画の共通部分: 部品の入れ物（kits）と、置く・ずらす・色を付ける道具
//
// 3D描画のファイルは window.STAGE3D（中では S3）を通してつながる。ゲーム側から呼ぶのは setup / resize / draw だけ
//   S3.ready  使えないとき（WebGL なし・読み込み前・途中で失われた）は false で、ゲーム側が全部2Dで描く
//   S3.V      描画の状態: P = 1マスの寸法、W, H, fy = 画面、winA, winB = 部品を並べてある範囲（列）
window.STAGE3D = {
  ready: false, V: {},
  sky: document.getElementById('sky').getContext('2d'),   // 奥のキャンバス。空はゲーム側が2Dで描く
  hero: null,                                             // 主人公の頭と首の画面上の位置
};
(function (S3) {
  'use strict';
  const T = window.THREE;
  const V = S3.V;

  const HORIZON = 4.5;                      // 遠景の足元の奥行き
  // 遠景。par = カメラに対する動きの割合、per = くり返しの幅、push = 視線方向へ奥に押す量、list = [部品, x, 倍率]
  const LAYERS = [
    { par: 0.05, per: 7, push: 9, amt: 0.86, cool: '#1C1533', hot: '#3A0F24', list: [['Peaks', 3.5, 1]] },
    { par: 0.09, per: 11.2, push: 7, amt: 0.7, cool: '#241B42', hot: '#300C1E', list: [['Cathedral', 2.6, 1], ['Cathedral', 8.4, 0.66]] },
    { par: 0.18, per: 13, push: 4, amt: 0.42, cool: '#150F26', hot: '#260A18', list: [['Ruin', 0.7, 1], ['TreeA', 2.5, 1], ['Graves', 3.8, 1], ['Crypt', 5.5, 1], ['TreeB', 7.2, 0.95], ['Graves', 8.6, -1], ['Ruin', 10.1, -0.85], ['TreeA', 11.8, -0.8]] },
  ];
  const layerOf = {};
  LAYERS.forEach(l => l.list.forEach(([n]) => { layerOf[n] = l; }));

  V.P = null; V.W = 960; V.H = 540; V.fy = 466;
  V.renderer = null; V.scene = null; V.camera = null; V.hemi = null; V.moon = null; V.loaded = false;
  const kits = {}, rigs = {}, time = { value: 0 };
  const reap = { t: { value: 0 }, rim: { value: new T.Color() }, ice: { value: 0 } };   // 死神の材質が共有する値
  const portalC = { value: new T.Color() }, mistC = { value: new T.Color() };
  const heroRim = { value: new T.Color() }, heroLens = { value: new T.Color() }, heroScale = { value: new T.Vector3(1, 1, 1) }, ghostC = { value: new T.Color() };
  V.winA = NaN; V.winB = NaN;
  const C3 = h => new T.Color(h);
  const SOUL = C3('#5EF2E8'), BLOOD = C3('#E0243C'), PAD = C3('#C77BFF'), GOLD = C3('#FFD15C'), LENS = C3('#8BE8FF');
  // 使い方: clear で空にし、put で並べ、flush で GPU へ送る（使う分だけ）
  const clear = names => { for (const n of names) kits[n].n = 0; };
  const send = (b, len) => { b.clearUpdateRanges(); b.addUpdateRange(0, len); b.needsUpdate = true; };
  function flush(names) {
    for (const n of names) for (const m of kits[n].list) {
      m.count = kits[n].n; m.visible = m.count > 0;   // 1つも無い部品は描画の対象から外す
      if (!m.visible) continue;
      send(m.instanceMatrix, m.count * 16);
      if (m.instanceColor) send(m.instanceColor, m.count * 3);
    }
  }
  function put(name, mat, color) {
    const q = kits[name]; if (q.n >= q.cap) return;
    for (const m of q.list) { m.setMatrixAt(q.n, mat); if (color && m.instanceColor) m.setColorAt(q.n, color); }
    q.n++;
  }
  const M = new T.Matrix4(), M2 = new T.Matrix4(), M3 = new T.Matrix4(), col = new T.Color();
  // マスの中心 (x, z) に、上から見て turn × 90度まわして置く
  const at = (x, z, y, turn) => M.makeRotationY((turn || 0) * Math.PI / 2).setPosition(x, y || 0, -z);
  // 画面上の同じ場所のまま、視線方向へ d だけ奥（負なら手前）にずらす。前後関係だけが変わる
  const pushed = (x, y, z, d) => M.makeTranslation(x - d * V.P.SH / V.P.S, y - d * V.P.D / V.P.VY, -z - d);
  // 画面に正対する丸。rx, ry は px
  const disc = (name, x, y, z, rx, ry, color, d) => put(name, pushed(x, y, z, d || 0).multiply(M2.makeScale(rx * 2 / V.P.S, ry * 2 / V.P.VY, 1)), color);
  const tint = (c, f) => col.copy(c).multiplyScalar(f);
  const rnd = (c, r) => Math.imul(c * 73856093 ^ r * 19349663, 2654435761) >>> 0;
  const pulse = (x, z, y, size, c, f) => put('Ring', at(x, z, y).multiply(M2.makeScale(size, 1, size)), tint(c, f));

  const flat = (name, x, z, y, w, d, c) => put(name, at(x, z, y).multiply(M2.makeRotationX(-Math.PI / 2)).multiply(M3.makeScale(w, d, 1)), c);

  Object.assign(S3, {
    time, reap, mistC, portalC, heroRim, heroLens, heroScale, ghostC, layerOf, kits, rigs, C3, clear, flush, put, M2, col, at, pushed, rnd, HORIZON, LAYERS,
    M, SOUL, BLOOD, PAD, M3, disc, tint, pulse, LENS, GOLD, flat,
  });
})(window.STAGE3D);
