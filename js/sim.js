// コースと物理。描画には依存しない（ブラウザと Node の両方で動く）
(function (root) {
  'use strict';

  // 速さ。走りとジャンプがまとめて変わり、跳べる距離は変わらない。変えたら、制限時間（STAGES の limit）も同じ割合で直す
  const PACE = 0.49;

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
    POWER_DUR: 3.5, POWER_RUN: 16,   // ドリンクのパワーアップ: 続く長さ（実時間では約7秒）と、その間の最高速。ハードルもなぎ倒せる
    RESPAWN: 0.3,
  };

  // ---- ステージ ----
  // .床  g減速  >加速  Hハードル  _穴  ^ジャンプ台  S骨ボード  oエナジードリンク（パワーアップ）
  // エリア1（ステージ1〜3）は練習用。穴は置かない。ハードルは厚み1マスで、次のハードルまで12マス以上あける。沼には、必ず通り抜けられる道か、ひと跳びで越えられる短さを
  //   ステージ1: ハードルと加速床、はじめての分かれ道  ステージ2: 沼とジャンプ台  ステージ3: ここまでのまとめ
  // エリア2（ステージ4〜6）は上下（奥と手前）に揺さぶる。通れる道を縦2マスにし、奥・手前と交互に置く。次の壁までは6マス以上あける。道をふさぐ穴は縦2×長さ5マスまで
  //   ステージ4: 沼  ステージ5: 穴  ステージ6: ジャンプ台
  // エリア3（ステージ7〜9）は複合。1つの区画で仕掛けを次々に切り替える。道の幅と穴の大きさはエリア2と同じにし、切り替えの多さで難しくする
  //   ステージ7: ハードル・沼・穴・加速床  ステージ8: ジャンプ台と、着地のあとの仕掛け  ステージ9: 総まとめ
  // ドリンクは各ステージに1〜2本。取ったあとに走る先には、なぎ倒せるハードルを置く。どのステージも、上手い人でも取ったほうが少し速い（tools/check.js の near best と比べる）
  // 骨ボードはジャンプすると乗り捨てる。S から次の駅かゴールまでは、横移動だけでも抜けられるように組む
  // 各ブロックは 奥→手前 の4行。'|' は駅。limit は制限時間（実際の秒）。小技なしで転ばずに走った時間（tools/check.js の normal）より、3秒ほど長くする。エリア1は8秒ほど長くし、一度も跳ばずに転びながら走っても間に合うようにする。エリア2は5秒ほど、エリア3は4秒ほど
  const all = s => Array(4).fill(s);
  const lane = (open, wall, path) => [3, 2, 1, 0].map(r => open.includes(r) ? path : wall);   // open の列（0 = 手前 〜 3 = 奥）だけ path、ほかは wall
  // 分かれ道。どのステージにも1つ置く。back（奥の2列）と front（手前の2列）の、どちらを通ってもよい。片方は骨ボードで沼を、もう片方はドリンクでハードルや穴を越える。tools/check.js が、それぞれの時間を測る
  //   骨ボードとドリンクは1つずつ、間を1行あけて同じ列に置き、両方は取れないようにする。同じアイテムは横に並べない。終わりに駅を置き、道幅いっぱいのハードルで合流させる。2つの道の時間は、1秒くらいの差までにそろえる
  const fork = (back, front) => Object.assign([...back, ...front], { fork: true });
  const STAGES = [
    { limit: 43, blocks: [
    // ハードル: よける → 跳ぶ。加速床のすぐあとは、斬って進める
    all('................'),
    ['..............', '..............', '......H.......', '..............'],
    ['......H.......', '......H.......', '..............', '..............'],
    all('......H.......'),
    ['............', '....>>......', '....>>......', '............'],
    all('......H.......'),
    '|',
    // 分かれ道: 奥は骨ボードで沼、手前はドリンクでハードル
    fork(['....S...gggggggggggggggggggggggggggggggg....',
          '........gggggggggggggggggggggggggggggggg....'],
         ['....o.......H.............H.................',
          '............H.............H.................']),
    '|',
    // 合流: ボードの人も、ここで跳んで降りる
    all('....H.......'),
    ['....>>......', '....>>......', '............', '............'],
    all('......H.........'),
    ] },
    { limit: 44, blocks: [
    // 沼: よける → ひと跳びで越える
    all('............'),
    ['....ggggg.....', '....ggggg.....', '..............', '..............'],
    ['..............', '..............', '....gggggg....', '....gggggg....'],
    all('....H.......'),
    all('....ggg.......'),
    // ジャンプ台: 沼を飛び越す。1列は、台を使わなくても通れる
    ['.......ggggggg.....', '.......ggggggg.....', '....^..ggggggg.....', '...................'],
    '|',
    // 分かれ道: 手前が沼、奥がハードル
    fork(['....o.......H.............H.................',
          '............H.............H.................'],
         ['....S...gggggggggggggggggggggggggggggggg....',
          '........gggggggggggggggggggggggggggggggg....']),
    '|',
    // 合流
    all('....H.......'),
    ['...................', '....^..ggggggg.....', '....^..ggggggg.....', '.......ggggggg.....'],
    all('....H.........'),
    ] },
    { limit: 43, blocks: [
    // ここまでのまとめ
    all('............'),
    ['..............', '......H.......', '......H.......', '..............'],
    ['....gggggg....', '....>>........', '....gggggg....', '....gggggg....'],
    all('......H.......'),
    ['...................', '....^..ggggggg.....', '.......ggggggg.....', '...................'],
    all('......H.......'),
    '|',
    // 分かれ道: 沼の側は、ボードに乗ったままハードルをよける
    fork(['....S...ggggggggggggggggggggggggggggggHggggggggggggg....',
          '........ggggggggggggHggggggggggggggggggggggggggggggg....'],
         ['....o.......H............H............H.................',
          '............H............H............H.................']),
    '|',
    // 合流
    all('....H.......'),
    ['....>>......', '....>>......', '....>>......', '....>>......'],
    ] },
    { limit: 48, blocks: [
    // 沼の蛇行: 手前 → 奥 → 手前 → まん中
    all('............'),
    lane([0, 1], '..gggggg....', '............'),
    lane([2, 3], '..gggggg....', '............'),
    lane([0, 1], '..gggggg....', '............'),
    lane([1, 2], '..gggggg....', '............'),
    all('......H.......'),
    ['..........o.', '............', '..gggggg....', '..gggggg....'],
    lane([0, 1], '..gggggg....', '............'),
    all('......H.......'),
    '|',
    // 分かれ道: 奥は骨ボードで沼を抜け、手前はドリンクを飲んでハードルと穴を越える
    fork(['........ggggggggggggggggggggggHggggggggggggggggggggg....',
          '....S...ggggggggggHgggggggggggggggggggggggHggggggggg....'],
         ['............H........___........H........___............',
          '....o.......H........___........H........___............']),
    '|',
    // 合流
    all('....H.......'),
    lane([0, 1], '..gggggg....', '........>>..'),
    all('......H.........'),
    ] },
    { limit: 47, blocks: [
    // 穴の蛇行: 手前 → 奥 をくり返す
    all('............'),
    lane([0, 1], '.._____.....', '............'),
    lane([2, 3], '.._____.....', '............'),
    lane([0, 1], '.._____.....', '............'),
    lane([2, 3], '.._____.....', '............'),
    lane([0, 1], '.._____.....', '............'),
    all('......H.......'),
    lane([2, 3], '.._____.....', '............'),
    '|',
    // 分かれ道: 手前が沼。どちらの側にも穴
    fork(['....o.......___........H........___........H............',
          '............___........H........___........H............'],
         ['....S...gggggggggg___ggggggggggggggggggggg___ggggggg....',
          '........gggggggggggggggggggggg___ggggggggggggggggggg....']),
    '|',
    // 合流のあと、穴の中の足場にドリンク
    all('....H.......'),
    ['.._____.....', '..__o__.....', '............', '............'],
    lane([2, 3], '.._____.....', '........>>..'),
    all('......H.........'),
    ] },
    { limit: 47, blocks: [
    // 奥と手前のジャンプ台で、高さも揺さぶる
    all('............'),
    lane([0, 1], '.._____.....', '............'),
    lane([2, 3], '.._____.....', '............'),
    lane([0, 1], '....______....', '..^.______....'),
    lane([2, 3], '....______....', '..^.______....'),
    lane([0, 1], '....______....', '..^.______....'),
    all('......H.......'),
    '|',
    // 分かれ道: 奥は骨ボードの蛇行、手前はジャンプ台の連続
    fork(['........ggggggggggggggggggggHHgggggggggggggggggggggg....',
          '....S...ggggggggHHggggggggggggggggggggggHHgggggggggg....'],
         ['..........^.______..............H.....^.______..........',
          '....o.....^.______..............H.....^.______..........']),
    '|',
    // 合流
    all('......H.......'),
    lane([2, 3], '....______....', '..^.______....'),
    lane([0, 1], '....HH........', '..............'),
    all('......H.......'),
    ] },
    { limit: 51, blocks: [
    // 地上の複合: ハードル・沼・穴・加速床が入れ替わる
    all('............'),
    all('....H.......'),
    ['..gggggg....', '..gggggg....', '.....H......', '.....H......'],
    ['..>>........', '............', '.._____.....', '.._____.....'],
    all('....H.......'),
    lane([0, 1], '..gggggg....', '............'),
    lane([0, 1], '..HH..HH....', '............'),
    all('......H.......'),
    '|',
    // 分かれ道: 手前が沼
    fork(['....o.......H........___.......___........H.............',
          '............H........___.......___........H.............'],
         ['....S...ggggggggggHgggggggggggggggggggggggHggggggggg....',
          '........ggggggggggggggggggggg___gggggggggggggggggggg....']),
    '|',
    // 合流のあと、跳んだ先ですぐ横へ。沼の中にドリンク
    all('....H.......'),
    lane([0, 1], '.._____.....', '....H.......'),
    ['............', '............', '..ggoggg....', '..gggggg....'],
    all('....H.......'),
    all('....___.....'),
    all('......H.........'),
    ] },
    { limit: 53, blocks: [
    // 高さの複合: ジャンプ台の着地のあとに、次の仕掛け
    all('............'),
    lane([0, 1], '.._____.....', '....H.......'),
    lane([2, 3], '....______....', '..^.______....'),
    all('....H.......'),
    lane([0, 1], '....gggggg....', '..^.gggggg....'),
    lane([2, 3], '.._____.....', '............'),
    lane([0, 1], '..HH..HH....', '............'),
    all('......H.......'),
    '|',
    // 分かれ道: 奥は沼と穴、手前はジャンプ台と穴
    fork(['........ggggggggg___ggggggggggggggggggggg___gggggggg....',
          '....S...gggggggggggggggggggggHHggggggggggggggggggggg....'],
         ['..........^.______.............___........H.............',
          '....o.....^.______.............___........H.............']),
    '|',
    // 合流のあと、続けて跳ぶ → 穴の中の足場にドリンク
    all('......H.......'),
    all('....___.....'),
    ['............', '............', '..__o__.....', '.._____.....'],
    all('....H.......'),
    lane([2, 3], '....______....', '..^.______....'),
    all('......H.........'),
    ] },
    { limit: 53, blocks: [
    // 総まとめ
    all('............'),
    ['.....H......', '.....H......', '..gggggg....', '..gggggg....'],
    lane([0, 1], '.._____.....', '............'),
    ['............', '..>>........', '..>>........', '............'],
    all('....H.......'),
    lane([2, 3], '....______....', '..^.______....'),
    lane([0, 1], '..gggggg....', '....H.......'),
    all('....___.....'),
    lane([0, 1], '....______....', '..^.______....'),
    '|',
    // いちばん長い分かれ道: 骨ボードで壁・沼・穴を抜けるか、ドリンクで全部越えるか
    fork(['........ggggggggggggggggggg___ggggggggggggggggggg___gggg....',
          '....S...ggggggggHHggggggggggggggggggggHHgggggggggggggggg....'],
         ['............H.....^.______.............___.......H..........',
          '....o.......H.....^.______.............___.......H..........']),
    '|',
    // 合流から、出口まで
    all('......H.......'),
    lane([2, 3], '..HH..HH....', '............'),
    lane([0, 1], '.._____.....', '............'),
    all('....___.....'),
    all('......H.........'),
    ] },
  ];

  function build({ blocks, limit }) {
    const rows = ['', '', '', ''];   // rows[0] が手前
    const stations = [], forks = [];   // forks: 分かれ道の [始まり, 終わり]
    for (const b of blocks) {
      if (b === '|') { stations.push(rows[0].length); continue; }
      if (b.length !== 4 || b.some(r => r.length !== b[0].length)) throw new Error('block size: ' + b.join('/'));
      if (b.fork) forks.push([rows[0].length, rows[0].length + b[0].length]);
      for (let r = 0; r < 4; r++) rows[r] += b[3 - r];
    }
    return { rows, stations, forks, length: rows[0].length, limit: limit * PACE };
  }
  const AREA = 3, areaOf = n => Math.floor(n / AREA);   // 1エリアの区画（ステージ）の数。STAGES を前から3つずつ、エリア1、エリア2… とする
  const stages = STAGES.map(build), course = {};   // course: いま走っているステージ。中身を入れ替えるので、控えずにそのつど読む
  const setStage = n => Object.assign(course, stages[n]);
  setStage(0);

  const cell = (c, r) => (c < 0 || c >= course.length || r < 0 || r > 3) ? '.' : course.rows[r][c];
  const rowOf = z => Math.max(0, Math.min(3, Math.floor(z)));
  const tileAt = (x, z) => cell(Math.floor(x), rowOf(z));
  const isPit = (x, z) => tileAt(x - 0.25, z) === '_' && tileAt(x, z) === '_' && tileAt(x + 0.25, z) === '_';

  function newState() {
    return {
      t: 0, x: 2, y: 0, z: 1.5, vx: 0, vy: 0,
      ground: true, air: 0, landT: 9, coy: 0, buf: 9, early: false, cut: false,
      chain: 0, board: false, got: [], drinks: [], power: 0, smashed: [], stun: 0, fall: false, wait: 0, hit: [], station: 0, finish: 0, finishRem: 0,
      glide: false, glideT: C.GLIDE_MAX, reap: 0, swing: 0, sliced: [],
    };
  }
  const clone = s => Object.assign({}, s, { hit: s.hit.slice(), got: s.got.slice(), drinks: s.drinks.slice(), smashed: s.smashed.slice(), sliced: s.sliced.slice() });

  const toward = (v, target, d) => v < target ? Math.min(target, v + d) : Math.max(target, v - d);

  // 転倒・落下でスケボーを失う
  function drop(s, ev) { if (s.board) { s.board = false; ev.push('drop'); } }

  // i: {dx, dz, jump(押下中), press(押した瞬間)}  ev: 起きたことの配列
  function step(s, i, ev) {
    const dt = C.DT;
    s.t += dt;
    if (s.power > 0) { s.power = Math.max(0, s.power - dt); if (!s.power) ev.push('sober'); }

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
      const top = s.power > 0 ? C.POWER_RUN : s.board ? C.BOARD_RUN : C.RUN;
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

    // ハードル（墓標・茨柵）: パワーアップ中は触れるだけでなぎ倒す。魂刈り帯電中なら大鎌で斬り伏せて加速
    const col = Math.floor(s.x);
    if (tile === 'H' && s.y < C.HURDLE_H) {
      const id = col * 4 + rowOf(s.z);
      const off = s.x - col - 0.5;
      if (!s.hit.includes(id) && !s.sliced.includes(id) && !s.smashed.includes(id)) {
        if (s.power > 0 && !stunned) { s.smashed.push(id); s.vx = Math.min(C.MAX, s.vx + C.REAP_BOOST); ev.push('smash'); }
        else if (s.reap > 0 && !stunned && off > -0.46 && off < 0.35) {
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

    // ドリンク: 取るとパワーアップする。続けて取ると、残りは満タンに戻る
    if (tile === 'o' && s.y < 1.5 && !stunned) {
      const id = col * 4 + rowOf(s.z);
      if (!s.drinks.includes(id)) { s.drinks.push(id); s.power = C.POWER_DUR; ev.push('drink'); }
    }

    if (s.station < course.stations.length && s.x >= course.stations[s.station]) { s.station++; ev.push('station'); }
    if (!s.finish && s.x >= course.length) {
      const over = (s.x - course.length) / Math.max(s.vx, 1);
      s.finish = s.t - over;
      s.finishRem = course.limit - s.finish;
      ev.push('goal');
    }
  }

  const api = { C, AREA, areaOf, stages, course, setStage, cell, rowOf, tileAt, isPit, newState, clone, step };
  if (typeof module !== 'undefined') module.exports = api; else root.SIM = api;
})(typeof window !== 'undefined' ? window : globalThis);
