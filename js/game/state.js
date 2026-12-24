// ゲームの状態（RUN.G）と、始める・終える・時間の計算
(function (RUN) {
  'use strict';
  const { C, course, newState, reaperX, reaperV, reaperLead } = SIM;
  const G = RUN.G, { COL, calm, STOP, STRIKE, lerp, camTarget, save } = RUN;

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
    tier: 0,             // 追ってくる死神の段（SIM.C.TIERS の番号）
    reaper: null,        // 追ってくる死神の進み方（SIM.newReaper）
    caught: 0,           // 追いつかれた位置
    shift: null,         // 死神の到着が変わったとき { d: 早まった時間, t: 経った実時間 }
    menu: null,          // オプションを開いているときだけ { sel, armed }
  });
  // ---- 死神の段。いつも、まだ振り切っていないいちばん遅い死神が相手になる ----
  // beaten のない古い記録は、その速さで振り切れたはずの段まで済んだことにする
  if (G.best && G.best.beaten === undefined) G.best.beaten = C.TIERS.filter((t, k) => !k || C.LIMIT - G.best.rem < t).length;
  function meetReaper() {
    G.tier = Math.min(C.TIERS.length - 1, G.best ? G.best.beaten : 0);
    G.reaper = SIM.newReaper(C.TIERS[G.tier]); G.shift = { d: 0, t: 1 };
  }
  meetReaper();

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
    meetReaper();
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
  // 死神との差（秒）。0 で追いつかれる。ゴール後は、逃げ切ったときの差
  const remTime = () => {
    if (G.mode === 'fail') return 0;
    if (G.mode === 'goal') return Math.max(0, G.reaper.at - G.result.trainT);
    return Math.max(0, reaperLead(G.reaper, trainClock(), G.s.x));
  };
  const isFrozen = () => (G.mode === 'run' && G.s.freeze > 0) || (G.mode === 'goal' && G.endT < G.result.freeze);
  // 死神の先頭（鎌の先）。追いついたら主人公のそばで止まり、主人公が逃げ切ったら終点の少し先まで流れて止まる
  function trainPos(t) {
    const r = G.reaper;
    if (G.mode === 'fail') return lerp(G.caught, G.s.x + 0.6, 1 - Math.exp(-G.endT * 8));
    return t <= r.at ? reaperX(r, t) : course.length + STOP * (1 - Math.exp(-reaperV(r) * (t - r.at) / STOP));
  }
  // 死神の奥行き。ふだんは奥の道、追いついたら主人公のすぐ後ろまで踏み込む
  const trainZ = () => G.mode === 'fail' ? lerp(4.15, G.s.z + 0.75, Math.min(1, G.endT / C.PACE / STRIKE)) : 4.15;
  // 追いついた死神の大鎌の角度。振りかぶって（正）、STRIKE で振り下ろす（負）
  function strike() {
    if (G.mode !== 'fail') return 0;
    const t = G.endT / C.PACE;
    return t < STRIKE ? 0.9 * Math.min(1, t / STRIKE * 1.4) : lerp(0.9, -0.55, Math.min(1, (t - STRIKE) / 0.09));
  }
  const reaperPace = () => reaperV(G.reaper) / reaperV(SIM.newReaper(C.TIERS[G.tier]));   // 死神のいまの速さが、走り出しの何倍か
  // 駅を通ったとき: 死神の時計を控え、自己ベストの同じ駅との差を出す。区間を死神より速く走っていれば死神を速く、遅ければ遅くする
  function passStation() {
    const k = G.splits.length, t = G.s.trainT, was = G.reaper.at, pace = reaperV(G.reaper);
    G.splits.push(t);
    G.reaper = SIM.chase(G.reaper, t, course.stations[k] - (k ? course.stations[k - 1] : 0), t - (k ? G.splits[k - 1] : 0));
    G.shift = { d: was - G.reaper.at, t: 0 };   // 画面に、死神が速くなった（遅くなった）合図を出す
    if (reaperV(G.reaper) > pace * 1.02) SND.play('reveal');
    const b = G.best && G.best.splits;
    if (b) G.split = { d: b[G.splits.length - 1] - G.s.trainT, t: 0 };
  }
  // 走り終えた区間ごとの、自己ベストとの差。ends: 駅（とゴール）を通ったときの死神の時計
  function segmentGains(ends) {
    if (!G.best || !G.best.splits) return null;
    const b = G.best.splits.concat(C.LIMIT - G.best.rem), at = (a, k) => k ? a[k - 1] : 0;
    return ends.map((t, k) => (b[k] - at(b, k)) - (t - at(ends, k)));
  }
  function fail() { G.caught = G.s.x; G.mode = 'fail'; G.endT = 0; G.gains = segmentGains(G.splits); }
  function finish() {
    G.mode = 'goal'; G.endT = 0; G.gains = segmentGains(G.splits.concat(C.LIMIT - G.s.finishRem));
    const old = G.best ? G.best.rem : null, isBest = old === null || G.s.finishRem > old;
    const ghost = G.best && G.best.rec ? G.best.ghost : null;
    const leadG = ghost === null || G.s.finishRem > (G.best.ghostRem === undefined ? -Infinity : G.best.ghostRem);
    G.result = { time: G.s.finish, rem: G.s.finishRem, trainT: C.LIMIT - G.s.finishRem, freeze: G.s.freeze, old, isBest, ghost, fresh: [] };   // fresh: この走りで初めて振り切った段
    const beaten = G.best ? G.best.beaten : 0, won = Math.max(beaten, G.tier + 1);
    if (won > beaten) G.result.fresh.push(G.tier);
    if (isBest || leadG || won > beaten) {
      G.best = {
        rem: isBest ? G.s.finishRem : old,
        time: isBest ? G.s.finish : G.best.time,
        splits: isBest ? G.splits : G.best.splits,
        rec: leadG ? G.rec : G.best.rec,
        ghost: leadG ? G.s.finish : ghost,
        ghostRem: leadG ? G.s.finishRem : G.best.ghostRem,
        beaten: won,
      };
      save();
    }
  }
  function burst(n, c) {
    for (let k = 0; k < n; k++) G.parts.push({ x: G.s.x, y: G.s.y + 0.5, z: G.s.z, vx: G.s.vx * 0.5 + (Math.random() - 0.5) * 10, vy: Math.random() * 9, t: 0.6, c });
  }

  Object.assign(RUN, { raceT, reset, triggerAct, dust, trainClock, finish, fail, passStation, burst, isFrozen, trainPos, remTime, reaperPace, strike, trainZ });
})(window.RUN);
