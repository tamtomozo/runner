// ドリンク・骨ボード・灯り・霧など、毎コマ動く小物
(function (S3) {
  'use strict';
  const { course, cell } = SIM;
  const V = S3.V, { M, M2, portalC, SOUL, BLOOD, PAD, GOLD, put, M3, col, at, pushed, disc, tint, pulse, HORIZON } = S3;

  const drinkY = (c, t) => 0.56 + Math.sin(t * 4.5 + c) * 0.11;
  const boardY = t => 0.2 + Math.abs(Math.sin(t * 4)) * 0.15;
  const boardAt = (x, y, z, a, yaw) => M.makeTranslation(x, y, -z).multiply(M2.makeRotationY(yaw || 0)).multiply(M2.makeRotationZ(-a));
  function layItems(o, t, a, b) {
    for (let r = 0; r < 4; r++) for (let c = a; c < b; c++) {
      const e = cell(c, r), x = c + 0.5, z = r + 0.5, id = c * 4 + r;
      if (e === '^' && !o.calm) { const q = t * 1.1 % 1; pulse(x, z, 0.06 + q * 0.9, 1, PAD, (1 - q) * 0.9); }
      if (e === 'o' && !o.drinks.includes(id)) {
        const y = drinkY(c, t), q = o.calm ? 0.5 : (t * 1.1 + c * 0.17) % 1, w = t * 3.8 + c;
        put('Drink', at(x, z, y).multiply(M2.makeRotationY(0.1 + Math.sin(t * 1.7 + c) * 0.5)).multiply(M3.makeRotationZ(-0.16)));   // 印を手前に見せたまま、左右に揺れる
        disc('Halo', x, y + 0.04, z, 66, 66, tint(GOLD, 0.5), 0.24);   // 後光は後ろに置き、体の陰影を消さない
        put('Shade', at(x, z, 0.03).multiply(M2.makeRotationX(-Math.PI / 2)).multiply(M3.makeScale(0.55, 0.45, 1)), col.setRGB(0.6, 0, 0));
        pulse(x, z, 0.03, 0.55 + 0.75 * q, GOLD, (1 - q) * 0.8);
        if (!o.calm) for (const h of [0, Math.PI]) put('Spark', at(x + Math.cos(w + h) * 0.32, z + Math.sin(w + h) * 0.26, y + 0.1 + Math.sin(w * 0.7 + h) * 0.1), col.setRGB(1, 1, 1));
      }
      if (e === 'S' && !o.got.includes(id)) {
        const q = o.calm ? 0.5 : t * 1.2 % 1;
        put('Board', boardAt(x, boardY(t), z, -0.12, 0.15));
        pulse(x, z, 0.03, 0.9 + 0.9 * q, SOUL, (1 - q) * 0.9);
        disc('Halo', x, 0.3, z, 74, 48, tint(SOUL, 0.28), -0.7);
      }
    }
    if (o.loose) { const f = Math.min(1, o.loose.t * 3); put('Board', boardAt(o.loose.x, o.loose.y, o.loose.z, o.loose.a).multiply(M2.makeScale(f, f, f))); }
    for (const x of course.stations) {
      if (x <= a || x >= b) continue;
      const lit = o.hero.x >= x, f = lit ? 1 : 0.62;
      put('LanternFire', pushed(x, 0, 4.02, -0.9).multiply(M2.makeTranslation(0, 1.31 * (1 - f), 0)).multiply(M3.makeScale(f, f, f)), lit ? SOUL : tint(PAD, 0.35));
      if (lit) disc('Halo', x, 1.44, 4.02, 46, 46, tint(SOUL, 0.7), -1.2);
    }
    const goal = o.hero.x >= course.length;
    portalC.value.copy(goal ? SOUL : BLOOD);
    if (course.length < b + 2) disc('Halo', course.length + 0.5, 0.95, 4.6, 120, 90, tint(goal ? SOUL : BLOOD, 0.4), -0.3);
  }
  function layMist(o, t) {
    const per = 4;
    for (let n = -1; n < V.W / V.P.S / per + 2; n++) for (const [x, y, rx, ry, d, par] of [[1.1, 0.16, 170, 34, 3, 0.28], [2.9, 0.3, 140, 28, 5.5, 0.14]]) {
      const off = -((o.cam * par + t * 0.2) % per);
      disc('Mist', o.cam + off + x + n * per, y, HORIZON, rx, ry, null, d);
    }
  }

  Object.assign(S3, { boardAt, layItems, layMist });
})(window.STAGE3D);
