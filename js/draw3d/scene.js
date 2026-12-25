// ゲームの状態から、3D描画に渡す「このコマの様子」を作る
(function (RUN) {
  'use strict';
  const { C, rowOf, isPit } = SIM;
  const G = RUN.G, V = RUN.V, {
    calm, COL, F, clamp, rise, S3, g, bodyPose, ghostLook, deckTilt, heroLook, heroOpts, isPowered,
    hopRing, tie,
  } = RUN;

  // 3D描画（STAGE3D.draw）に渡す、このコマの様子
  function scene3d(sx, sy, dt) {
    const up = y => rise(y) * 0.72 / rise(0.72);   // 上に重ねる2Dの絵の、高さの縮め方（rise）に合わせる
    const look = heroLook(), gh = ghostLook(), fade = (x, y, z) => isPit(x, z) ? 0 : 1 / (1 + Math.max(0, y) * 0.35);
    return {
      stage: G.stage, cam: G.cam, oy: V.oy, sx, sy, clock: G.clock, dt, calm: calm.matches, vivid: G.vivid, hit: G.s.hit, sliced: G.s.sliced, smashed: G.s.smashed, drinks: G.s.drinks, got: G.s.got, hops: G.hops,
      hero: {
        who: G.who, x: G.s.x, y: up(G.s.y), z: G.s.z, row: rowOf(G.s.z), board: G.s.board, tilt: deckTilt(), reap: G.s.reap, swing: G.s.swing, power: isPowered(), shade: fade(G.s.x, G.s.y, G.s.z),
        ring: hopRing(), glide: G.s.glide, look, body: look && bodyPose(look.pose, look.ph, G.s.vx, G.s.vy, heroOpts(dt)), shout: G.mode === 'count' && G.countNum === 1,
        tie: knot => { tie(knot, look.pose, dt); return G.tie; },
      },
      ghost: gh && { who: gh.opts.who, size: gh.size, x: gh.x, y: up(gh.y), z: gh.z, board: gh.up, tilt: 0, shade: fade(gh.x, gh.y, gh.z), look: gh, body: bodyPose(gh.pose, gh.ph, 10, 1, gh.opts) },
      // 時間切れ: 倒れた体と、抜けた魂をつなぐ尾。f = 太さ
      cord: G.mode === 'fail' && gh && { x0: G.out.x - 0.1, y0: 0.16, x1: gh.x, y1: up(gh.y) + 0.12, z: gh.z, f: Math.min(1, gh.size) * clamp(1.6 - G.out.t / 1.7, 0, 1) },
      loose: G.loose && { x: G.loose.x, y: up(G.loose.y), z: G.loose.z, a: G.loose.a, t: G.loose.t },
    };
  }
  // 3Dの主人公に重ねる2Dの印: 滑空の残量
  function heroMarks(h) {
    const at = S3.hero; if (!at || !h.look) return;
    const { pose } = h.look;
    if (pose === 'glide' && G.s.glideT > 0) {
      g.globalAlpha = 0.9; g.strokeStyle = COL.soul; g.lineWidth = 3.5 * F; g.lineCap = 'round';
      g.beginPath(); g.arc(at.tie[0], at.tie[1] + 2 * F, 40 * F, Math.PI * 0.65, Math.PI * 0.65 + Math.PI * 0.7 * clamp(G.s.glideT / C.GLIDE_MAX, 0, 1)); g.stroke(); g.globalAlpha = 1;
    }
  }

  Object.assign(RUN, { scene3d, heroMarks });
})(window.RUN);
