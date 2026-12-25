// 1コマの流れ（進める → 描く）と起動。最後に読み込む
(function (RUN) {
  'use strict';
  const { C, course, cell, rowOf } = SIM;
  const G = RUN.G, V = RUN.V, {
    D, SH, S, clamp, lerp, calm, S3, rise, cv, in3d, camTarget, Y, g, pen, resize, ghostAt, openIntro, openEnding, raceT,
    remTime, isPowered, pollPad, update, drawSky, drawBand,
    drawEffects, armed, drawTrack, drawUI, drawWorld, COL, scene3d, heroMarks, drawIntro, drawEnding, drawWake, INTRO,
  } = RUN;

  S3.setup({ S, D, SH, VY: rise(0.72) / 0.72 });

  // ms: 前のコマからの実時間（ミリ秒）
  let warm = false;
  function render(dt, ms) {
    G.veil = Math.max(0, G.veil - ms / 280);
    if (G.mode === 'map' || G.mode === 'intro' || G.mode === 'ending') {
      if (in3d() && !warm) { warm = true; S3.draw(scene3d(0, 0, 0), 0); }   // 走り出してから止まらないよう、マップの裏で1回描いておく
      g.setTransform(V.k, 0, 0, V.k, 0, 0);
      if (G.mode === 'intro') return drawIntro(dt);
      if (G.mode === 'ending') return drawEnding(dt);
      drawWorld(dt); drawVeil();
      if (G.wake !== null) { drawWake(G.wake); G.wake += ms / 1000; if (G.wake >= INTRO.WAKE) G.wake = null; }
      return;
    }
    const v = (G.mode === 'ready' || G.mode === 'count') ? 0 : G.s.vx, e = 1 - Math.exp(-dt * 5);
    G.vivid += (clamp((v - 9.5) / 5, 0, 1) - G.vivid) * e;
    G.lead += (clamp((v - 5) / 9, 0, 1) - G.lead) * (1 - Math.exp(-dt * 2));
    G.cam = camTarget();
    if (G.mode === 'goal' || G.mode === 'fail') {   // 逃げ切ったら終点へ、時間切れなら倒れた主人公と昇る魂を中ほどに映す
      const goal = G.mode === 'goal', q = calm.matches ? 1 : clamp(G.endT / (goal ? 0.9 : 0.6), 0, 1);
      G.cam = lerp(G.cam, goal ? course.length - V.W / S * 0.12 : G.s.x - V.W / S * 0.4, q * q * (3 - 2 * q));
    }
    V.oy = 0; V.oy = G.s.fall ? 0 : Math.max(0, 106 - Y(G.s.z, G.s.y));
    G.shake = Math.max(0, G.shake - dt * 4);
    G.drinkFlash = Math.max(0, G.drinkFlash - dt * 2.5);
    G.goFlash = Math.max(0, G.goFlash - dt / C.PACE);
    if (G.split && (G.split.t += dt / C.PACE) > RUN.SPLIT_SHOW) G.split = null;
    G.phase += v * dt * 1.55;

    const wob = G.shake && !calm.matches, qx = wob ? Math.sin(G.clock * 90) * 7 * G.shake : 0, qy = wob ? Math.cos(G.clock * 70) * 5 * G.shake : 0;
    skyPen.g.setTransform(V.k, 0, 0, V.k, qx * V.k, qy * V.k);
    drawSky(skyPen);
    const now = scene3d(qx, qy, dt);
    S3.draw(now, ms);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    g.setTransform(V.k, 0, 0, V.k, qx * V.k, qy * V.k);
    heroMarks(now.hero); drawEffects(dt);
    g.setTransform(V.k, 0, 0, V.k, 0, 0);
    drawBand(); drawTrack(); drawUI(); drawVeil();
  }

  const drawVeil = () => { if (G.veil > 0) { g.globalAlpha = G.veil; g.fillStyle = COL.ink; g.fillRect(0, 0, V.W, V.H); g.globalAlpha = 1; } };
  const skyPen = pen(S3.sky);
  let last = 0, acc = 0, still = 0;
  function frame(now) {
    const ms = now - last, dt = Math.min(0.05, ms / 1000 || 0); last = now;
    pollPad();
    if (G.mode !== 'map' && G.mode !== 'intro' && !in3d()) {   // 3Dの読み込み中か、描画が途中で失われたとき: 使えるようになるまで止めて待つ
      if (G.mode === 'run' || G.mode === 'count') G.paused = true;
      SND.music(0); requestAnimationFrame(frame); return;
    }
    if (!G.paused) {
      G.clock += dt; acc += dt * C.PACE;
      while (acc >= C.DT) {
        if (G.mode === 'ready' || G.mode === 'count') { G.ghostRec = G.best && G.best.rec; G.ghostWho = G.best && G.best.who || 0; }
        update(); acc -= C.DT;
      }
      SND.music(G.mode === 'run' ? Math.max(G.s.vx, 1) : 0);
    }
    still = G.paused && !V.resized ? still + 1 : 0; V.resized = false;
    if (still % 10 < 2) render(G.paused ? 0 : dt * C.PACE, G.paused ? 0 : ms);   // 一時停止中は絵が変わらないので、ときどきだけ描き直す
    requestAnimationFrame(frame);
  }

  resize(); (new URLSearchParams(location.search).has('ending') ? openEnding : openIntro)(); requestAnimationFrame(frame);
  window.GAME = {
    get state() {
      return {
        mode: G.mode, who: G.who, stage: G.stage, open: G.open, count: G.countNum, winT: G.winT, paused: G.paused, touch: G.touch, ghostOn: G.ghostOn, menu: G.menu, armed: !!armed(), hasGhost: !!(G.best && G.best.rec), ghostTime: G.best && G.best.ghost,
        x: G.s.x, y: G.s.y, z: G.s.z, vx: G.s.vx, t: G.s.t, rem: remTime(), power: G.s.power, powered: isPowered(),
        drinks: G.s.drinks.length, board: G.s.board, glide: G.s.glide, glideT: G.s.glideT, reap: G.s.reap, swing: G.s.swing,
        sliced: G.s.sliced.length, smashed: G.s.smashed.length, out: G.out, go: G.go, map: G.map, intro: G.intro, ending: G.ending, wake: G.wake, floor: cell(Math.floor(G.s.x), rowOf(G.s.z)), best: G.best && G.best.rem, result: G.result, clock: raceT(),
        ghost: ghostAt()
      };
    },
  };
})(window.RUN);
