// ゲームの状態（RUN.G）と、始める・終える・時間の計算
(function (RUN) {
  'use strict';
  const { C, course, newState, trainX } = SIM;
  const G = RUN.G, { COL, calm, STOP, camTarget, save } = RUN;

  Object.assign(G, {
    // 進行
    mode: null,          // ready（出走前）→ count（3, 2, 1）→ run → goal か fail
    s: null,             // 物理の状態（sim.js の newState）
    clock: 0,            // 起動からの実時間（秒）
    tick: 0, endT: 0,    // 進めた回数、ゴール・時間切れからの時間
    countT: 0, countNum: 0, goFlash: 0,
    paused: false, press: false, result: null,
    rec: null,           // 走りの記録（ゴーストになる）
    splits: [],          // 各駅を通ったときの死神の時計（trainT）
    split: null,         // 駅で出す自己ベストとの差 { d: 残り時間の差（多ければ +）, t: 出してからの時間 }
    gains: null,         // 結果で出す区間ごとの差。比べる自己ベストがなければ null
    // 見た目
    cam: 0, lead: 0, vivid: 0, shake: 0, freezeFlash: 0, phase: 0,   // vivid: 速いほど 1 に近づき、景色が赤くなる
    winT: 0, winBurst: false,
    loose: null, parts: [], hops: [], slashes: [], scarf: [],        // 失った骨ボード、火花、波紋、斬撃、首のタオル
    // 主人公の予備動作・切り替わり動作（物理入力は遅らせず、短くキレのある補間と伸縮で表現）
    act: { type: '', t: 0, dur: 0 }, anim: null, zMove: 0, wasBrake: false,
    menu: null,          // オプションを開いているときだけ { sel, armed }
  });
  function resetAnim() {
    G.act = { type: '', t: 0, dur: 0 }; G.zMove = 0; G.wasBrake = false;
    G.anim = { init: false, lean: 0.08, hipY: 30, legs: [[0, 0], [0, 0]], arms: [[0, 0], [0, 0]], sx: 1, sy: 1, zTilt: 0 };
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
    G.press = false; G.result = null; G.loose = null; G.parts = []; G.hops = []; G.slashes = []; G.scarf = [];
    G.lead = 0; G.shake = 0; G.freezeFlash = 0; resetAnim(); G.cam = camTarget();
  }
  // ゴースト再生用の経過時間
  const raceT = () => (G.mode === 'ready' || G.mode === 'count') ? 0 : G.mode === 'goal' ? G.result.time + G.endT : G.s.t;
  // 幽霊列車の進行時間（魂を取って停止中は進まない。ゴール後は停止明けに終点へ流れ込む）
  const trainClock = () => (G.mode === 'ready' || G.mode === 'count') ? 0 : G.mode === 'goal' ? G.result.trainT + Math.max(0, G.endT - G.result.freeze) : G.s.trainT;
  const remTime = () => (G.mode === 'ready' || G.mode === 'count') ? C.LIMIT : G.mode === 'goal' ? G.result.rem : Math.max(0, C.LIMIT - G.s.trainT);
  const isFrozen = () => (G.mode === 'run' && G.s.freeze > 0) || (G.mode === 'goal' && G.endT < G.result.freeze);
  // 幽霊列車の先頭。カウントダウン 0.00 ちょうどに終点の線へ着き、そこから少し先まで流れて止まる
  const trainPos = t => t <= C.LIMIT ? trainX(t) : course.length + STOP * (1 - Math.exp(-(trainX(1) - trainX(0)) * (t - C.LIMIT) / STOP));
  // 駅を通ったとき: 死神の時計を控え、自己ベストの同じ駅との差を出す
  function passStation() {
    G.splits.push(G.s.trainT);
    const b = G.best && G.best.splits;
    if (b) G.split = { d: b[G.splits.length - 1] - G.s.trainT, t: 0 };
  }
  // 走り終えた区間ごとの、自己ベストとの差。ends: 駅（とゴール）を通ったときの死神の時計
  function segmentGains(ends) {
    if (!G.best || !G.best.splits) return null;
    const b = G.best.splits.concat(C.LIMIT - G.best.rem), at = (a, k) => k ? a[k - 1] : 0;
    return ends.map((t, k) => (b[k] - at(b, k)) - (t - at(ends, k)));
  }
  function fail() { G.mode = 'fail'; G.endT = 0; G.gains = segmentGains(G.splits); }
  function finish() {
    G.mode = 'goal'; G.endT = 0; G.gains = segmentGains(G.splits.concat(C.LIMIT - G.s.finishRem));
    const old = G.best ? G.best.rem : null, isBest = old === null || G.s.finishRem > old;
    const ghost = G.best && G.best.rec ? G.best.ghost : null;
    const leadG = ghost === null || G.s.finishRem > (G.best.ghostRem === undefined ? -1 : G.best.ghostRem);
    G.result = { time: G.s.finish, rem: G.s.finishRem, trainT: C.LIMIT - G.s.finishRem, freeze: G.s.freeze, old, isBest, ghost };
    if (isBest || leadG) {
      G.best = {
        rem: isBest ? G.s.finishRem : old,
        time: isBest ? G.s.finish : G.best.time,
        splits: isBest ? G.splits : G.best.splits,
        rec: leadG ? G.rec : G.best.rec,
        ghost: leadG ? G.s.finish : ghost,
        ghostRem: leadG ? G.s.finishRem : G.best.ghostRem,
      };
      save();
    }
  }
  function burst(n, c) {
    for (let k = 0; k < n; k++) G.parts.push({ x: G.s.x, y: G.s.y + 0.5, z: G.s.z, vx: G.s.vx * 0.5 + (Math.random() - 0.5) * 10, vy: Math.random() * 9, t: 0.6, c });
  }

  Object.assign(RUN, { raceT, reset, triggerAct, dust, trainClock, finish, fail, passStation, burst, isFrozen, trainPos, remTime });
})(window.RUN);
