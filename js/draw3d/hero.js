// 主人公・ゴースト・首のタオル
(function (S3) {
  'use strict';
  const T = window.THREE;
  const { cell } = SIM;
  const V = S3.V, {
    rigs, SOUL, BLOOD, LENS, put, C3, heroRim, ghostC, PAD, GOLD, M2, M3, col, at, pushed, disc, tint, pulse, flat, heroMat, broken,
    boardAt,
  } = S3;

  const HF = 1.3, HDEEP = 0.46, FACE = 0.42;   // 主人公の倍率（js/game/config.js の F）、奥行きのつぶし方、顔を見せるために頭を起こす角度

  // ---- 主人公とゴースト。体は px 単位の部品（build_stage.py）を、関節の角度どおりに組み立てる ----
  const pool = []; let used = 0;
  const fresh = () => pool[used++] || (pool[used - 1] = new T.Matrix4());   // 使い回しの行列。1コマごとに最初へ戻す
  const Tr = (x, y, z) => fresh().makeTranslation(x, y, z), Sc = (x, y, z) => fresh().makeScale(x, y, z);
  const Rx = a => fresh().makeRotationX(a), Ry = a => fresh().makeRotationY(a), Rz = a => fresh().makeRotationZ(a);
  const mul = (...m) => m.reduce((a, b) => a.multiply(b), fresh().identity());
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t, blend = (a, b, t) => Array.isArray(a) ? a.map((v, i) => blend(v, b[i], t)) : lerp(a, b, t);
  const YAW = { run: 0.42, air: 0.5, glide: 0.85, skate: 1.15, win: 1.42, idle: 0.95, set: 0.4, brake: 0.3, lose: 1.1, stun: 0.5, fall: 0.6 };   // こちらへ向く角度
  const PLANT = /idle|set|win|lose|skate|brake/;   // 両足を地面につけておく姿勢
  const poses = { Hero: { w: {} }, Ghost: { w: {} } };   // 前のコマの向きと、SPECIAL の混ざり具合

  // 横から見た角度だけでは作れない、3D専用の姿勢。手足は [上の前後, 下の前後, 上の開き, 下の開き]
  const SPECIAL = {
    // 力こぶ: こちらを向き、両ひじを肩の高さに上げて前腕を立てる
    win: (b, t) => {
      const f = b.flexF, r = Math.sin(t * 48) * 0.05 * f, arm = [0.12, 0.3 + f * 0.2, 1.5 + f * 0.16 + r, 3.0 + f * 0.5 + r], leg = [0.08 + f * 0.1, -0.1 - f * 0.12, 0.3, 0.16];
      return { arms: [arm, arm], legs: [leg, leg], lean: -0.1 - f * 0.12, head: 0.15 * Math.sin(t * 2.6) };
    },
    // 滑空: 腹ばいぎみに両腕を広げ、必死に羽ばたく
    glide: (b, t) => {
      const f = Math.sin(t * 24), arm = [0.25, 0.35, 1.5 + f * 0.5, 1.45 + f * 0.95], k = f * 0.35;
      return { arms: [arm, arm], legs: [[-0.75 + k, -1.25 + k, 0.16, 0.1], [-0.75 - k, -1.25 - k, 0.16, 0.1]], lean: 0.8, head: -0.1 };
    },
    // 骨ボード: 横向きに立ち、ひざで拍子をとる。顔は進む向き
    skate: (b, t) => {
      const c = Math.max(0, b.skateC), w = Math.sin(t * 4.75) * 0.2, leg = [0.25 + c * 0.75, -0.2 - c * 0.7, 0.5, 0.34];
      return { arms: [[0.2, 0.5, 1.35 + w, 1.75 + w * 1.5], [0.2, 0.5, 1.3 - w, 1.6 - w * 1.5]], legs: [leg, leg], lean: 0.12 + c * 0.3, head: 0.4 };
    },
  };

  function layBody(kind, o, b, t, dt) {
    const rig = poses[kind], body = rigs[kind], { pose, ph } = b.look, q = b.body, snap = !rig.on || dt <= 0 && !rig.on;
    const near = (v, to, rate) => snap || v === undefined ? to : lerp(v, to, 1 - Math.exp(-dt * rate));
    rig.on = true;
    rig.yaw = near(rig.yaw, YAW[pose] - q.tilt * 0.45, 14);
    rig.plant = near(rig.plant, PLANT.test(pose) ? 1 : 0, 24);
    const open = pose === 'run' ? 0.3 : 0.2;
    let now = { arms: q.arms.map(a => [a[0], a[1], open, open * 0.6]), legs: q.legs.map(a => [a[0], a[1], 0.05, 0.03]), lean: q.lean, head: pose === 'idle' ? Math.sin(t * 1.3) * 0.3 : -0.3 };
    for (const n in SPECIAL) {
      const w = rig.w[n] = near(rig.w[n], pose === n ? 1 : 0, 22);
      if (w < 0.004) continue;
      const s = SPECIAL[n](q, t);
      for (const k in now) now[k] = blend(now[k], s[k], w);
    }

    // 骨組み（腰が原点、px）。side: 1 = 見ている側
    const twist = pose === 'run' ? (now.arms[0][0] - now.arms[1][0]) * 0.13 : 0, spine = mul(Rz(-now.lean), Ry(twist));
    const neck = V3(0, 25, 0).applyMatrix4(spine);
    const limb = (from, [a1, a2, o1, o2], side, l1) => {
      const r1 = mul(Rx(-side * o1), Rz(a1)), r2 = mul(Rx(-side * o2), Rz(a2)), mid = V3(0, -l1, 0).applyMatrix4(r1).add(from);
      return { side, r1, r2, from, mid, end: r => V3(0, -r, 0).applyMatrix4(r2).add(mid) };
    };
    const arms = [1, -1].map((side, i) => limb(V3(0, 21.5, side * 9.6).applyMatrix4(spine), now.arms[i], side, 13));
    const legs = [1, -1].map((side, i) => limb(V3(0, -1, side * 4.6), now.legs[i], side, 16));
    let low = 99;
    for (const [i, l] of legs.entries()) {
      l.ankle = l.end(17);
      l.foot = mul(Ry(-l.side * now.legs[i][2] * 0.5), Rz(now.legs[i][1] * lerp(0.6, 0.12, rig.plant)));   // つま先は地面に合わせて寝かせる
      for (const x of [-5, 9.5]) low = Math.min(low, V3(x, -3.6, 0).applyMatrix4(l.foot).add(l.ankle).y);
    }

    // 足元の高さ: 立つ姿勢は必ず足を着け、走る・跳ぶ姿勢は床にめり込む分だけ持ち上げる
    const deck = b.board ? 0.3 : 0, pxUp = V.P.VY / HF, above = b.look.pose === 'fall' ? 1e9 : (b.y + deck) * pxUp;
    const hip = lerp(Math.max(q.hipY, -low - above), -low, rig.plant) + q.jumpOff;
    const spin = pose === 'stun' || pose === 'fall' ? mul(Tr(0, 28, 0), Rz(-ph), Ry(ph * 0.5), Tr(0, -28, 0)) : fresh().identity();
    const root = mul(Tr(b.x, b.y + deck, -b.z), Sc(HF / V.P.S, HF / V.P.VY, HDEEP * HF / V.P.D), Rz(-q.bank), Sc(q.scX, q.scY, q.scX), spin, Ry(-rig.yaw), Tr(0, hip, 0));
    body.begin();
    const add = (part, ...m) => body.put(part, mul(root, ...m)), on = (v, ...m) => [Tr(v.x, v.y, v.z), ...m];
    const head = on(neck, Ry(rig.yaw), Rx(-FACE), Ry(-rig.yaw), Rz(-now.lean * 0.45), Ry(now.head));
    add('Torso', spine); add('Head', ...head);
    for (const a of arms) {
      add('ArmU', ...on(a.from, a.r1)); add('ArmL', ...on(a.mid, a.r2));
      const w = rig.w.win * (2.2 + q.flexF * 2.6);   // 力こぶ
      if (w > 0.4) add('Bicep', ...on(a.from, a.r1, Tr(0.6, -7.4, -a.side * (1.2 + q.flexF * 1.9)), Sc(w * 0.95, w * 1.15, w)));
    }
    for (const l of legs) { add('LegU', ...on(l.from, l.r1)); add('LegL', ...on(l.mid, l.r2)); add('Foot', ...on(l.ankle, l.foot)); }
    if (kind === 'Ghost') { add('Lens', ...head); return null; }

    put('HeroLens', mul(root, ...head), b.swing > 0 ? BLOOD : b.reap > 0 ? SOUL : LENS);
    add(pose === 'win' || pose === 'skate' ? 'MouthC' : /glide|air|stun|fall/.test(pose) || b.shout ? 'MouthB' : 'MouthA', ...head);
    // 画面上の位置 (px)
    const screen = v => { v.applyMatrix4(root); return [(v.x - o.cam) * V.P.S - v.z * V.P.SH, V.fy + o.oy + v.z * V.P.D - v.y * V.P.VY, v.z]; };
    return { neck: screen(neck.clone().add(V3(-4, -1, 0))), head: screen(V3(2, 14, 0).applyMatrix4(mul(...head))) };
  }

  // 首のタオル。js/draw2d/hero.js の towel() が決めた画面上の折れ線を、ねじれた布の帯にする（黒いふちつき）
  const TOWEL = [[-1.4, 0], [1.4, 0], [-1, 1], [-0.28, 1], [-0.28, 2], [0.28, 2], [0.28, 1], [1, 1]], TN = 9;   // [幅の位置, 色]
  let towelMesh = null;
  function makeTowel() {
    const m = TOWEL.length, geo = new T.BufferGeometry(), c = new Float32Array(TN * m * 3), idx = [];
    const cols = [C3('#090710'), C3('#F4EDE1'), C3('#4A90D9')];
    for (let i = 0; i < TN; i++) TOWEL.forEach(([, k], j) => cols[k].toArray(c, (i * m + j) * 3));
    for (let i = 0; i < TN - 1; i++) for (let j = 0; j < m; j += 2) { const a = i * m + j; idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(TN * m * 3), 3).setUsage(T.DynamicDrawUsage));
    geo.setAttribute('color', new T.BufferAttribute(c, 3)); geo.setIndex(idx);
    const mat = heroMat(); mat.side = T.DoubleSide;
    towelMesh = new T.Mesh(geo, mat); towelMesh.matrixAutoUpdate = false; towelMesh.frustumCulled = false; towelMesh.castShadow = true; V.scene.add(towelMesh);
  }
  function layTowel(o, pts, z, t) {
    const p = towelMesh.geometry.attributes.position, m = TOWEL.length;
    for (let i = 0; i < TN; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(TN - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, tw = 0.75 * Math.sin(t * 7 - i * 0.8), end = i === TN - 1 ? 2 : i ? 0 : -2;
      TOWEL.forEach(([w, k], j) => {
        const h = w * 5.2 * Math.cos(tw), ex = k ? 0 : end * (b[0] - a[0]) / l, ey = k ? 0 : end * (b[1] - a[1]) / l;
        const px = pts[i][0] + nx * h + ex, py = pts[i][1] + ny * h + ey, d = (k ? 0 : 0.05) - w * Math.sin(tw) * 0.05;   // 奥へずらす量
        const wz = z - d, x = (px + wz * V.P.SH) / V.P.S + o.cam, y = (V.fy + o.oy + wz * V.P.D - py) / V.P.VY;
        p.setXYZ(i * m + j, x, y, wz);
      });
    }
    p.needsUpdate = true;
  }
  function layHeroes(o, t) {
    used = 0;
    const h = o.hero, power = h.swing > 0 ? BLOOD : SOUL;
    for (const e of o.hops) {   // 踏み切りの波紋
      const q = e.t / 0.35; if (q >= 1) continue;
      pulse(e.x, e.z, 0.04, 0.8 + (1.5 + 0.3 * Math.min(e.n, 8)) * q, SOUL, (1 - q) * 0.6);
    }
    if (h.reap > 0) for (let c = Math.max(V.winA, Math.floor(h.x - 10)); c < h.x + 10; c++)   // 斬れる障害物の印
      if (cell(c, h.row) === 'H' && !broken.has(c * 4 + h.row)) put('Beam', at(c + 0.5, h.row + 0.5, 0.93, 1), SOUL);
    const lit = h.reap > 0 || h.swing > 0;
    heroRim.value.copy(lit ? power : PAD).multiplyScalar(lit ? 0.75 + 0.25 * Math.sin(t * 22) : 0.12);
    S3.hero = null; towelMesh.visible = false;
    if (h.board) put('Board', boardAt(h.x, h.y, h.z, h.tilt));
    if (h.look) {
      if (h.shade) flat('Shade', h.x, h.z, 0.035, (h.board ? 1.25 : 0.86) * h.shade, (h.board ? 0.5 : 0.42) * h.shade, col.setRGB(0.85, 0, 0));
      if (h.ring) pulse(h.x, h.z, 0.045, h.ring * 0.96, h.glide ? SOUL : GOLD, 1);
      S3.hero = layBody('Hero', o, h, t, o.dt);
      const n = S3.hero.neck; towelMesh.visible = true;
      layTowel(o, h.towel(n), n[2] - 0.02, t);
      if (lit) disc('Halo', h.x, h.y + 0.95, h.z, 74, 84, tint(power, 0.5), 0.6);
      if (h.look.pose === 'win') {
        const f = h.body.flexF, r = 1.18 + f * 0.2;
        disc('Halo', h.x, 1.05, h.z, 120, 120, tint(GOLD, 0.45 + f * 0.25), 0.8);
        put('Rays', pushed(h.x, 1.05, h.z, 0.8).multiply(M2.makeScale(r * HF / V.P.S, r * HF / V.P.VY, 1)).multiply(M3.makeRotationZ(o.calm ? 0 : -o.clock * 1.4)));
      }
    } else { poses.Hero.on = false; rigs.Hero.show(false); }
    const g = o.ghost;
    if (g) {
      ghostC.value.lerpColors(GHOST_A, GHOST_B, o.vivid);
      if (g.shade) flat('Shade', g.x, g.z, 0.033, 0.8 * g.shade, 0.4 * g.shade, col.setRGB(0.4, 0, 0));
      if (g.board) put('GhostBoard', boardAt(g.x, g.y, g.z, 0));
      layBody('Ghost', o, g, t, o.dt);
    } else { poses.Ghost.on = false; rigs.Ghost.show(false); }
  }
  const GHOST_A = C3('#66D6DE'), GHOST_B = C3('#B0F7FF');

  Object.assign(S3, { makeTowel, layHeroes });
})(window.STAGE3D);
