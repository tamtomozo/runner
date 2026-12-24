// 床・穴・柵・門・遠景
(function (S3) {
  'use strict';
  const { course, cell } = SIM;
  const V = S3.V, { C3, clear, flush, put, M2, col, at, pushed, rnd, HORIZON, LAYERS, layerOf, kits } = S3;

  const STONE = ['#322B47', '#443B5D'];     // 市松の石の色（光が当たる前）
  const stone = STONE.map(C3);

  // ---- 見えている範囲に部品を並べる（1マス進むごと） ----
  const GROUND = ['Floor1', 'Floor2', 'Floor3', 'Swamp', 'Boost', 'Pad', 'Goal', 'PitWall', 'PitBottom', 'PitEdge', 'Verge1', 'Verge2', 'Fence1', 'Fence2', 'Lantern', 'Gate', 'GatePortal'];
  function layGround() {
    clear(GROUND);
    for (let r = 0; r < 4; r++) for (let c = V.winA; c < V.winB; c++) {
      const t = cell(c, r), x = c + 0.5, z = r + 0.5;
      if (c === course.length) put('Goal', at(x, z, 0, r % 2 ? 2 : 0));
      else if (t === 'g') put('Swamp', at(x, z));
      else if (t === '>') put('Boost', at(x, z));
      else if (t === '^') put('Pad', at(x, z));
      else if (t === '_') {
        const open = (q, w) => w < 0 || w > 3 || cell(q, w) !== '_';
        put('PitBottom', at(x, z, 0, rnd(c, r) % 4));
        if (open(c, r + 1)) { put('PitWall', at(x, z)); put('PitEdge', at(x, r + 1)); }
        if (open(c - 1, r)) { put('PitWall', at(x, z, 0, 1)); put('PitEdge', at(c, z, 0, 1)); }
        if (open(c + 1, r)) put('PitEdge', at(c + 1, z, 0, 1));
        if (open(c, r - 1)) put('PitEdge', at(x, r));
      } else {
        const h = rnd(c, r);
        col.copy(stone[(c + r) & 1]).multiplyScalar(0.93 + (h >> 8) % 100 / 1000);
        put('Floor' + (1 + h % 3), at(x, z, 0, (h >> 4) % 4), col);
      }
    }
    const gx = course.length + 0.5;
    for (let c = V.winA; c < V.winB; c++) {
      const h = rnd(c, 9), f = (h >> 6) % 10;
      put('Verge' + (1 + h % 2), at(c + 0.5, 4));
      if (f < 8 && Math.abs(c + 0.5 - gx) > 1.9) put(f < 6 ? 'Fence1' : 'Fence2', at(c + 0.5, 4.46));
    }
    for (const x of course.stations) if (x > V.winA && x < V.winB) put('Lantern', pushed(x, 0, 4.02, -0.9));
    if (gx > V.winA - 2 && gx < V.winB + 2) for (const n of ['Gate', 'GatePortal']) put(n, at(gx, 4.6).multiply(M2.makeScale(1, 1, 0.4)));
    flush(GROUND);
  }
  // 遠景は部品を1回だけ並べ、あとは層ごとまとめて横に動かす
  function layScenery() {
    clear(Object.keys(layerOf));
    const span = V.W / V.P.S, lean = HORIZON * V.P.SH / V.P.S + 0.5;
    for (const l of LAYERS) for (let n = -1; n <= Math.ceil(span / l.per) + 1; n++) for (const [name, x, s] of l.list) {
      const z = Math.abs(s), box = kits[name].list[0].geometry.boundingBox, a = x + n * l.per + Math.min(s * box.min.x, s * box.max.x), b = x + n * l.per + Math.max(s * box.min.x, s * box.max.x);
      if (b + lean < 0 || a - l.per + lean - 1 > span) continue;   // 層は左へ最大 per だけ動く。それでも画面に入らないものは並べない
      put(name, pushed(x + n * l.per, 0, HORIZON, l.push).multiply(M2.makeScale(s, z, 0.35 * z)));
    }
    flush(Object.keys(layerOf));
  }

  Object.assign(S3, { layScenery, layGround });
})(window.STAGE3D);
