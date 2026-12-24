// コースの検証: node tools/check.js
// 「押しっぱなし」「普通（小技なし・転倒なし）」「着地加速なし」「ほぼ最速」の4通りで完走タイム（実際の秒）を出す
const S = require('../js/sim.js');
const { C, course } = S;
const HOLD = 10; // 1手 = 10ステップ

function hold() {
  const s = S.newState(), n = {};
  while (!s.finish && s.t < 200) {
    const ev = []; S.step(s, { dx: 1, dz: 0, jump: false, press: false }, ev);
    ev.forEach(e => n[e] = (n[e] || 0) + 1);
  }
  return { time: s.finish, trainT: s.trainT, rem: s.finishRem, ev: n };
}

function beam(width, ban = []) {   // ban: 起こしてはいけない出来事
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
        if (ban.some(e => ev.includes(e))) bad = true;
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
      return { time: best.s.finish, rem: best.s.finishRem, hits: best.s.hit.length, sliced: best.s.sliced.length, souls: best.s.souls.length, boards: best.s.got.length, path };
    }
    front = [...next.values()].sort((a, b) => (b.s.x + b.s.vx * 0.3) - (a.s.x + a.s.vx * 0.3)).slice(0, width);
  }
  return null;
}

module.exports = { beam, HOLD };
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
if (!isMainThread && workerData && workerData.check) {
  const r = beam(150, workerData.ban);
  parentPort.postMessage(r && { time: r.time, rem: r.rem, hits: r.hits, sliced: r.sliced, souls: r.souls, boards: r.boards });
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
  // 霊体滑空: 空中長押しで滞空距離が伸びるか
  for (const glide of [false, true]) {
    const s = Object.assign(S.newState(), { x: 2, z: 0.5, vx: C.RUN });
    const ev = []; let glided = 0;
    S.step(s, { dx: 1, dz: 0, jump: true, press: true }, ev);
    while (!s.ground) {
      const holdJ = glide || s.vy > 0;
      const e = []; S.step(s, { dx: 1, dz: 0, jump: holdJ, press: false }, e);
      if (e.includes('glide')) glided++;
    }
    console.log('wraith glide', glide, 'dist', (s.x - 2).toFixed(2), 'events', glided);
  }
  // 大鎌斬り: 帯電中にハードルを斬り伏せて加速できるか
  {
    const col = course.rows[3].indexOf('H');
    const s = Object.assign(S.newState(), { x: col - 1, z: 3.5, vx: C.RUN, reap: C.REAP_DUR });
    const ev = [];
    while (s.x < col + 1) S.step(s, { dx: 1, dz: 0, jump: false, press: false }, ev);
    console.log('scythe reap at', col, ev.join(','), 'sliced', s.sliced.length, 'hits', s.hit.length, 'speed', s.vx.toFixed(1));
  }
  // ジャンプ台: 水平加速せずそのまま上昇するか
  {
    const col = course.rows[1].indexOf('^');
    const s = Object.assign(S.newState(), { x: col - 0.5, z: 1.5, vx: C.RUN });
    const ev = [];
    while (!ev.includes('pad') && s.x < col + 2) S.step(s, { dx: 1, dz: 0, jump: false, press: false }, ev);
    console.log('jump pad at', col, ev.join(','), 'vx', s.vx.toFixed(1), 'vy', s.vy.toFixed(1));
  }
  // 魂の取得: カウントダウン（trainT）と死神の追走が一時停止するか
  {
    const col = course.rows[2].indexOf('o');
    const s = Object.assign(S.newState(), { x: col - 0.5, z: 2.5, vx: C.RUN });
    const ev = [];
    while (s.souls.length === 0 && s.x < col + 2) S.step(s, { dx: 1, dz: 0, jump: false, press: false }, ev);
    const t0 = s.trainT, tr0 = S.trainX(s.trainT), x0 = s.x;
    for (let k = 0; k < 120; k++) S.step(s, { dx: 1, dz: 0, jump: false, press: false }, []);
    console.log('soul freeze at', col, ev.join(','), 'trainDelta', (S.trainX(s.trainT) - tr0).toFixed(3), 'trainTDelta', (s.trainT - t0).toFixed(3), 'heroMoved', (s.x - x0).toFixed(2), 'freezeLeft', (s.freeze / C.PACE).toFixed(2) + 's');
  }
  const h = hold(); console.log('hold right ', (h.time / C.PACE).toFixed(2), 'rem', (h.rem / C.PACE).toFixed(2), JSON.stringify(h.ev));
  for (const [name, ban] of [['normal     ', ['hop', 'boost', 'board', 'soul', 'glide', 'hit', 'fall']], ['no hop     ', ['hop']], ['near best  ', []]]) {
    new Worker(__filename, { workerData: { check: true, ban } })
      .on('message', r => console.log(name, r ? (r.time / C.PACE).toFixed(2) + 's rem ' + (r.rem / C.PACE).toFixed(2) + 's hits ' + r.hits + ' sliced ' + r.sliced + ' souls ' + r.souls + ' boards ' + r.boards : 'UNFINISHED'));
  }
}
