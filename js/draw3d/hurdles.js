// 障害物。倒れる・斬られる動きつき
(function (S3) {
  'use strict';
  const { cell } = SIM;
  const V = S3.V, { rnd, M, M2, clear, flush, put, at } = S3;

  const PIT = 2.4;                          // 穴の底の深さ（build_stage.py の DEPTH）
  const broken = new Map();                 // 倒した・斬った障害物: id → { cut, t0 }

  // ---- 障害物。倒れる・斬られる動きつき ----
  const HURDLES = ['HurdleA', 'HurdleB', 'HurdleALow', 'HurdleAHigh', 'HurdleBLow', 'HurdleBHigh'];
  const kindOf = (c, r) => rnd(c, r) % 3 === 0 ? 'HurdleB' : 'HurdleA';
  const drop = q => q >= 1 ? 1 : q < 0.6 ? (q / 0.6) ** 2 : 1 - 0.12 * Math.sin((q - 0.6) / 0.4 * Math.PI);
  const topple = (x, z, q) => {   // 下の角を軸に、進む向きへ倒れる
    const e = 0.165;
    return M.makeTranslation(x + e, 0, -z).multiply(M2.makeRotationZ(-drop(Math.max(0, q)) * Math.PI / 2)).multiply(M2.makeTranslation(-e, 0, 0));
  };
  function layHurdles(clock) {
    let moving = false;
    clear(HURDLES);
    for (let r = 0; r < 4; r++) for (let c = V.winA; c < V.winB; c++) {
      if (cell(c, r) !== 'H') continue;
      const x = c + 0.5, z = r + 0.5, name = kindOf(c, r), b = broken.get(c * 4 + r);
      if (!b) { put(name, at(x, z)); continue; }
      const t = clock - b.t0;
      if (t < 1.2) moving = true;
      if (!b.cut) { put(name, topple(x, z, t / 0.3)); continue; }
      put(name + 'Low', topple(x, z, (t - 0.06) / 0.35));
      // 上半分は回りながら前へ飛び、床に落ちる（下が穴ならそのまま落ちる）
      const q = Math.min(1, t / 0.45), hx = x + 1.25 * q, hole = q >= 1 && cell(Math.floor(hx), r) === '_';
      const y = hole ? 0.17 - 12 * (t - 0.45) ** 2 : 0.6 + (0.17 - 0.6) * q + 1.1 * 4 * q * (1 - q) * 0.6;
      if (y < -PIT) continue;
      M.makeTranslation(hx, y, -z - 0.12 * q).multiply(M2.makeRotationY(0.35 * q)).multiply(M2.makeRotationZ(-q * Math.PI * 2.5)).multiply(M2.makeTranslation(0, -0.6, 0));
      put(name + 'High', M);
    }
    flush(HURDLES);
    return moving;
  }
  function track(hit, sliced, clock) {
    if (hit.length + sliced.length === broken.size) return false;
    if (hit.length + sliced.length < broken.size) broken.clear();   // やり直し
    for (const id of hit) if (!broken.has(id)) broken.set(id, { cut: false, t0: clock });
    for (const id of sliced) if (!broken.has(id)) broken.set(id, { cut: true, t0: clock });
    return true;
  }

  Object.assign(S3, { broken, layHurdles, track });
})(window.STAGE3D);
