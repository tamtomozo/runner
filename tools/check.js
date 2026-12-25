// ステージの検証: node tools/check.js（ステージを1つだけ見るなら node tools/check.js 2）
// 「押しっぱなし」「普通（小技なし・転倒なし）」「着地加速なし」「ほぼ最速」と、普通・ほぼ最速でドリンクも狙ったときの完走タイム（実際の秒）を出す
// ドリンクの置き場所を変えたら「+ drinks」の行を見る。どちらの走りでも、取ったほうが少し速いのがよい。normal + drinks が near best（ドリンクなし）に勝つなら、得すぎる
// 「drink at」の行は、取ってから走れる範囲に、なぎ倒せるハードルが何個あるか（手前の行から順）。どこかの行に1個はあるようにする
// rem が負なら時間切れ。normal が間に合うことを確かめる
const S = require('../js/sim.js');
const { C, course, stages } = S;
const HOLD = Math.round(7 / C.PACE); // 1手のステップ数。速さ（PACE）を変えても、ゲーム内の長さ（約0.06秒）はそろえる

function hold() {
  const s = S.newState(), n = {};
  while (!s.finish && s.t < 200) {
    const ev = []; S.step(s, { dx: 1, dz: 0, jump: false, press: false }, ev);
    ev.forEach(e => n[e] = (n[e] || 0) + 1);
  }
  return { time: s.finish, rem: s.finishRem, ev: n };
}

function beam(width, ban = [], want = 0) {   // ban: 起こしてはいけない出来事  want: ドリンク1本を何タイル先にいるのと同じとみなすか（0 なら時間だけ）
  const val = q => q.s.x + q.s.vx * 0.3 + q.s.drinks.length * want;
  const acts = [];
  for (const dz of [0, 1, -1]) for (const j of [0, 1]) acts.push({ dz, j });
  let front = [{ s: S.newState(), j: 0, p: null, a: null }];
  let best = null;
  for (let n = 0; n < 2000; n++) {
    const next = new Map();
    for (const node of front) { const from = node.s; node.s = null; for (const a of acts) {   // 使い終わった状態は捨てる（メモリの節約）。道筋は p と a でたどる
      const s = S.clone(from); let bad = false;
      for (let k = 0; k < HOLD; k++) {
        const ev = [];
        S.step(s, { dx: 1, dz: a.dz, jump: !!a.j, press: k === 0 && a.j && !node.j }, ev);
        if (ban.some(e => ev.includes(e))) bad = true;
        if (s.finish) break;
      }
      if (bad) continue;
      const nn = { s, j: a.j, p: node, a };
      if (s.finish) { if (!best || s.finish < best.s.finish) best = nn; continue; }
      const key = [Math.round(s.x * 4), Math.round(s.z * 4), Math.round(s.y * 3), Math.round(s.vx), s.vy > 0, a.j, s.board, want ? s.drinks.join('/') : '', Math.ceil(s.power * 2)].join();
      const o = next.get(key);
      if (!o || o.s.x < s.x) next.set(key, nn);
    } }
    if (best) {
      const path = []; for (let q = best; q.p; q = q.p) path.unshift(q.a);
      return { time: best.s.finish, rem: best.s.finishRem, hits: best.s.hit.length, sliced: best.s.sliced.length, smashed: best.s.smashed.length, drinks: best.s.drinks.length, boards: best.s.got.length, path };
    }
    // 速い順に残す。速い列が行き止まりでも途切れないように、どの列も少しは残す
    const rank = [0, 0, 0, 0];
    front = [...next.values()].sort((a, b) => val(b) - val(a)).filter((q, i) => rank[S.rowOf(q.s.z)]++ < width / 5 || i < width);
  }
  return null;
}

module.exports = { beam, HOLD };
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
if (!isMainThread && workerData && workerData.check) {
  S.setStage(workerData.stage);
  if (workerData.route) {   // 分かれ道の片方だけを、前後に助走を付けて抜き出す。もう片方は、入り口の少し先から穴でふさぐ
    const [[a, b], side] = workerData.route, lead = '.'.repeat(12), n = b - a;
    const rows = course.rows.map((q, r) => lead + ((r > 1) === (side === 'back') ? q.slice(a, b) : '.'.repeat(4) + '_'.repeat(n - 6) + '..') + lead);
    Object.assign(course, { rows, stations: [], length: rows[0].length });
  }
  const r = beam(workerData.ban.includes('fall') ? 400 : 150, workerData.ban, workerData.want);
  parentPort.postMessage(r && { time: r.time, rem: r.rem, hits: r.hits, sliced: r.sliced, smashed: r.smashed, drinks: r.drinks, boards: r.boards });
} else if (require.main === module) {
  const only = process.argv[2] && +process.argv[2] - 1, list = stages.map((q, n) => n).filter(n => only === undefined || n === only);
  // その記号がある最初のステージに切り替えて、列を返す（row を省けば、どの行でもよい）
  const seek = (mark, row) => { for (const n in stages) for (const r of row === undefined ? [0, 1, 2, 3] : [row]) { const c = stages[n].rows[r].indexOf(mark); if (c >= 0) { S.setStage(n); return [c, r]; } } throw new Error('no ' + mark); };
  // スケボーあり・なしで、最初の減速床に最高速で入ったときの最低速度
  for (const board of [false, true]) {
    const s = S.newState(), [g, r] = seek('ggggg', 0); s.z = r + 0.5; s.vx = C.RUN; s.board = board; s.x = g - 1; s.station = course.stations.filter(x => x <= s.x).length;
    const end = s.x + 6; let min = 99;
    while (s.x < end) { S.step(s, { dx: 1, dz: 0, jump: false, press: false }, []); min = Math.min(min, s.vx); }
    console.log('slow floor, board', board, 'min speed', min.toFixed(2));
  }
  // スケボーからのジャンプ: 乗り捨てて、勢いは残る（沼の上でも同じ高さ）
  for (const t of ['.', 'g']) {
    const c = t === 'g' ? seek('gggggg', 0)[0] + 2 : 5;
    const s = Object.assign(S.newState(), { x: c, z: 0.5, vx: C.BOARD_RUN, board: true, station: course.stations.filter(x => x <= c).length });
    const ev = []; let top = 0; S.step(s, { dx: 1, dz: 0, jump: true, press: true }, ev);
    const v = s.vx; while (!s.ground) { top = Math.max(top, s.y); S.step(s, { dx: 1, dz: 0, jump: true, press: false }, []); }
    console.log('jump off board on', t, ev.join(), 'board', s.board, 'speed', v.toFixed(1), 'height', top.toFixed(2));
  }
  // スケボー区間が、ジャンプなし・全速のまま無傷で抜けられるか
  for (const n of list) { S.setStage(n); for (let r = 0; r < 4; r++) for (let c = 0; c < course.length; c++) if (S.cell(c, r) === 'S') {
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
    console.log('stage', n + 1, 'ride from', c, ok ? 'OK ' + (ok.x - c).toFixed(0) + ' tiles ' + (ok.t / C.PACE).toFixed(2) + 's speed ' + ok.vx.toFixed(1) : 'IMPOSSIBLE');
  } }
  S.setStage(0);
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
    const [col] = seek('H', 3);
    const s = Object.assign(S.newState(), { x: col - 1, z: 3.5, vx: C.RUN, reap: C.REAP_DUR });
    const ev = [];
    while (s.x < col + 1) S.step(s, { dx: 1, dz: 0, jump: false, press: false }, ev);
    console.log('scythe reap at', col, ev.join(','), 'sliced', s.sliced.length, 'hits', s.hit.length, 'speed', s.vx.toFixed(1));
  }
  // ジャンプ台: 水平加速せずそのまま上昇するか
  {
    const [col] = seek('^', 1);
    const s = Object.assign(S.newState(), { x: col - 0.5, z: 1.5, vx: C.RUN, station: 9 });
    const ev = [];
    while (!ev.includes('pad') && s.x < col + 2) S.step(s, { dx: 1, dz: 0, jump: false, press: false }, ev);
    console.log('jump pad at', col, ev.join(','), 'vx', s.vx.toFixed(1), 'vy', s.vy.toFixed(1));
  }
  // ドリンク: 最高速が上がり、ハードルをなぎ倒しても遅くならず、決めた長さで切れるか
  {
    const [col, r] = seek('H', 3);
    const s = Object.assign(S.newState(), { x: col - 6, z: r + 0.5, vx: C.RUN, power: C.POWER_DUR, drinks: Array.from({ length: course.length * 4 }, (q, id) => id) }), ev = [];   // コース上のドリンクは取得済みにして、1本分だけを見る
    let top = 0; while (s.power > 0) { S.step(s, { dx: 1, dz: 0, jump: false, press: false }, ev); top = Math.max(top, s.vx); if (s.x < col + 1 && ev.includes('hit')) throw new Error('hit while powered'); }
    console.log('drink power from', col - 6, ev.join(','), 'top speed', top.toFixed(1), 'lasted', (s.t / C.PACE).toFixed(2) + 's', 'distance', (s.x - col + 6).toFixed(0));
  }
  for (const n of list) {
    S.setStage(n);
    const reach = Math.round(C.POWER_DUR * C.POWER_RUN * 0.8);   // 加速や回り道の分を差し引く
    for (let c = 0; c < course.length; c++) for (let r = 0; r < 4; r++) if (S.cell(c, r) === 'o')
      console.log('stage', n + 1, 'drink at', c, 'row', r, 'hurdles within', reach, 'tiles', course.rows.map(q => q.slice(c + 1, c + 1 + reach).split('H').length - 1).join(' '));
  }
  for (const n of list) {
    S.setStage(n); const h = hold();
    console.log('stage', n + 1, 'length', course.length, 'stations', course.stations.join(' '), 'limit', (course.limit / C.PACE).toFixed(2), '| hold right', (h.time / C.PACE).toFixed(2) + 's rem', (h.rem / C.PACE).toFixed(2), JSON.stringify(h.ev));
  }
  const plain = ['hop', 'boost', 'board', 'glide', 'hit', 'fall'];
  const jobs = list.flatMap(n => [['normal            ', [...plain, 'drink']], ['normal + drinks   ', plain, 25], ['no hop            ', ['hop', 'drink']], ['near best         ', ['drink']], ['near best + drinks', [], 12]].map(j => [n, ...j]));
  for (const n of list) for (const f of stages[n].forks) for (const side of ['back', 'front']) for (const [name, ban] of [['careful', ['hop', 'boost', 'glide', 'hit', 'fall']], ['best   ', ['hit', 'fall']]])
    jobs.push([n, `fork at ${f[0]} ${side.padEnd(5)} ${name}`, ban, 0, [f, side]]);   // 分かれ道の、ルートごとの時間
  const next = () => {
    const job = jobs.shift(); if (!job) return;
    const [stage, name, ban, want, route] = job;
    new Worker(__filename, { workerData: { check: true, stage, ban, want, route } })
      .on('message', r => { console.log('stage', stage + 1, name, r ? (r.time / C.PACE).toFixed(2) + 's rem ' + (r.rem / C.PACE).toFixed(2) + 's hits ' + r.hits + ' sliced ' + r.sliced + ' smashed ' + r.smashed + ' drinks ' + r.drinks + ' boards ' + r.boards : 'UNFINISHED'); next(); });
  };
  for (let k = 0; k < 3; k++) next();   // メモリの少ないパソコンでも落ちないよう、同時に走らせるのは3本まで
}
