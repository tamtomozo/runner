// ゲームの状態（RUN.G）と、始める・終える・時間の計算
(function (RUN) {
  'use strict';
  const { C, course, stages, areaOf, newState } = SIM;
  const G = RUN.G, { COL, INTRO, ENDING, calm, camTarget, save, enter, unlock, sawIntro } = RUN;

  Object.assign(G, {
    // 進行
    mode: null,          // intro（導入。起動したときだけ）→ map（ステージ選び）→ ready（オプションを開いている間だけ止まる）→ count（3, 2, 1）→ run → goal か fail
    s: null,             // 物理の状態（sim.js の newState）
    clock: 0,            // 起動からの実時間（秒）
    tick: 0, endT: 0,    // 進めた回数、ゴール・時間切れからの時間
    countT: 0, countNum: 0, goFlash: 0,
    paused: false, press: false, result: null,
    rec: null,           // 走りの記録（ゴーストになる）
    splits: [],          // 各駅を通ったときに使っていた時間
    split: null,         // 駅で出す自己ベストとの差 { d: 残り時間の差（多ければ +）, t: 出してからの時間 }
    gains: null,         // 結果で出す区間ごとの差。比べる自己ベストがなければ null
    // 見た目
    cam: 0, lead: 0, vivid: 0, shake: 0, drinkFlash: 0, phase: 0,   // vivid: 速いほど 1 に近づき、景色が赤くなる
    winT: 0, winBurst: false,
    loose: null, parts: [], hops: [], slashes: [], tie: [],          // 失った骨ボード、火花、波紋、斬撃、ネクタイ
    // 主人公の予備動作・切り替わり動作（物理入力は遅らせず、短くキレのある補間と伸縮で表現）
    act: { type: '', t: 0, dur: 0 }, anim: null, zMove: 0, wasBrake: false,
    out: null,           // 時間切れで体から抜けた魂 { x, z, t: 抜けてからの実時間 }
    go: false,           // 時間切れの札で選んでいるもの（false もう一度、true マップへ）
    fresh: 0,            // 開いたばかりで、まだマップで見せていないステージ（なければ 0）
    map: null,           // マップを開いているときだけ { pos: 主人公のいる所（ステージの番号。橋の上なら小数）, show: 開く場面の時間（なければ null）, cam: 映しているエリア（移る途中なら小数） }
    intro: null,         // 導入の間だけ { t: 始まってからの時間, wait: 3Dの読み込みを待った時間 }
    ending: null,        // 結末の間だけ { t: 始まってからの時間 }
    wake: null,          // 導入のあと、マップで目を開けている間だけ、その時間
    veil: 0,             // 場面が変わるときの暗転（1 → 0）
    menu: null,          // オプションを開いているときだけ { sel, armed }
  });

  // いちばん先のステージをクリア済みなのに次が閉じているとき（あとからステージを足したとき）は、最初のマップで開く
  if (G.bests[G.open] && G.open + 1 < stages.length) { enter(G.open); unlock(G.open + 1); G.fresh = G.open; }

  function resetAnim() {
    G.act = { type: '', t: 0, dur: 0 }; G.zMove = 0; G.wasBrake = false;
    G.anim = { init: false, lean: 0.08, nod: 0, hipY: 30, legs: [[0, 0], [0, 0]], arms: [[0, 0], [0, 0]], sx: 1, sy: 1, zTilt: 0 };
  }
  function triggerAct(type, dur) { G.act.type = type; G.act.t = 0; G.act.dur = dur; }
  function dust(n, col) {
    if (calm.matches) return;
    for (let k = 0; k < n; k++) G.parts.push({ x: G.s.x - 0.15 + (Math.random() - 0.5) * 0.4, y: 0.05, z: G.s.z + (Math.random() - 0.5) * 0.18, vx: G.s.vx * 0.2 - 1.2 - Math.random() * 2.5, vy: 1.8 + Math.random() * 3.2, t: 0.28 + Math.random() * 0.12, c: col || COL.boneShade });
  }

  function reset() {
    G.mode = 'ready'; G.s = newState(); G.rec = []; G.tick = 0; G.endT = 0;
    G.countT = 0; G.countNum = 0; G.goFlash = 0; G.winT = 0; G.winBurst = false;
    G.splits = []; G.split = null; G.gains = null;
    G.press = false; G.result = null; G.loose = null; G.parts = []; G.hops = []; G.slashes = []; G.tie = [];
    G.lead = 0; G.out = null; G.map = null; G.shake = 0; G.drinkFlash = 0; resetAnim(); G.cam = camTarget();
  }
  // ---- マップ。閉じているステージは選べない ----
  function openMap() { reset(); G.mode = 'map'; G.map = { pos: G.stage, show: G.fresh ? 0 : null, cam: areaOf(G.stage) }; G.veil = 1; }
  // ---- 導入。オフィス → 題名 → マップ。何か押すと、次の場面へ飛ばせる ----
  function openIntro() { reset(); G.mode = 'intro'; G.intro = { t: G.seen ? INTRO.OFFICE : 0, wait: 0 }; }
  function nextIntro() {
    if (G.intro.t < INTRO.OFFICE) { sawIntro(); G.intro.t = INTRO.OFFICE; }
    else { G.intro = null; openMap(); G.veil = 0; G.wake = 0; if (G.fresh) G.map.show = -INTRO.WAKE; }   // 開く場面は、目を開けてから
  }
  // ---- 結末。最後のステージをゴールしたあと、マップへ戻る前に見せる。朝のオフィス → 最後の言葉 → マップ ----
  function openEnding() { reset(); G.mode = 'ending'; G.ending = { t: 0 }; }
  function nextEnding() {
    if (G.ending.t < ENDING.OFFICE) G.ending.t = ENDING.OFFICE;
    else { G.ending = null; openMap(); }
  }
  const leaveGoal = () => G.stage === stages.length - 1 ? openEnding() : openMap();   // ゴールのあとに進む先
  function pick(n) {
    if (!SIM.stages[n] || n > G.open || n === G.stage) return false;
    enter(n); return true;
  }
  function endShow() { G.map.show = null; enter(G.fresh); G.fresh = 0; }   // 開く場面を終え、主人公を新しいステージへ歩かせる
  function depart() { reset(); G.veil = 1; }
  // ゴースト再生用の経過時間
  const raceT = () => isWaiting() ? 0 : G.mode === 'goal' ? G.result.time + G.endT : G.s.t;
  // 残り時間（ゲーム内の秒）。ゴール後は、そのときの残り
  const remTime = () => G.mode === 'fail' ? 0 : Math.max(0, G.mode === 'goal' ? G.result.rem : course.limit - G.s.t);
  const isWaiting = () => G.mode === 'ready' || G.mode === 'count';   // まだ走り出していない
  const isPowered = () => G.mode === 'run' && G.s.power > 0;   // ドリンクでパワーアップしている
  // ゴール後に向かうコースの縦中央までの、残りの横移動（着いたら 0。奥が +）
  const toMiddle = () => G.mode === 'goal' ? C.ROWS / 2 - G.s.z : 0;
  // 大きく出す残りの秒（5〜1）。出さないときは 0
  const lastSecs = () => { const n = Math.ceil(remTime() / C.PACE - 1e-9); return G.mode === 'run' && n <= 5 ? n : 0; };
  // 駅を通ったとき: 使った時間を控え、自己ベストの同じ駅との差を出す
  function passStation() {
    G.splits.push(G.s.t);
    const b = G.best && G.best.splits;
    if (b) G.split = { d: b[G.splits.length - 1] - G.s.t, t: 0 };
  }
  // 走り終えた区間ごとの、自己ベストとの差。ends: 駅（とゴール）を通ったときに使っていた時間
  function segmentGains(ends) {
    if (!G.best || !G.best.splits) return null;
    const b = G.best.splits.concat(course.limit - G.best.rem), at = (a, k) => k ? a[k - 1] : 0;
    return ends.map((t, k) => (b[k] - at(b, k)) - (t - at(ends, k)));
  }
  function fail() { G.go = false; G.mode = 'fail'; G.endT = 0; G.gains = segmentGains(G.splits); }
  function finish() {
    G.mode = 'goal'; G.endT = 0; G.gains = segmentGains(G.splits.concat(course.limit - G.s.finishRem));
    const old = G.best ? G.best.rem : null, isBest = old === null || G.s.finishRem > old;
    const ghost = G.best && G.best.rec ? G.best.ghost : null;
    const leadG = ghost === null || G.s.finishRem > G.best.ghostRem;
    G.result = { time: G.s.finish, rem: G.s.finishRem, ghost };
    if (G.stage + 1 < stages.length && G.open <= G.stage) { unlock(G.stage + 1); G.fresh = G.stage + 1; }
    if (isBest || leadG) {
      G.best = {
        rem: isBest ? G.s.finishRem : old,
        time: isBest ? G.s.finish : G.best.time,
        splits: isBest ? G.splits : G.best.splits,
        rec: leadG ? G.rec : G.best.rec,
        who: leadG ? G.who : G.best.who,
        ghost: leadG ? G.s.finish : ghost,
        ghostRem: leadG ? G.s.finishRem : G.best.ghostRem,
      };
      save();
    }
  }
  function burst(n, c) {
    for (let k = 0; k < n; k++) G.parts.push({ x: G.s.x, y: G.s.y + 0.5, z: G.s.z, vx: G.s.vx * 0.5 + (Math.random() - 0.5) * 10, vy: Math.random() * 9, t: 0.6, c });
  }

  Object.assign(RUN, { raceT, reset, openIntro, nextIntro, openEnding, nextEnding, leaveGoal, openMap, pick, endShow, depart, triggerAct, dust, finish, fail, passStation, burst, isWaiting, isPowered, toMiddle, remTime, lastSecs });
})(window.RUN);
