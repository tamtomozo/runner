// ゲームの状態から、3D描画に渡す「このコマの様子」を作る
(function (RUN) {
  'use strict';
  const { C, rowOf, isPit } = SIM;
  const G = RUN.G, V = RUN.V, {
    calm, COL, F, clamp, rise, S3, g, trainClock, isFrozen, trainPos, trainZ, strike, bodyPose, sweat, ghostLook, deckTilt, heroLook, heroOpts,
    hopRing, towel,
  } = RUN;

  // 3D描画（STAGE3D.draw）に渡す、このコマの様子
  function scene3d(sx, sy, dt) {
    const up = y => rise(y) * 0.72 / rise(0.72);   // 2D版の高さの縮め方に合わせる
    const look = heroLook(), gh = ghostLook(), fade = (x, y, z) => isPit(x, z) ? 0 : 1 / (1 + Math.max(0, y) * 0.35);
    return {
      cam: G.cam, oy: V.oy, sx, sy, clock: G.clock, dt, calm: calm.matches, vivid: G.vivid, hit: G.s.hit, sliced: G.s.sliced, souls: G.s.souls, got: G.s.got, hops: G.hops,
      hero: {
        x: G.s.x, y: up(G.s.y), z: G.s.z, row: rowOf(G.s.z), board: G.s.board, tilt: deckTilt(), reap: G.s.reap, swing: G.s.swing, shade: fade(G.s.x, G.s.y, G.s.z),
        ring: hopRing(), glide: G.s.glide, look, body: look && bodyPose(look.pose, look.ph, G.s.vx, G.s.vy, heroOpts(dt)), shout: G.mode === 'count' && G.countNum === 1,
        towel: neck => { towel(neck, look.pose, dt); return G.scarf; },
      },
      ghost: gh && { x: gh.x, y: up(gh.y), z: gh.z, board: gh.up, tilt: 0, shade: fade(gh.x, gh.y, gh.z), look: gh, body: bodyPose(gh.pose, gh.ph, 10, 1, gh.opts) },
      loose: G.loose && { x: G.loose.x, y: up(G.loose.y), z: G.loose.z, a: G.loose.a, t: G.loose.t },
      reaper: { color: COL.tiers[G.tier], nose: trainPos(trainClock()), z: trainZ(), strike: strike(), frozen: isFrozen(), t: isFrozen() ? trainClock() : G.clock },
    };
  }
  // 3Dの主人公に重ねる2Dの印: 滑空の残量と、焦りの汗
  function heroMarks(h) {
    const at = S3.hero; if (!at || !h.look) return;
    const { pose } = h.look, flex = h.body.flexF;
    if (pose === 'glide' && G.s.glideT > 0) {
      g.globalAlpha = 0.9; g.strokeStyle = COL.soul; g.lineWidth = 3.5 * F; g.lineCap = 'round';
      g.beginPath(); g.arc(at.neck[0], at.neck[1] + 4 * F, 40 * F, Math.PI * 0.65, Math.PI * 0.65 + Math.PI * 0.7 * clamp(G.s.glideT / C.GLIDE_MAX, 0, 1)); g.stroke(); g.globalAlpha = 1;
    }
    if (h.shout || pose === 'glide' || (pose === 'win' && flex > 0.55)) sweat(at.head[0] - 20 * F, at.head[1] - 8 * F + (calm.matches ? 0 : Math.sin(G.clock * 16) * 2), 0.95 * F, true);
  }

  Object.assign(RUN, { scene3d, heroMarks });
})(window.RUN);
