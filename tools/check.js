// コースの検証: node tools/check.js
// 「押しっぱなし」「着地加速なし」「ほぼ最速」の3通りで完走タイム（実際の秒）を出す
const S = require('../sim.js');
const { C, course } = S;
const HOLD = 10; // 1手 = 10ステップ

function hold() {
  const s = S.newState(), n = {};
  while (!s.finish && s.t < 200) {
    const ev = []; S.step(s, { dx: 1, dz: 0, jump: false, press: false }, ev);
    ev.forEach(e => n[e] = (n[e] || 0) + 1);
  }
  return { time: s.finish, ev: n };
}

function beam(width, allowHop) {
  const acts = [];
  for (const dz of [0, 1, -1]) for (const j of [0, 1]) acts.push({ dz, j });
  let front = [{ s: S.newState(), j: 0, p: null, a: null }];
  for (let n = 0; n < 2000; n++) {
    const next = new Map(); let best = null;
    for (const node of front) for (const a of acts) {
      const s = S.clone(node.s); let bad = false;
      for (let k = 0; k < HOLD; k++) {
        const ev = [];
        S.step(s, { dx: 1, dz: a.dz, jump: !!a.j, press: k === 0 && a.j && !node.j }, ev);
        if (!allowHop && ev.includes('hop')) bad = true;
        if (s.finish) break;
      }
      if (bad) continue;
      const nn = { s, j: a.j, p: node, a };
      if (s.finish) { if (!best || s.finish < best.s.finish) best = nn; continue; }
      const key = [Math.round(s.x * 4), Math.round(s.z * 2), Math.round(s.y * 3), Math.round(s.vx), s.vy > 0, a.j, s.board].join();
      const o = next.get(key);
      if (!o || o.s.x < s.x) next.set(key, nn);
    }
    if (best) {
      const path = []; for (let q = best; q.p; q = q.p) path.unshift(q.a);
      return { time: best.s.finish, hits: best.s.hit.length, boards: best.s.got.length, path };
    }
    front = [...next.values()].sort((a, b) => (b.s.x + b.s.vx * 0.3) - (a.s.x + a.s.vx * 0.3)).slice(0, width);
  }
  return null;
}

module.exports = { beam, HOLD };
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
if (!isMainThread && workerData && workerData.check) {
  const r = beam(150, workerData.hop);
  parentPort.postMessage(r && { time: r.time, hits: r.hits, boards: r.boards });
} else if (require.main === module) {
  console.log('length', course.length, 'stations', course.stations.join(' '), 'limit', (C.LIMIT / C.PACE).toFixed(2));
  // スケボーあり・なしで、最初の減速床に最高速で入ったときの最低速度
  for (const board of [false, true]) {
    const s = S.newState(), r = 0; s.z = 0.5; s.vx = C.RUN; s.board = board; s.x = course.rows[r].indexOf('ggggg') - 1; s.station = course.stations.filter(x => x <= s.x).length;
    const end = s.x + 6; let min = 99;
    while (s.x < end) { S.step(s, { dx: 1, dz: 0, jump: false, press: false }, []); min = Math.min(min, s.vx); }
    console.log('slow floor, board', board, 'min speed', min.toFixed(2));
  }
  // スケボーからのジャンプ: 乗り捨てて、勢いは残る（沼の上でも同じ高さ）
  for (const t of ['.', 'g']) {
    const c = t === 'g' ? course.rows[0].indexOf('gggggg') + 2 : 5;
    const s = Object.assign(S.newState(), { x: c, z: 0.5, vx: C.BOARD_RUN, board: true, station: course.stations.filter(x => x <= c).length });
    const ev = []; let top = 0; S.step(s, { dx: 1, dz: 0, jump: true, press: true }, ev);
    const v = s.vx; while (!s.ground) { top = Math.max(top, s.y); S.step(s, { dx: 1, dz: 0, jump: true, press: false }, []); }
    console.log('jump off board on', t, ev.join(), 'board', s.board, 'speed', v.toFixed(1), 'height', top.toFixed(2));
  }
  // スケボー区間が、ジャンプなし・全速のまま無傷で抜けられるか
  for (let r = 0; r < 4; r++) for (let c = 0; c < course.length; c++) if (S.cell(c, r) === 'S') {
    let front = [Object.assign(S.newState(), { x: c + 0.4, z: r + 0.5, vx: C.RUN, board: true, station: course.stations.filter(x => x <= c).length })], ok = null;
    while (front.length && !ok) {
      const next = new Map();
      for (const st of front) for (const dz of [0, 1, -1]) {
        const s = S.clone(st), ev = [];
        for (let k = 0; k < HOLD; k++) S.step(s, { dx: 1, dz, jump: false, press: false }, ev);
        if (ev.includes('drop')) continue;
        if (ev.includes('station') || s.finish) { ok = s; break; }
        next.set([Math.round(s.x * 4), Math.round(s.z * 4), Math.round(s.y * 3)].join(), s);
      }
      front = [...next.values()];
    }
    console.log('ride from', c, ok ? 'OK ' + (ok.x - c).toFixed(0) + ' tiles ' + (ok.t / C.PACE).toFixed(2) + 's speed ' + ok.vx.toFixed(1) : 'IMPOSSIBLE');
  }
  const h = hold(); console.log('hold right ', (h.time / C.PACE).toFixed(2), JSON.stringify(h.ev));
  for (const [name, hop] of [['no hop     ', false], ['near best  ', true]]) {
    new Worker(__filename, { workerData: { check: true, hop } })
      .on('message', r => console.log(name, r ? (r.time / C.PACE).toFixed(2) + ' hits ' + r.hits + ' boards ' + r.boards : 'UNFINISHED'));
  }
}
