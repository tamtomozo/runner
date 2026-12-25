// models/stage.js の部品を読み込んで kits に入れる
(function (S3) {
  'use strict';
  const T = window.THREE;
  const V = S3.V, { layerOf, kits, rigs, C3, BONES, heroMat, heroShadowMat, ghostMat, matFor } = S3;

  // ---- 同じ部品をまとめて描く入れ物 ----
  const TINTED = /^(Floor|Ring|Spark|LanternFire|Halo|Shade|Beam)/, CAST = /^(Hurdle|Board)/, NOSHADE = /^(Pit|Gate|Lantern|Verge|Fence|Board)/;
  const capOf = n => /^(Gate|Board|Ghost)/.test(n) ? 4 : layerOf[n] ? 24 : 256;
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
    if (TINTED.test(name)) m.setColorAt(0, C3('#FFFFFF'));   // 色の入れ物を最初に作っておく
    m.count = 0; q.list.push(m);
    return m;
  }

  // ---- 主人公とゴーストの体。部品を1つのメッシュにまとめ、1回で描く ----
  const PAIRS = ['ArmU', 'ArmL', 'LegU', 'LegL', 'Foot'];   // 左右で2つずつ使う部品
  // 主人公は2人。部品の名前の頭（build_stage.py）と、その人だけが持つ部品。描く入れ物は Hero0 Hero1（本人）と Ghost0 Ghost1（ゴーストと、抜けた魂）
  const BODIES = [{ prefix: 'Hero', own: [], face: ['Glasses'] }, { prefix: 'Ol', own: ['Tail'], face: [] }], bodyGeo = BODIES.map(() => ({}));
  const BASE = ['Torso', 'Head', ...PAIRS, ...PAIRS, 'Bag'], FACE = ['MouthA', 'MouthB', 'MouthC', 'Lens'];
  function mergeBody(parts, from) {
    const geo = new T.BufferGeometry(), src = parts.map(p => from[p]), total = src.reduce((n, g) => n + g.attributes.position.count, 0), index = [];
    const out = { position: new Float32Array(total * 3), normal: new Float32Array(total * 3), color: new Float32Array(total * 4), bone: new Float32Array(total) };
    let at = 0;
    src.forEach((g, bone) => {
      const { position: p, color: c, normal: f } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        const n = (at + i) * 3;
        out.position.set([p.getX(i), p.getY(i), p.getZ(i)], n); out.color.set([c.getX(i), c.getY(i), c.getZ(i), c.getW(i)], (at + i) * 4); out.normal.set([f.getX(i), f.getY(i), f.getZ(i)], n);
        out.bone[at + i] = bone;
      }
      for (let i = 0; i < g.index.count; i++) index.push(at + g.index.getX(i));
      at += p.count;
    });
    for (const n in out) geo.setAttribute(n, new T.BufferAttribute(out[n], out[n].length / total));
    geo.setIndex(index);
    return geo;
  }
  function addRig(name, parts, from, mats) {
    const geo = mergeBody(parts, from), bones = { value: new Float32Array(BONES * 16) }, slots = {}, used = {};
    parts.forEach((p, i) => (slots[p] = slots[p] || []).push(i));
    const list = mats(bones).map(([mat, order]) => join(new T.Mesh(geo, mat), order));
    rigs[name] = {
      list,
      // begin → put(部品, 行列) → 置かなかった部品は大きさ0で消える。show(false) で全体を隠す
      begin() { bones.value.fill(0); for (const p in slots) used[p] = 0; this.show(true); },
      has: part => part in slots,
      put(part, m) { m.toArray(bones.value, slots[part][used[part]++] * 16); },
      show(on) { for (const m of list) m.visible = on; },
    };
    return rigs[name];
  }
  function addBodies() {
    BODIES.forEach(({ own, face }, i) => {
      let shadow;
      addRig('Hero' + i, [...BASE, ...own, ...FACE, ...face], bodyGeo[i], b => { shadow = heroShadowMat(b); return [[heroMat(b)]]; });
      const [body] = rigs['Hero' + i].list; body.castShadow = true; body.customDepthMaterial = shadow; body.layers.enable(1);   // 層1: マップの主人公だけを描くとき
      addRig('Ghost' + i, [...BASE, ...own], bodyGeo[i], b => [[ghostMat(true, b), 5], [ghostMat(false, b), 6]]);
    });
  }

  function addKit(node) {
    const name = node.name;
    if (name.startsWith('Reaper')) return;   // 前の版の死神。models/ には残っているが使わない
    const who = BODIES.findIndex(c => name.startsWith(c.prefix));
    node.traverse(o => {
      if (!o.isMesh) return;
      if (who >= 0) { bodyGeo[who][name.slice(BODIES[who].prefix.length)] = o.geometry; return; }
      const kind = o.material.name.replace('runner_', ''), m = addMesh(name, o.geometry, matFor(name, kind), name === 'Ring' ? 3 : 0);
      m.castShadow = CAST.test(name);
      m.receiveShadow = kind === 'stone' && !NOSHADE.test(name) && !layerOf[name];
      if (name === 'Board') { addMesh('GhostBoard', o.geometry, ghostMat(true), 5); addMesh('GhostBoard', o.geometry, ghostMat(false), 6); }
    });
  }

  Object.assign(S3, { addMesh, addKit, addBodies });
})(window.STAGE3D);
