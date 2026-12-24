// コースと物理。描画には依存しない（ブラウザと Node の両方で動く）
(function (root) {
  'use strict';

  // 速さ。走り・ジャンプ・電車がまとめて変わり、跳べる距離と難しさは変わらない
  const PACE = 0.7;

  // ---- 調整値（単位: タイル、ゲーム内の秒 = 実際の秒 × PACE） ----
  const C = {
    PACE, DT: PACE / 120,   // 実時間で毎秒120回進める
    ROWS: 4,
    JOG: 6.5, RUN: 10, BRAKE: 3, MAX: 17,
    BOARD_JOG: 12, BOARD_RUN: 15.5, BOARD_BOOST: 17, BOARD_ACCEL: 20,   // スケボー
    ACCEL: 14, DECEL: 20,
    OVER_GROUND: 3, OVER_AIR: 0.8,   // 最高速を超えた分の減り方
    SLOW: 3.5, SLOW_DECEL: 45, SLOW_LAND: 6, SLOW_JUMP: 0.75,
    BOOST: 15,
    G: 33, JUMP: 10.3, CUT: 0.45, PAD: 17,
    ZG: 5.5, ZA: 3.8,
    HOP: 1.5, HOP_BEFORE: 0.1, HOP_AFTER: 0.08,  // 着地の瞬間のジャンプで加速
    COYOTE: 0.07,
    HURDLE_H: 0.65, STUN: 0.55,
    GLIDE_MAX: 0.55, GLIDE_VY: -2.6, GLIDE_G: 8,   // 霊体滑空（空中ジャンプ長押し）
    REAP_DUR: 1.6, REAP_BOOST: 0.9, SWING_DUR: 0.28, // 大鎌斬り（加速床・ホップ・骨ボードで帯電）
    SOUL_FREEZE: 2.1,   // 魂を取ったときのカウントダウン・幽霊列車の一時停止時間（ゲーム内秒 = 実時間3.0秒）
    RESPAWN: 0.3,
    LIMIT: 69 * PACE,   // カウントダウン初期値（幽霊列車が終点に着く時間）。実際の69秒 = 小技なしで転ばずに走った時間（tools/check.js の normal）の切り上げ
    // 死神の段。値は、死神が終点に着くまでの時間。どの段も、走っている間は一定の速さで進む。逃げ切ると、より速い死神が現れる
    //   記録（finishRem）はどの段でも LIMIT − 死神の時計 で持つので、段が違っても比べられる
    //   実際の1秒に進むマス: 死神 7.1・7.8・8.5・9.1、主人公はふつうに走って 7.0、加速床で 10.5、骨ボードで 10.9。
    //   ダッシュや骨ボードなら、どの段でも引き離せる速さにする（いちばん速い段でも 54 秒まで）
    TIERS: [69, 63, 58, 54].map(t => t * PACE),
    TRAIN_START: -18,   // 死神の出発位置。主人公は 2 から走り出す。近づけるほど、走り出しと転倒に厳しくなる（−18 で、1段目は1回転んでも立て直せる）
    // 追いつかれてから刈られるまでの猶予と、その間にこれだけ（秒）引き離せば助かる差
    GRACE: 3 * PACE, ESCAPE: 0.5 * PACE,
  };

  // ---- コース ----
  // .床  g減速  >加速  Hハードル  _穴  ^ジャンプ台  S骨ボード  o魂（カウントダウン＆幽霊列車を一時停止）
  // 魂は8個。区間1のやさしい3個は、初めての人の余裕。残りの5個は賭けで、区間ごとに1個、取りに行くと時間を失うか、転ぶ・落ちるおそれのある所に置く
  //   1: 墓標の壁のすき間（着地してすぐ跳び直す） 2: 沼の奥（滑空で沼を短くする） 3: 穴の中の足場（滑空で届く）
  //   4: 加速床とジャンプ台の道をあきらめて渡る沼 5: 骨ボードと反対側の、墓標の手前（ボードを捨てて跳ぶか、減速して寄る）
  //   最後の魂からゴールまでは、停止の3秒を使い切れるだけ離す
  // 骨ボードはジャンプすると乗り捨てる。S から次の駅までは、横移動だけでも抜けられるように組む
  // 各ブロックは 奥→手前 の4行。'|' は駅
  const flat = n => Array(4).fill('.'.repeat(n));
  const all = s => Array(4).fill(s);
  const BLOCKS = [
    // 1: ハードル
    ['................', '..........o.....', '................', '................'],
    ['H.......', 'H.......', '........', '........'],
    ['........', '........', 'H.......', 'H.......'],
    ['......H.......', '......H.......', '..o...H.......', '......H.......'],
    ['.HHoHH........H.........', '.HHHHH........H.........', 'H......H...o..H.........', 'H......H......H.........'],
    '|',
    // 2: 減速と加速
    ['..gggggggg..', '..gggggggg..', '............', '............'],
    ['..gggggggg....', '..............', '..gggggggg....', '..gggggggg....'],
    ['.......ggggg', '.......ggggg', '............', '..>>........'],
    ['gggggggggo......', 'HHHHHHHHHHH.....', '....gggggg......', '..........H.....'],
    ['..>>............', '........H.......', '........H.......', '........H.......'],
    ['........', '........', '...S....', '........'],
    all('..gggggggggggg....'),
    ['..H...gggggggggg....H.....', '..H...gggggggggg....H.....', '......gggg.H........H.....', '......gggg.H..............'],
    '|',
    // 3: 穴
    ['....___.....', '....___.....', '............', '............'],
    all('....___.........'),
    ['...____.....', '...____.....', '...____.....', '...gggg.....'],
    ['>>..............', '......______....', '......______....', '.._______o._____'],
    all('..___.....___......'),
    '|',
    // 4: ジャンプ台
    ['............', '............', '....^.......', '............'],
    ['..H.............', '..H.............', '...^..______....', '..H...gggggg....'],
    ['....______......', '..^.______......', '....______......', '....gggggggg.ggg'],
    ['>>....^...________....', '..........________....', '..ggggggggggggggggg...', 'ggggggggggggggggogg...'],
    '|',
    // 5: 総合
    ['....H.....H.....', '..>>....gggg....', '....H.....H.....', '..gg....>>......'],
    all('...___....H......'),
    ['..gggggggggg....', '..H...H...H.....', '..gggggggggg....', '>>....gggg......'],
    ['....____..^.______....', '....____....______....', '..^.____....gggggg....', '....gggg....gggggg....'],
    all('...H......___......H......'),
    ['........', '....S...', '........', '........'],
    ['......ggggggH...', '............H...', '...HH.gggggg....', '..oHH.gggggg....'],
    ['>>....>>....>>......', '....H.....H.........', '....gggggggg........', '....gggggggg........'],
  ];

  function buildCourse(blocks) {
    const rows = ['', '', '', ''];   // rows[0] が手前
    const stations = [];
    for (const b of blocks) {
      if (b === '|') { stations.push(rows[0].length); continue; }
      if (b.length !== 4 || b.some(r => r.length !== b[0].length)) throw new Error('block size: ' + b.join('/'));
      for (let r = 0; r < 4; r++) rows[r] += b[3 - r];
    }
    return { rows, stations, length: rows[0].length };
  }
  const course = buildCourse(BLOCKS);

  const cell = (c, r) => (c < 0 || c >= course.length || r < 0 || r > 3) ? '.' : course.rows[r][c];
  const rowOf = z => Math.max(0, Math.min(3, Math.floor(z)));
  const tileAt = (x, z) => cell(Math.floor(x), rowOf(z));
  const isPit = (x, z) => tileAt(x - 0.25, z) === '_' && tileAt(x, z) === '_' && tileAt(x + 0.25, z) === '_';

  function newState() {
    return {
      t: 0, trainT: 0, freeze: 0, x: 2, y: 0, z: 1.5, vx: 0, vy: 0,
      ground: true, air: 0, landT: 9, coy: 0, buf: 9, early: false, cut: false,
      chain: 0, board: false, got: [], souls: [], stun: 0, fall: false, wait: 0, hit: [], station: 0, finish: 0, finishRem: 0,
      glide: false, glideT: C.GLIDE_MAX, reap: 0, swing: 0, sliced: [],
    };
  }
  const clone = s => Object.assign({}, s, { hit: s.hit.slice(), got: s.got.slice(), souls: s.souls.slice(), sliced: s.sliced.slice() });

  const toward = (v, target, d) => v < target ? Math.min(target, v + d) : Math.max(target, v - d);

  // 転倒・落下でスケボーを失う
  function drop(s, ev) { if (s.board) { s.board = false; ev.push('drop'); } }

  // i: {dx, dz, jump(押下中), press(押した瞬間)}  ev: 起きたことの配列
  function step(s, i, ev) {
    const dt = C.DT;
    s.t += dt;
    const frozen = s.freeze > 0;
    if (frozen) s.freeze = Math.max(0, s.freeze - dt);
    else s.trainT += dt;

    if (s.wait > 0) { s.wait -= dt; return; }

    if (s.fall) {
      s.glide = false; s.reap = 0; s.swing = Math.max(0, s.swing - dt);
      s.vy -= C.G * dt; s.y += s.vy * dt;
      if (isPit(s.x + 0.3, s.z)) s.x += Math.min(s.vx, 4) * dt;
      if (s.y < -4) {
        let c = Math.floor(s.x);
        const r = rowOf(s.z);
        while (cell(c, r) === '_') c++;
        s.x = c + 0.5; s.y = 0; s.vx = 3; s.vy = 0;
        s.fall = false; s.ground = true; s.landT = 9; s.buf = 9; s.chain = 0; s.wait = C.RESPAWN;
        s.glide = false; s.glideT = C.GLIDE_MAX; s.reap = 0;
        ev.push('respawn');
      }
      return;
    }

    const stunned = s.stun > 0;
    if (stunned) s.stun -= dt;
    if (s.reap > 0) s.reap = Math.max(0, s.reap - dt);
    if (s.swing > 0) s.swing = Math.max(0, s.swing - dt);
    const dx = stunned ? 0 : i.dx, dz = stunned ? 0 : i.dz;

    // 先行入力。空中で早く押しすぎると着地加速は付かない（連打対策）
    s.buf += dt;
    if (i.press && !stunned) {
      if (!s.ground && s.coy <= 0 && s.buf < s.air) s.early = true;
      s.buf = 0;
    }

    // 速度
    const here = tileAt(s.x, s.z);
    const slow = s.ground && here === 'g' && !s.board;
    if (stunned) s.vx = toward(s.vx, 1.5, 12 * dt);
    else if (slow) s.vx = toward(s.vx, C.SLOW, (s.vx > C.SLOW ? C.SLOW_DECEL : C.ACCEL) * dt);
    else {
      const top = s.board ? C.BOARD_RUN : C.RUN;
      const target = dx > 0 ? top : dx < 0 ? C.BRAKE : s.board ? C.BOARD_JOG : C.JOG;
      let a = s.vx < target ? (s.board ? C.BOARD_ACCEL : C.ACCEL) : C.DECEL;
      if (s.vx > top && dx >= 0) a = s.ground ? C.OVER_GROUND : C.OVER_AIR;
      if (!s.ground && s.vx < target) a *= 0.5;
      s.vx = toward(s.vx, target, a * dt);
    }

    s.x += s.vx * dt;
    s.z = Math.max(0.2, Math.min(3.8, s.z + dz * (s.ground ? C.ZG : s.glide ? C.ZA * 1.15 : C.ZA) * dt));

    // 上下
    if (s.ground) {
      s.glide = false; s.glideT = C.GLIDE_MAX;
      s.landT += dt;
      if (s.landT > 0.2) s.chain = 0;
      if (isPit(s.x, s.z)) { s.ground = false; s.air = 0; s.vy = 0; s.coy = C.COYOTE; s.cut = true; s.early = false; }
    }
    if (!s.ground) {
      s.air += dt; s.coy -= dt;
      if (!s.cut && s.vy > 0 && !i.jump) { s.vy *= C.CUT; s.cut = true; }
      const gliding = !stunned && i.jump && s.vy <= 0 && s.glideT > 0 && s.y > 0.05;
      if (gliding) {
        if (!s.glide) { s.glide = true; ev.push('glide'); }
        s.glideT = Math.max(0, s.glideT - dt);
        s.vy = Math.max(C.GLIDE_VY, s.vy - C.GLIDE_G * dt);
      } else {
        s.glide = false;
        s.vy -= C.G * dt;
      }
      s.y += s.vy * dt;
      if (s.y <= 0 && s.vy <= 0) {
        if (!isPit(s.x, s.z)) {
          s.y = 0; s.vy = 0; s.ground = true; s.glide = false; s.glideT = C.GLIDE_MAX; s.landT = s.air > 0.2 ? 0 : 9;
          if (tileAt(s.x, s.z) === 'g' && !s.board) s.vx = Math.min(s.vx, C.SLOW_LAND);
          ev.push('land');
        } else if (s.coy <= 0) { s.fall = true; s.glide = false; s.chain = 0; s.reap = 0; ev.push('fall'); drop(s, ev); return; }
      }
    }

    const tile = tileAt(s.x, s.z);

    // 床の効果
    if (s.ground && !stunned) {
      const v = s.board ? C.BOARD_BOOST : C.BOOST;
      if (tile === '>') {
        s.reap = C.REAP_DUR;
        if (s.vx < v - 0.5) { s.vx = v; ev.push('boost'); }
      }
      if (tile === '^') {
        s.ground = false; s.air = 0; s.vy = C.PAD; s.cut = true; s.coy = 0; s.early = false; s.buf = 9;
        s.glide = false; s.glideT = C.GLIDE_MAX;
        ev.push('pad');
      }
    }

    // ジャンプ（骨ボードは乗り捨てる。勢いは残る）
    if (!stunned && s.buf <= C.HOP_BEFORE && (s.ground || s.coy > 0)) {
      const sticky = tile === 'g' && !s.board;
      if (s.ground && s.landT <= C.HOP_AFTER && !s.early && !sticky && dx >= 0) {
        s.chain++; s.vx = Math.max(s.vx, Math.min(C.BOOST, s.vx + C.HOP)); s.reap = C.REAP_DUR; ev.push('hop');
      } else { s.chain = 0; ev.push('jump'); }
      s.ground = false; s.coy = 0; s.air = 0; s.y = 0; s.vy = C.JUMP * (sticky ? C.SLOW_JUMP : 1);
      s.cut = false; s.early = false; s.buf = 9; s.glide = false; s.glideT = C.GLIDE_MAX;
      if (s.board) { s.board = false; ev.push('ditch'); }
    }
    s.vx = Math.min(s.vx, C.MAX);

    // ハードル（墓標・茨柵）: 魂刈り帯電中なら大鎌で斬り伏せて加速
    const col = Math.floor(s.x);
    if (tile === 'H' && s.y < C.HURDLE_H) {
      const id = col * 4 + rowOf(s.z);
      const off = s.x - col - 0.5;
      if (!s.hit.includes(id) && !s.sliced.includes(id)) {
        if (s.reap > 0 && !stunned && off > -0.46 && off < 0.35) {
          s.sliced.push(id); s.reap = 0; s.swing = C.SWING_DUR;
          s.vx = Math.min(C.MAX, Math.max(s.vx + C.REAP_BOOST, C.RUN + 1.5));
          ev.push('reap');
        } else if (Math.abs(off) < 0.3) {
          s.hit.push(id); s.stun = C.STUN; s.vx = 2.5; s.vy = Math.min(s.vy, 0); s.chain = 0; s.buf = 9; s.reap = 0;
          ev.push('hit'); drop(s, ev);
        }
      }
    }

    // 骨ボード: 速く、減速床が効かない。跳ぶ・転ぶ・落ちるまで乗り続ける
    if (tile === 'S' && s.y < C.HURDLE_H && s.vy <= 0 && !s.board && !stunned) {
      const id = col * 4 + rowOf(s.z);
      if (!s.got.includes(id)) { s.got.push(id); s.board = true; s.reap = C.REAP_DUR; s.buf = 9; ev.push('board'); }
    }

    // 魂: 取るとカウントダウンと幽霊列車が一時停止する
    if (tile === 'o' && s.y < 1.5 && !stunned) {
      const id = col * 4 + rowOf(s.z);
      if (!s.souls.includes(id)) { s.souls.push(id); s.freeze += C.SOUL_FREEZE; ev.push('soul'); }
    }

    if (s.station < course.stations.length && s.x >= course.stations[s.station]) { s.station++; ev.push('station'); }
    if (!s.finish && s.x >= course.length) {
      const over = (s.x - course.length) / Math.max(s.vx, 1);
      s.finish = s.t - over;
      s.finishRem = C.LIMIT - (frozen ? s.trainT : Math.max(0, s.trainT - over));   // 追いつかれて振り切ると死神の到着が遅れるので、負になることもある
      ev.push('goal');
    }
  }

  // ---- 死神。一定の速さで進み、時刻 at に終点へ着く。t と x: 走り出した（主人公から離れた）時刻と位置（時刻はどれも trainT） ----
  const newReaper = limit => ({ t: 0, x: C.TRAIN_START, at: limit, left: 0, now: 0 });   // left: 刈られるまでの残り（0 なら追いつかれていない）
  const reaperV = r => (course.length - r.x) / (r.at - r.t);
  const reaperX = (r, t) => r.x + reaperV(r) * (t - r.t);
  const reaperLead = (r, t, x) => (x - reaperX(r, t)) / reaperV(r);   // 死神があと何秒で x に着くか。0 なら追いつかれた
  // 1コマぶん追う。追いついたら主人公の真後ろに張りつき、GRACE のうちに引き離されなければ刈る。起きた出来事を返す
  function hunt(r, t, x) {
    const dt = t - r.now; r.now = t;
    let lead = reaperLead(r, t, x);
    if (lead < 0) { r.at = t + (course.length - x) / reaperV(r); r.t = t; r.x = x; lead = 0; }
    if (!r.left) { if (lead > 0) return ''; r.left = C.GRACE; return 'caught'; }
    r.left = Math.max(0, r.left - dt);
    if (lead > C.ESCAPE) { r.left = 0; return 'free'; }
    return r.left ? '' : 'reaped';
  }

  const api = { C, course, cell, rowOf, tileAt, isPit, newState, clone, step, newReaper, reaperV, reaperX, reaperLead, hunt };
  if (typeof module !== 'undefined') module.exports = api; else root.SIM = api;
})(typeof window !== 'undefined' ? window : globalThis);
