// 主人公・ゴースト・ネクタイと社員証・抜けた魂と体をつなぐ尾
(function (S3) {
  'use strict';
  const T = window.THREE;
  const { cell } = SIM;
  const V = S3.V, {
    rigs, SOUL, BLOOD, heroLens, heroScale, put, C3, heroRim, ghostC, PAD, GOLD, col, at, disc, tint, pulse, flat, tieMat, soulMat, soulOn, broken,
    boardAt,
  } = S3;

  const HF = 1.3, HDEEP = 0.46, FACE = 0.42;   // 主人公の倍率（js/game/config.js の F）、奥行きのつぶし方、顔を見せるために頭を起こす角度

  // ---- 主人公とゴースト。体は px 単位の部品（build_stage.py）を、関節の角度どおりに組み立てる ----
  const pool = []; let used = 0;
  const fresh = () => pool[used++] || (pool[used - 1] = new T.Matrix4());   // 使い回しの行列。1コマごとに最初へ戻す
  const Tr = (x, y, z) => fresh().makeTranslation(x, y, z), Sc = (x, y, z) => fresh().makeScale(x, y, z);
  const Rx = a => fresh().makeRotationX(a), Ry = a => fresh().makeRotationY(a), Rz = a => fresh().makeRotationZ(a);
  const mul = (...m) => m.reduce((a, b) => a.multiply(b), fresh().identity());
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t, blend = (a, b, t) => Array.isArray(a) ? a.map((v, i) => blend(v, b[i], t)) : lerp(a, b, t);
  const YAW = { run: 0.42, air: 0.5, glide: 0.85, skate: 1.15, win: 0.9, idle: 0.95, set: 0.4, brake: 0.3, lose: 1.1, stun: 0.45, fall: 0.6 };   // こちらへ向く角度
  const PLANT = /idle|set|win|lose|skate|brake/;   // 両足を地面につけておく姿勢
  const poses = { Hero0: { w: {} }, Hero1: { w: {} }, Ghost0: { w: {} }, Ghost1: { w: {} } };   // 前のコマの向きと、SPECIAL の混ざり具合

  // 横から見た角度だけでは作れない、3D専用の姿勢。手足は [上の前後, 下の前後, 上の開き, 下の開き]
  const SPECIAL = {
    // ゴール後: ひざに手をついて息切れ ⇔ 力なく片手を突き上げる
    win: b => {
      const k = b.cheer, mixed = (p, c) => p.map((v, i) => lerp(v, c[i], k));
      return {
        arms: [mixed([0.35, 0.05, 0.3, 0.05], [b.arms[0][0], b.arms[0][1], -0.45, -0.3]), mixed([0.35, 0.05, 0.3, 0.05], [0.15, 0.25, 0.2, 0.1])],
        legs: [mixed([0.5, -0.4, 0.3, 0.2], [0.12, -0.1, 0.18, 0.1]), mixed([0.4, -0.5, 0.3, 0.2], [0.02, -0.16, 0.18, 0.1])], lean: b.lean, nod: b.nod, head: 0.1,
      };
    },
    // 滑空: 腹ばいぎみに両腕を広げ、必死に羽ばたく
    glide: (b, t) => {
      const f = Math.sin(t * 24), arm = [0.25, 0.35, 1.5 + f * 0.5, 1.45 + f * 0.95], k = f * 0.35;
      return { arms: [arm, arm], legs: [[-0.75 + k, -1.25 + k, 0.16, 0.1], [-0.75 - k, -1.25 - k, 0.16, 0.1]], lean: 0.8, nod: b.nod, head: -0.1 };
    },
    // 骨ボード: 横向きに立ち、ひざで拍子をとる。顔は進む向き
    skate: (b, t) => {
      const c = Math.max(0, b.skateC), w = Math.sin(t * 4.75) * 0.2, leg = [0.25 + c * 0.75, -0.2 - c * 0.7, 0.5, 0.34];
      return { arms: [[0.2, 0.5, 1.35 + w, 1.75 + w * 1.5], [0.2, 0.5, 1.3 - w, 1.6 - w * 1.5]], legs: [leg, leg], lean: 0.12 + c * 0.3, nod: b.nod, head: 0.4 };
    },
    // 転倒: 角度は js/game/pose.js のままで、仰向けの間だけ大の字に開く
    stun: b => {
      const s = b.splay, o = [1.75, 1.35];
      return {
        arms: b.arms.map((a, i) => [lerp(a[0], 0.12, s), lerp(a[1], 0.18, s), lerp(0.35, o[i], s), lerp(0.25, o[i] + 0.2, s)]),
        legs: b.legs.map(a => [a[0], a[1], lerp(0.12, 0.5, s), lerp(0.06, 0.35, s)]), lean: b.lean, head: -0.3 * (1 - s),
      };
    },
  };

  function layBody(kind, o, b, t, dt) {
    const size = b.size || 1, rig = b.rig || poses[kind], body = rigs[kind], { pose, ph } = b.look, q = b.body, snap = !rig.on || dt <= 0 && !rig.on;
    const near = (v, to, rate) => snap || v === undefined ? to : lerp(v, to, 1 - Math.exp(-dt * rate));
    rig.on = true;
    rig.yaw = near(rig.yaw, YAW[pose] - q.tilt * 0.45, 14);
    rig.plant = near(rig.plant, PLANT.test(pose) ? 1 : 0, 24);
    const open = pose === 'run' ? 0.3 : 0.2;
    const wide = q.open || [[open, open * 0.6], [open, open * 0.6], [0.05, 0.03], [0.05, 0.03]];
    let now = { arms: q.arms.map((a, i) => [...a, ...wide[i]]), legs: q.legs.map((a, i) => [...a, ...wide[i + 2]]), lean: q.lean, nod: q.nod, head: pose === 'idle' ? Math.sin(t * 0.9) * 0.15 : -0.3 };
    for (const n in SPECIAL) {
      const w = rig.w[n] = near(rig.w[n], pose === n && !(b.who && n === 'win') ? 1 : 0, 22);   // OLのゴール後は、姿勢の計算のまま
      if (w < 0.004) continue;
      const s = SPECIAL[n](q, t);
      for (const k in now) now[k] = blend(now[k], s[k] || 0, w);
    }

    // 骨組み（腰が原点、px）。side: 1 = 見ている側
    const twist = pose === 'run' ? (now.arms[0][0] - now.arms[1][0]) * 0.13 : 0, spine = mul(Rz(-now.lean), Ry(twist));
    const neck = V3(0, 25, 0).applyMatrix4(spine);
    const limb = (from, [a1, a2, o1, o2], side, l1) => {
      const r1 = mul(Rx(-side * o1), Rz(a1)), r2 = mul(Rx(-side * o2), Rz(a2)), mid = V3(0, -l1, 0).applyMatrix4(r1).add(from);
      return { side, r1, r2, from, mid, end: r => V3(0, -r, 0).applyMatrix4(r2).add(mid) };
    };
    const arms = [1, -1].map((side, i) => limb(V3(0, 21.5, side * 7.4).applyMatrix4(spine), now.arms[i], side, 13));
    const legs = [1, -1].map((side, i) => limb(V3(0, -1, side * 3.6), now.legs[i], side, 16));
    let low = 99;
    for (const [i, l] of legs.entries()) {
      l.ankle = l.end(17);
      l.foot = mul(Ry(-l.side * now.legs[i][2] * 0.5), Rz(now.legs[i][1] * lerp(0.6, 0.12, rig.plant)));   // つま先は地面に合わせて寝かせる
      for (const x of [-5, 9.5]) low = Math.min(low, V3(x, -3.6, 0).applyMatrix4(l.foot).add(l.ankle).y);
    }

    // 足元の高さ: 立つ姿勢は必ず足を着け、走る・跳ぶ姿勢は床にめり込む分だけ持ち上げる
    const deck = b.board ? 0.3 : 0, pxUp = V.P.VY / HF, above = b.look.pose === 'fall' ? 1e9 : (b.y + deck) * pxUp;
    let hip = lerp(Math.max(q.hipY, -low - above), -low, rig.plant) + q.jumpOff;
    let spin = fresh().identity();
    if (pose === 'fall') spin = mul(Tr(0, 28, 0), Rz(-ph), Ry(ph * 0.5), Tr(0, -28, 0));
    if (pose === 'stun') {   // 腰を軸に回り、体のいちばん低いところを地面に着ける
      const turn = mul(Rz(-q.spin), Ry(-rig.yaw)); hip = 6.5;
      const touch = (v, r) => { hip = Math.max(hip, r - v.clone().applyMatrix4(turn).y); };
      touch(neck, 7); touch(V3(2, 13, 0).applyMatrix4(spine).add(neck), 12);
      for (const a of arms) { touch(a.mid, 4); touch(a.end(12), 3.5); }
      for (const l of legs) { touch(l.mid, 5); for (const x of [-5, 9.5]) touch(V3(x, -3.6, 0).applyMatrix4(l.foot).add(l.ankle), 0); }
      hip += q.hop; spin = mul(Tr(0, hip, 0), Rz(-q.spin), Tr(0, -hip, 0));
    }
    const root = mul(Tr(b.x, b.y + deck, -b.z), Sc(HF * size / V.P.S, HF * size / V.P.VY, HDEEP * HF * size / V.P.D), Rz(-q.bank), Sc(q.scX, q.scY, q.scX), spin, Ry(-rig.yaw), Tr(0, hip, 0));
    body.begin();
    const add = (part, ...m) => body.put(part, mul(root, ...m)), on = (v, ...m) => [Tr(v.x, v.y, v.z), ...m];
    const pitch = -now.lean * 0.45 - now.nod, roll = rig.roll = near(rig.roll, q.roll, 14);
    const head = on(neck, Ry(rig.yaw), Rx(-FACE), Ry(-rig.yaw), Rx(roll), Rz(pitch), Ry(now.head));
    add('Torso', spine); add('Head', ...head);
    if (body.has('Tail')) {   // 結んだ髪。頭の向きによらず下へ垂れ、走ると後ろへなびく
      const blow = near(rig.blow, pose === 'run' ? 0.75 + 0.35 * Math.sin(ph * 2 - 1.5) : /air|glide|skate/.test(pose) ? 0.9 + 0.3 * Math.sin(t * 12) : 0.1 + 0.08 * Math.sin(t * 2), 16); rig.blow = blow;
      add('Tail', ...head, Tr(-10, 9.6, 0), Rz(-pitch - blow), Rx(-roll));
    }
    for (const a of arms) {
      add('ArmU', ...on(a.from, a.r1)); add('ArmL', ...on(a.mid, a.r2));
    }
    if (!b.seated) {   // 奥の手に提げたカバン。導入で机に向かう間は持たない。重みで下を向き、腕の振りに少し遅れて揺れる。転ぶ・落ちる間は手と一緒に回る
      const a = arms[1], f = now.arms[1][1], loose = /stun|fall/.test(pose);
      add('Bag', ...on(a.end(13), loose ? a.r2 : Rz(clamp(f * 0.3, -0.5, 0.7))));
    }
    for (const l of legs) { add('LegU', ...on(l.from, l.r1)); add('LegL', ...on(l.mid, l.r2)); add('Foot', ...on(l.ankle, l.foot)); }
    if (kind.startsWith('Ghost')) return null;

    // メガネ: ふだんは鼻までずり落ち、傾いている。力が出ている間だけ上がって光り、疲れた目を隠す
    const lit = b.power || b.swing > 0 || b.reap > 0, slip = rig.slip = near(rig.slip, lit ? 0 : 1, 18), specs = [...head, Tr(0.5 * slip, -3 * slip, 0), Rx(0.13 * slip)];
    if (body.has('Glasses')) add('Glasses', ...specs);   // OLはメガネの代わりに、目が光る
    if (lit) { heroLens.value.copy(b.power ? GOLD : b.swing > 0 ? BLOOD : SOUL); add('Lens', ...(body.has('Glasses') ? specs : head)); }
    add(pose === 'win' && q.cheer > 0.5 || pose === 'skate' ? 'MouthC' : /glide|air|stun|fall|win/.test(pose) || b.shout || b.power ? 'MouthB' : 'MouthA', ...head);
    // 画面上の位置 (px)
    const screen = v => { v.applyMatrix4(root); return [(v.x - o.cam) * V.P.S - v.z * V.P.SH, V.fy + o.oy + v.z * V.P.D - v.y * V.P.VY, v.z]; };
    return { tie: screen(V3(7.5, 19.5, 2.5).applyMatrix4(spine)) };
  }

  // ネクタイ（OLは、ひもの先に社員証）。js/draw2d/hero.js の tie() が決めた画面上の折れ線を、ねじれた布の帯にする
  // w: 結び目から先までの、幅の半分 (px)。c: 左右の色。tip: 先のほうの点の数と、その色
  const TIES = [{ w: [1.5, 1.6, 1.9, 2.2, 2.6, 3.0, 3.4, 3.7, 0.2], c: ['#D8334A', '#A81F3A'] }, { w: [0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 3.3, 3.3, 3.3], c: ['#35B4E6', '#2492C2'], tip: [3, '#F7F9FF'] }], TN = 9;
  const tieMeshes = [];
  const makeTie = () => TIES.forEach(({ w, c: [a, b], tip }) => {
    const geo = new T.BufferGeometry(), c = new Float32Array(TN * 8).fill(0.25), idx = [], tone = i => C3(tip && i >> 1 >= TN - tip[0] ? tip[1] : i % 2 ? b : a);
    for (let i = 0; i < TN * 2; i++) tone(i).toArray(c, i * 4);
    for (let a = 0; a < TN * 2 - 2; a += 2) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    for (const n of ['position', 'normal']) geo.setAttribute(n, new T.BufferAttribute(new Float32Array(TN * 6), 3).setUsage(T.DynamicDrawUsage));
    geo.setAttribute('color', new T.BufferAttribute(c, 4)); geo.setIndex(idx);
    heroScale.value.set(1 / V.P.S, 1 / V.P.VY, HDEEP / V.P.D);   // 体をつぶす比率。陰影はつぶす前の形で計算する
    const mesh = new T.Mesh(geo, tieMat()); mesh.layers.enable(1); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.castShadow = true; V.scene.add(mesh);
    tieMeshes.push({ mesh, w });
  });
  function layTie(who, o, pts, z, t) {
    const { mesh, w: half } = tieMeshes[who], { position: p, normal: nor } = mesh.geometry.attributes; mesh.visible = true;
    for (let i = 0; i < TN; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(TN - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, tw = 0.6 * Math.sin(t * 7 - i * 0.8), c = Math.cos(tw), s = Math.sin(tw);
      for (const w of [-1, 1]) {
        const h = w * half[i] * HF * c, px = pts[i][0] + nx * h, py = pts[i][1] + ny * h, d = -w * s * 0.05, j = i * 2 + (w > 0 ? 1 : 0);   // d: 奥へずらす量
        const wz = z - d, x = (px + wz * V.P.SH) / V.P.S + o.cam, y = (V.fy + o.oy + wz * V.P.D - py) / V.P.VY;
        p.setXYZ(j, x, y, wz); nor.setXYZ(j, -nx * s, ny * s, c);
      }
    }
    p.needsUpdate = nor.needsUpdate = true;
  }

  // 倒れた体と、抜けた魂をつなぐ尾。両端が太く、途中が細い管
  const CN = 18, CM = 10;   // 長さ方向の輪の数と、輪の角の数
  let cordMesh = null;
  function makeCord() {
    const geo = new T.BufferGeometry(), c = new Float32Array(CN * CM * 4), idx = [], tone = C3('#9BFFF6');
    for (let i = 0; i < CN * CM; i++) { tone.toArray(c, i * 4); c[i * 4 + 3] = 0.8; }
    for (let i = 0; i < CN - 1; i++) for (let j = 0; j < CM; j++) { const a = i * CM + j, b = i * CM + (j + 1) % CM; idx.push(a, b, a + CM, b, b + CM, a + CM); }
    for (const n of ['position', 'normal']) geo.setAttribute(n, new T.BufferAttribute(new Float32Array(CN * CM * 3), 3).setUsage(T.DynamicDrawUsage));
    geo.setAttribute('color', new T.BufferAttribute(c, 4)); geo.setIndex(idx);
    cordMesh = new T.Mesh(geo, soulMat('vN = normal; vec4 p = vec4(position, 1.0);')); cordMesh.matrixAutoUpdate = false; cordMesh.frustumCulled = false; V.scene.add(cordMesh);
  }
  function layCord(k, t) {
    cordMesh.visible = !!k && k.f > 0.02; if (!cordMesh.visible) return;
    const { position: p, normal: n } = cordMesh.geometry.attributes, H = V.P.VY / V.P.S;   // 縦の1マスは横の H 倍に見える
    const at = q => [lerp(k.x0, k.x1, q) + Math.sin(q * 7 - t * 6) * 0.1 * Math.sin(q * Math.PI), lerp(k.y0, k.y1, q)];
    for (let i = 0; i < CN; i++) {
      const q = i / (CN - 1), [x, y] = at(q), a = at(q - 0.02), b = at(q + 0.02), dx = b[0] - a[0], dy = (b[1] - a[1]) * H, l = Math.hypot(dx, dy) || 1;
      const r = k.f * (0.035 + 0.075 * Math.pow(Math.abs(q * 2 - 1), 2) + 0.012 * Math.sin(q * 16 - t * 9));
      for (let j = 0; j < CM; j++) {
        const w = j * 2 * Math.PI / CM, u = Math.cos(w), v = Math.sin(w), nx = dy / l * u, ny = -dx / l * u;
        p.setXYZ(i * CM + j, x + nx * r, y + ny * r / H, -k.z + v * r); n.setXYZ(i * CM + j, nx, ny, v);
      }
    }
    p.needsUpdate = n.needsUpdate = true;
  }
  function layHeroes(o, t) {
    used = 0;
    const h = o.hero, power = h.power ? GOLD : h.swing > 0 ? BLOOD : SOUL;
    for (const e of o.hops) {   // 踏み切りの波紋
      const q = e.t / 0.35; if (q >= 1) continue;
      pulse(e.x, e.z, 0.04, 0.8 + (1.5 + 0.3 * Math.min(e.n, 8)) * q, SOUL, (1 - q) * 0.6);
    }
    if (h.reap > 0 || h.power) for (let c = Math.max(V.winA, Math.floor(h.x - 10)); c < h.x + 10; c++)   // 斬れる・なぎ倒せる障害物の印
      if (cell(c, h.row) === 'H' && !broken.has(c * 4 + h.row)) put('Beam', at(c + 0.5, h.row + 0.5, 0.93, 1), h.power ? GOLD : SOUL);
    const lit = h.power || h.reap > 0 || h.swing > 0;
    heroRim.value.copy(lit ? power : PAD).multiplyScalar(lit ? 0.75 + 0.25 * Math.sin(t * 22) : 0.12);
    S3.hero = null; for (const q of tieMeshes) q.mesh.visible = false;
    const mine = 'Hero' + h.who, its = o.ghost && 'Ghost' + o.ghost.who;
    for (const k in poses) if (k !== its && !(k === mine && h.look)) { poses[k].on = false; rigs[k].show(false); }   // 出ていない体を隠す
    if (h.board) put('Board', boardAt(h.x, h.y, h.z, h.tilt));
    if (h.look) {
      if (h.shade) flat('Shade', h.x, h.z, 0.035, (h.board ? 1.25 : 0.86) * h.shade, (h.board ? 0.5 : 0.42) * h.shade, col.setRGB(0.85, 0, 0));
      if (h.ring) pulse(h.x, h.z, 0.045, h.ring * 0.96, h.glide ? SOUL : GOLD, 1);
      S3.hero = layBody(mine, o, h, t, o.dt);
      const n = S3.hero.tie;
      layTie(h.who, o, h.tie(n), n[2] + 0.1, t);
      if (lit) disc('Halo', h.x, h.y + 0.95, h.z, 74, 84, tint(power, 0.5), 0.6);
    }
    const g = o.ghost; soulOn.value = o.cord ? 1 : 0; layCord(o.cord, t);
    if (g) {
      ghostC.value.lerpColors(GHOST_A, GHOST_B, o.vivid);
      if (g.shade) flat('Shade', g.x, g.z, 0.033, 0.8 * g.shade, 0.4 * g.shade, col.setRGB(0.4, 0, 0));
      if (g.board) put('GhostBoard', boardAt(g.x, g.y, g.z, 0));
      layBody(its, o, g, t, o.dt);
    }
  }
  // マップの主人公1人だけを、原点（奥行きは真ん中）に立たせる。p: { who, look, body, tie, rig: 前のコマの向きなど }
  function layPortrait(p, t, dt) {
    used = 0;
    heroRim.value.copy(PAD).multiplyScalar(0.12);
    for (const q of tieMeshes) q.mesh.visible = false;
    for (const k in poses) { poses[k].on = false; rigs[k].show(false); }
    const o = { cam: 0, oy: 0 }, n = layBody('Hero' + p.who, o, { ...p, x: 0, y: 0, z: 2 }, t, dt).tie;
    layTie(p.who, o, p.tie(n), n[2] + 0.1, t);
  }
  const GHOST_A = C3('#66D6DE'), GHOST_B = C3('#B0F7FF');

  Object.assign(S3, { makeTie, makeCord, layHeroes, layPortrait });
})(window.STAGE3D);
