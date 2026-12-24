// 主人公とゴーストの姿勢選びと、2D版の描画
(function (RUN) {
  'use strict';
  const { C, rowOf, isPit } = SIM;
  const G = RUN.G, V = RUN.V, { COL, SX, SY, F, mix, clamp, X, Y, g, line, disc, ghostAt, drawBoard, figure } = RUN;

  function shadow(x, z, y, a) {
    if (isPit(x, z)) return;
    const q = 1 / (1 + y * 0.35);
    g.globalAlpha = a; g.fillStyle = COL.shade; g.beginPath(); g.ellipse(X(x, z), Y(z), SX * q, SY * q, 0, 0, 7); g.fill(); g.globalAlpha = 1;
  }

  function ghostLook() {
    const p = ghostAt(); if (!p) return null;
    const [x, y, z, st] = p;
    if (X(x, z) < -60 || X(x, z) > V.W + 60 || y < -0.5) return null;
    const flags = p[4] || 0;
    const up = (flags & 1) && (st < 2 || st === 4);
    const gl = !!(flags & 2) && st === 1;
    const sw = !!(flags & 4);
    const rp = !!(flags & 8);
    const pose = up && st < 2 ? 'skate' : gl ? 'glide' : ['run', 'air', 'stun', 'fall', G.result && G.result.time < G.result.ghost ? 'lose' : 'win'][st];
    return { x, y, z, up, pose, ph: st === 2 ? p[5] : x * 1.55, opts: { ghost: true, swing: sw ? 0.14 : 0, reap: rp ? 1 : 0, glideT: gl ? 0.3 : 0 } };
  }
  function drawGhost() {
    const l = ghostLook(); if (!l) return;
    const { x, y, z, up } = l, gc = mix('#66D6DE', '#B0F7FF', G.vivid);
    shadow(x, z, y, 0.4);
    g.save(); g.globalAlpha = 0.56;
    if (up) drawBoard(X(x, z), Y(z, y), 0, gc, false, true);
    figure(X(x, z), Y(z, y) - (up ? 14 * F : 0), l.pose, l.ph, 10, 1, gc, false, F, l.opts);
    g.restore();
  }

  const deckTilt = () => G.s.ground ? 0 : clamp(-G.s.vy * 0.03, -0.35, 0.25);
  function heroLook() {   // いまの姿勢の名前と位相。復活直後の点滅で見えないときは null
    let pose = 'run', ph = G.phase;
    if (G.mode === 'ready') pose = 'idle';
    else if (G.mode === 'count') pose = 'set';
    else if (G.s.fall) { pose = 'fall'; ph = -G.s.y * 0.5; }
    else if (G.s.stun > 0) { pose = 'stun'; ph = 1 - G.s.stun / C.STUN; }
    else if (!G.s.ground) pose = G.s.glide ? 'glide' : 'air';
    else if (G.mode === 'goal') pose = G.s.vx < 0.4 ? 'win' : 'brake';
    else if (G.mode === 'fail') pose = G.s.vx < 0.4 ? 'lose' : 'brake';
    if (G.s.wait > 0 && Math.floor(G.clock * 16) % 2) return null;
    if (G.s.board && (pose === 'run' || pose === 'air' || pose === 'glide')) pose = 'skate';
    return { pose, ph };
  }
  const heroOpts = dt => ({ reap: G.s.reap, swing: G.s.swing, glideT: G.s.glideT, winT: G.winT, heroAnim: true, rdt: dt / C.PACE });
  // 着地加速タイミングの輪の大きさ（出さないときは 0）
  const hopRing = () => G.mode === 'run' && !G.s.board && !G.s.ground && !G.s.fall && G.s.vy < 0 && G.s.y > 0 && !isPit(G.s.x, G.s.z) ? 1 + G.s.y * 0.9 : 0;

  function drawHero(dt) {
    const look = heroLook(); if (!look) return;
    const { pose, ph } = look;
    const px = X(G.s.x, G.s.z), py = Y(G.s.z, G.s.y) - (G.s.board ? 14 * F : 0);

    g.save();
    if (G.s.fall) { g.beginPath(); g.rect(0, 0, V.W, Y(rowOf(G.s.z))); g.clip(); }
    shadow(G.s.x, G.s.z, Math.max(0, G.s.y), 0.9);
    // 着地加速タイミングの魔法陣リング
    const q = hopRing();
    if (q) {
      g.strokeStyle = G.s.glide ? COL.soul : COL.gold; g.lineWidth = 3.5;
      g.beginPath(); g.ellipse(X(G.s.x, G.s.z), Y(G.s.z), SX * q, SY * q, 0, 0, 7); g.stroke();
    }
    // 首に巻いた汗拭きタオル（後ろへパタパタなびく）
    if (G.scarf.length) {
      line(COL.ink, 11.5, G.scarf, 0.85);
      line(COL.white, 8, G.scarf, 0.95);
      line(G.s.reap > 0 ? COL.soul : '#4A90D9', 2.6, G.scarf, 0.9);
    }
    const neck = figure(px, py, pose, ph, G.s.vx, G.s.vy, COL.jersey, true, F, heroOpts(dt));
    // 首元のタオル結び目
    disc(COL.white, neck[0], neck[1] + 2, 3.6 * F);
    if (G.s.board) drawBoard(px, py + 14 * F, deckTilt(), COL.bone, true, false);
    g.restore();
    towel(neck, pose, dt);
  }
  // 首のタオルのなびき
  function towel(neck, pose, dt) {
    const n = 9, seg = (5.5 + 4 * G.vivid) * F;
    if (!G.scarf.length) for (let i = 0; i < n; i++) G.scarf.push([neck[0] - i * seg, neck[1]]);
    G.scarf[0] = neck;
    for (let i = 1; i < n; i++) {
      const p = G.scarf[i], q = G.scarf[i - 1], wind = G.s.vx * 22 + (pose === 'win' ? 60 : pose === 'set' ? 32 : G.s.glide ? 28 : 14);
      p[0] -= wind * dt;
      p[1] += ((pose === 'win' ? 14 : 58) - G.s.vx * 5 + Math.sin(G.clock * 14 - i * 0.9) * (G.s.vx * 9 + (pose === 'win' ? 34 : 18))) * dt;
      const dx = p[0] - q[0], dy = p[1] - q[1], l = Math.hypot(dx, dy) || 1;
      p[0] = q[0] + dx / l * seg; p[1] = q[1] + dy / l * seg;
    }
  }

  Object.assign(RUN, { drawGhost, drawHero, ghostLook, deckTilt, heroLook, heroOpts, hopRing, towel });
})(window.RUN);
