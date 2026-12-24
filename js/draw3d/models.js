// models/stage.js の部品を読み込んで kits に入れる
(function (S3) {
  'use strict';
  const T = window.THREE;
  const V = S3.V, { layerOf, kits, rigs, C3, BONES, heroMat, heroShadowMat, inkMat, ghostMat, matFor } = S3;

  // 同じ場所にある点の法線を平均して、ふちが割れないようにふくらむ向きを作る
  function addPuff(geo) {
    const p = geo.attributes.position, n = geo.attributes.normal, sum = new Map(), out = new Float32Array(p.count * 3);
    const key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 50)).join();
    for (let i = 0; i < p.count; i++) { const k = key(i), v = sum.get(k) || sum.set(k, new T.Vector3()).get(k); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); }
    sum.forEach(v => v.normalize());
    for (let i = 0; i < p.count; i++) sum.get(key(i)).toArray(out, i * 3);
    geo.setAttribute('puff', new T.BufferAttribute(out, 3));
  }

  // ---- 同じ部品をまとめて描く入れ物 ----
  const TINTED = /^(Floor|Ring|Spark|LanternFire|Reaper|Halo|Shade|Beam|HeroLens)/, CAST = /^(Hurdle|Board)/, NOSHADE = /^(Pit|Reaper|Gate|Lantern|Verge|Fence)/;
  const capOf = n => /^(Reaper|Gate|Board|Hero|Ghost|Rays)/.test(n) ? 4 : layerOf[n] ? 24 : 256;
  // 自動の行列計算と画面外の判定は止める（置き場所は instanceMatrix が持つ）
  function join(m, order) {
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order || 0;
    V.scene.add(m);
    return m;
  }
  function addMesh(name, geo, mat, order) {
    const q = kits[name] || (kits[name] = { list: [], n: 0, cap: capOf(name) });
    const m = join(new T.InstancedMesh(geo, mat, q.cap), order);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if (TINTED.test(name) && !(name.startsWith('Reaper') && mat.isMeshLambertMaterial)) m.setColorAt(0, C3('#FFFFFF'));   // 色の入れ物を最初に作っておく
    m.count = 0; q.list.push(m);
    return m;
  }

  // ---- 主人公とゴーストの体。部品を1つのメッシュにまとめ、1回で描く ----
  const PAIRS = ['ArmU', 'Bicep', 'ArmL', 'LegU', 'LegL', 'Foot'], bodyGeo = {};   // 左右で2つずつ使う部品
  const HERO = ['Torso', 'Head', ...PAIRS, ...PAIRS, 'MouthA', 'MouthB', 'MouthC'], GHOST = ['Torso', 'Head', ...PAIRS, ...PAIRS, 'Lens'];
  function mergeBody(parts) {
    const geo = new T.BufferGeometry(), src = parts.map(p => bodyGeo[p]), total = src.reduce((n, g) => n + g.attributes.position.count, 0), index = [];
    const out = { position: new Float32Array(total * 3), puff: new Float32Array(total * 3), color: new Float32Array(total * 3), bone: new Float32Array(total) };
    let at = 0;
    src.forEach((g, bone) => {
      const { position: p, color: c, puff: f } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        const n = (at + i) * 3;
        out.position.set([p.getX(i), p.getY(i), p.getZ(i)], n); out.color.set([c.getX(i), c.getY(i), c.getZ(i)], n); out.puff.set([f.getX(i), f.getY(i), f.getZ(i)], n);
        out.bone[at + i] = bone;
      }
      for (let i = 0; i < g.index.count; i++) index.push(at + g.index.getX(i));
      at += p.count;
    });
    for (const n in out) geo.setAttribute(n, new T.BufferAttribute(out[n], out[n].length / total));
    geo.setIndex(index);
    return geo;
  }
  function addRig(name, parts, mats) {
    const geo = mergeBody(parts), bones = { value: new Float32Array(BONES * 16) }, slots = {}, used = {};
    parts.forEach((p, i) => (slots[p] = slots[p] || []).push(i));
    const list = mats(bones).map(([mat, order]) => join(new T.Mesh(geo, mat), order));
    rigs[name] = {
      list,
      // begin → put(部品, 行列) → 置かなかった部品は大きさ0で消える。show(false) で全体を隠す
      begin() { bones.value.fill(0); for (const p in slots) used[p] = 0; this.show(true); },
      put(part, m) { m.toArray(bones.value, slots[part][used[part]++] * 16); },
      show(on) { for (const m of list) m.visible = on; },
    };
    return rigs[name];
  }
  function addBodies() {
    let shadow;
    addRig('Hero', HERO, b => { shadow = heroShadowMat(b); return [[heroMat(b)], [inkMat(b)]]; });
    const [body] = rigs.Hero.list; body.castShadow = true; body.customDepthMaterial = shadow;
    addRig('Ghost', GHOST, b => [[ghostMat(true, b), 5], [ghostMat(false, b), 6]]);
  }

  function addKit(node) {
    const name = node.name;
    node.traverse(o => {
      if (!o.isMesh) return;
      if (name.startsWith('Hero')) { addPuff(o.geometry); bodyGeo[name.slice(4)] = o.geometry; if (name !== 'HeroLens') return; }
      const kind = o.material.name.replace('runner_', ''), m = addMesh(name, o.geometry, matFor(name, kind), name === 'Ring' ? 3 : 0);
      m.castShadow = CAST.test(name);
      m.receiveShadow = kind === 'stone' && !NOSHADE.test(name) && !layerOf[name];
      if (name === 'Board') { addMesh('GhostBoard', o.geometry, ghostMat(true), 5); addMesh('GhostBoard', o.geometry, ghostMat(false), 6); }
    });
  }

  Object.assign(S3, { addMesh, addKit, addBodies });
})(window.STAGE3D);
