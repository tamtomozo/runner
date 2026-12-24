// 1コマの流れ（進める → 描く）と起動。最後に読み込む
(function (RUN) {
  'use strict';
  const { C, course, cell, rowOf } = SIM;
  const G = RUN.G, V = RUN.V, {
    D, SH, S, clamp, lerp, calm, S3, rise, cv, in3d, camTarget, Y, mainPen, g, pen, resize, ghostAt, reset, raceT, trainClock,
    remTime, isFrozen, trainPos, pollPad, update, drawSky, drawTrain, drawFloor, drawBand, drawStations, drawHops, drawRows,
    drawEffects, armed, drawMap, drawUI, scene3d, heroMarks,
  } = RUN;

  if (S3) S3.setup({ S, D, SH, VY: rise(0.72) / 0.72 });   // 高さは障害物の上端が2D版と揃う縮尺

  // ms: 前のコマからの実時間（ミリ秒）
  function render(dt, ms) {
    const v = (G.mode === 'ready' || G.mode === 'count') ? 0 : G.s.vx, e = 1 - Math.exp(-dt * 5);
    G.vivid += (clamp((v - 9.5) / 5, 0, 1) - G.vivid) * e;
    G.lead += (clamp((v - 5) / 9, 0, 1) - G.lead) * (1 - Math.exp(-dt * 2));
    const near = G.mode === 'fail' ? 1 : RUN.doomed() ? 0.6 : 0;   // 追いついた死神は踏み込み、画面にも少し入れる
    G.close += (near - G.close) * (1 - Math.exp(-dt / C.PACE * (G.mode === 'fail' ? 25 : 6)));
    G.cam = camTarget() - V.W / S * 0.08 * G.close;
    if (G.mode === 'goal' || G.mode === 'fail') {   // 逃げ切ったら終点へ、追いつかれたら死神も入るように主人公を右へ寄せる
      const goal = G.mode === 'goal', q = calm.matches ? 1 : clamp(G.endT / (goal ? 0.9 : 0.35), 0, 1);
      G.cam = lerp(G.cam, goal ? course.length - V.W / S * 0.12 : G.s.x - V.W / S * 0.42, q * q * (3 - 2 * q));
    }
    V.oy = 0; V.oy = G.s.fall ? 0 : Math.max(0, 106 - Y(G.s.z, G.s.y));
    G.shake = Math.max(0, G.shake - dt * 4);
    G.freezeFlash = Math.max(0, G.freezeFlash - dt * 2.5);
    G.goFlash = Math.max(0, G.goFlash - dt / C.PACE);
    if (G.split && (G.split.t += dt / C.PACE) > RUN.SPLIT_SHOW) G.split = null;
    G.phase += v * dt * 1.55;

    const wob = G.shake && !calm.matches, qx = wob ? Math.sin(G.clock * 90) * 7 * G.shake : 0, qy = wob ? Math.cos(G.clock * 70) * 5 * G.shake : 0;
    const d3 = in3d(), sky = d3 ? skyPen : mainPen;
    sky.g.setTransform(V.k, 0, 0, V.k, qx * V.k, qy * V.k);
    drawSky(sky);
    if (d3) {
      const now = scene3d(qx, qy, dt);
      S3.draw(now, ms);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(V.k, 0, 0, V.k, qx * V.k, qy * V.k);
      heroMarks(now.hero);
    } else if (G.close > 0.02) { drawFloor(); drawStations(); drawTrain(); }   // 追いついた死神は床の上まで来る
    else { drawTrain(); drawFloor(); drawStations(); }

    drawHops(dt, d3);
    if (!d3) drawRows(dt);
    drawEffects(dt, d3);
    g.setTransform(V.k, 0, 0, V.k, 0, 0);
    drawBand(); drawMap(); drawUI();
  }

  const skyPen = S3 && pen(S3.sky);
  let last = 0, acc = 0, still = 0;
  function frame(now) {
    const ms = now - last, dt = Math.min(0.05, ms / 1000 || 0); last = now;
    pollPad();
    if (!G.paused) {
      G.clock += dt; acc += dt * C.PACE;
      while (acc >= C.DT) {
        if (G.mode === 'ready' || G.mode === 'count') G.ghostRec = G.best && G.best.rec;
        update(); acc -= C.DT;
      }
      SND.music(G.mode === 'run' ? Math.max(G.s.vx, 1) : 0);
    }
    still = G.paused && !V.resized ? still + 1 : 0; V.resized = false;
    if (still % 10 < 2) render(G.paused ? 0 : dt * C.PACE, G.paused ? 0 : ms);   // 一時停止中は絵が変わらないので、ときどきだけ描き直す
    requestAnimationFrame(frame);
  }

  resize(); reset(); requestAnimationFrame(frame);
  window.GAME = {
    get state() {
      return {
        mode: G.mode, count: G.countNum, winT: G.winT, paused: G.paused, touch: G.touch, ghostOn: G.ghostOn, menu: G.menu, armed: !!armed(), hasGhost: !!(G.best && G.best.rec), ghostTime: G.best && G.best.ghost,
        x: G.s.x, y: G.s.y, z: G.s.z, vx: G.s.vx, t: G.s.t, trainT: G.s.trainT, rem: remTime(), freeze: G.s.freeze, frozen: isFrozen(),
        souls: G.s.souls.length, board: G.s.board, glide: G.s.glide, glideT: G.s.glideT, reap: G.s.reap, swing: G.s.swing,
        sliced: G.s.sliced.length, tier: G.tier, reaper: G.reaper, floor: cell(Math.floor(G.s.x), rowOf(G.s.z)), best: G.best && G.best.rem, result: G.result, clock: raceT(),
        ghost: ghostAt(), train: trainPos(trainClock()),
      };
    },
  };
})(window.RUN);
