// 障害物。倒れる・斬られる・なぎ倒される動きつき
(function (S3) {
  'use strict';
  const { cell } = SIM;
  const V = S3.V, { rnd, M, M2, clear, flush, put, at } = S3;

  const PIT = 2.4;                          // 穴の底の深さ（build_stage.py の DEPTH）
  const broken = new Map();                 // 倒した障害物: id → { how: 'hit' つまずいた / 'cut' 斬った / 'smash' なぎ倒した, t0 }

  // ---- 障害物。倒れる・斬られる動きつき ----
  const HURDLES = ['HurdleA', 'HurdleB', 'HurdleALow', 'HurdleAHigh', 'HurdleBLow', 'HurdleBHigh'];
  const kindOf = (c, r) => rnd(c, r) % 3 === 0 ? 'HurdleB' : 'HurdleA';
  const drop = q => q >= 1 ? 1 : q < 0.6 ? (q / 0.6) ** 2 : 1 - 0.12 * Math.sin((q - 0.6) / 0.4 * Math.PI);
  const topple = (x, z, q) => {   // 下の角を軸に、進む向きへ倒れる
    const e = 0.165;
    return M.makeTranslation(x + e, 0, -z).multiply(M2.makeRotationZ(-drop(Math.max(0, q)) * Math.PI / 2)).multiply(M2.makeTranslation(-e, 0, 0));
  };
  // なぎ倒す: 回りながら、走る主人公より速く右上へ吹き飛び、画面の外へ出る。飛ぶ向きと回り方は1つずつ変える
  const FLY = 1.6;   // 描き続ける長さ（秒）。縦長の画面でも、この間に外へ出る
  function fling(c, r, t) {
    const n = rnd(c, r), a = (n >>> 4) % 7 / 6, b = (n >>> 9) % 5 / 4, side = (n >>> 13) % 3 - 1, big = 1 + 0.5 * t;   // 少し大きくして、勢いを出す
    return M.makeTranslation(c + 0.5 + (22 + 5 * a) * t, 0.35 + (14 + 4 * b) * t - 4 * t * t, -(r + 0.5) - side * 1.2 * t)
      .multiply(M2.makeRotationZ(-(13 + 6 * b) * t)).multiply(M2.makeRotationY(side * 5 * t)).multiply(M2.makeScale(big, big, big)).multiply(M2.makeTranslation(0, -0.35, 0));
  }
  // calm: 動きを減らす設定（OSの「アニメーション効果」がオフ）。倒れる・斬られる動きは省いて終わりの形だけを出すが、なぎ倒しは見せ場なので必ず飛ばす
  function layHurdles(clock, calm) {
    let moving = false;
    clear(HURDLES);
    for (let r = 0; r < 4; r++) for (let c = V.winA; c < V.winB; c++) {
      if (cell(c, r) !== 'H') continue;
      const x = c + 0.5, z = r + 0.5, name = kindOf(c, r), b = broken.get(c * 4 + r);
      if (!b) { put(name, at(x, z)); continue; }
      if (b.how === 'smash') continue;
      const t = clock - b.t0 + (calm ? 9 : 0);
      if (t < 1.2) moving = true;
      if (b.how === 'hit') { put(name, topple(x, z, t / 0.3)); continue; }
      put(name + 'Low', topple(x, z, (t - 0.06) / 0.35));
      // 上半分は回りながら前へ飛び、床に落ちる（下が穴ならそのまま落ちる）
      const q = Math.min(1, t / 0.45), hx = x + 1.25 * q, hole = q >= 1 && cell(Math.floor(hx), r) === '_';
      const y = hole ? 0.17 - 12 * (t - 0.45) ** 2 : 0.6 + (0.17 - 0.6) * q + 1.1 * 4 * q * (1 - q) * 0.6;
      if (y < -PIT) continue;
      M.makeTranslation(hx, y, -z - 0.12 * q).multiply(M2.makeRotationY(0.35 * q)).multiply(M2.makeRotationZ(-q * Math.PI * 2.5)).multiply(M2.makeTranslation(0, -0.6, 0));
      put(name + 'High', M);
    }
    for (const [id, b] of broken) {   // 元のマスが画面の外へ流れても、飛んでいる間は描く
      const t = clock - b.t0, r = id % 4, c = (id - r) / 4;
      if (b.how === 'smash' && t < FLY) { moving = true; put(kindOf(c, r), fling(c, r, t)); }
    }
    flush(HURDLES);
    return moving;
  }
  function track({ hit, sliced, smashed }, clock) {
    const n = hit.length + sliced.length + smashed.length;
    if (n === broken.size) return false;
    if (n < broken.size) broken.clear();   // やり直し
    for (const [how, ids] of [['hit', hit], ['cut', sliced], ['smash', smashed]]) for (const id of ids) if (!broken.has(id)) broken.set(id, { how, t0: clock });
    return true;
  }

  Object.assign(S3, { broken, layHurdles, track });
})(window.STAGE3D);
