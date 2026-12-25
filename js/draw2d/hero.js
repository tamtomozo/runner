// 主人公・ゴースト・抜けた魂の姿勢選びと、首のタオルの動き。描くのは js/draw3d/hero.js
(function (RUN) {
  'use strict';
  const { C, isPit } = SIM;
  const G = RUN.G, V = RUN.V, { F, calm, clamp, X, ghostAt } = RUN;

  // 時間切れで体から抜けた魂。揺れながら昇り、最後は小さくなって消える
  const RISE_T = 3.6;
  function soulLook() {
    const o = G.out; if (!o || o.t >= RISE_T) return null;
    const t = o.t, y = 0.25 + 0.75 * t + 0.32 * t * t, size = clamp(t / 0.35, 0.3, 1) * clamp((RISE_T - t) / 0.9, 0, 1);
    return { x: o.x + (calm.matches ? 0 : Math.sin(t * 2.4) * 0.28 * Math.min(1, t)), y, z: o.z, up: false, pose: 'lose', ph: 0, size, opts: { ghost: true } };
  }
  function ghostLook() {
    if (G.mode === 'fail') return soulLook();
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

  Object.assign(RUN, { ghostLook, deckTilt, heroLook, heroOpts, hopRing, towel });
})(window.RUN);
