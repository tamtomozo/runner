// 3D描画（3d.html だけが読む）。game.js から STAGE3D として呼ばれる。光の粒・空と月・画面表示は2Dのまま
// 使えないとき（WebGL なし・読み込み前・途中で失われた）は ready が false のままで、game.js は全部2Dで描く
(function () {
  'use strict';
  const T = window.THREE, { course, cell } = SIM;
  const glCv = document.getElementById('gl'), skyCv = document.getElementById('sky');
  const S3 = window.STAGE3D = { ready: false, sky: skyCv.getContext('2d'), setup, resize, draw, hero: null,   // hero: 主人公の頭と首の画面上の位置
    get info() { return renderer && { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; } };

  const PIT = 2.4;                          // 穴の底の深さ（build_stage.py の DEPTH）
  const STONE = ['#322B47', '#443B5D'];     // 市松の石の色（光が当たる前）
  const HF = 1.3, HDEEP = 0.46, FACE = 0.42;   // 主人公の倍率（game.js の F）、奥行きのつぶし方、顔を見せるために頭を起こす角度
  const RZ = 4.15, RFLAT = 0.6;             // 死神の奥行き位置と、奥行きのつぶし方
  const HORIZON = 4.5;                      // 遠景の足元の奥行き
  // 遠景。par = カメラに対する動きの割合、per = くり返しの幅、push = 視線方向へ奥に押す量、list = [部品, x, 倍率]
  const LAYERS = [
    { par: 0.05, per: 7, push: 9, amt: 0.86, cool: '#1C1533', hot: '#3A0F24', list: [['Peaks', 3.5, 1]] },
    { par: 0.09, per: 11.2, push: 7, amt: 0.7, cool: '#241B42', hot: '#300C1E', list: [['Cathedral', 2.6, 1], ['Cathedral', 8.4, 0.66]] },
    { par: 0.18, per: 13, push: 4, amt: 0.42, cool: '#150F26', hot: '#260A18', list: [['Ruin', 0.7, 1], ['TreeA', 2.5, 1], ['Graves', 3.8, 1], ['Crypt', 5.5, 1], ['TreeB', 7.2, 0.95], ['Graves', 8.6, -1], ['Ruin', 10.1, -0.85], ['TreeA', 11.8, -0.8]] },
  ];
  const layerOf = {};
  LAYERS.forEach(l => l.list.forEach(([n]) => { layerOf[n] = l; }));

  let P = null, W = 960, H = 540, k = 1, fy = 466;
  let renderer, scene, camera, hemi, moon, loaded = false;
  const kits = {}, time = { value: 0 };
  const reap = { t: { value: 0 }, rim: { value: new T.Color() }, ice: { value: 0 } };   // 死神の材質が共有する値
  const portalC = { value: new T.Color() }, mistC = { value: new T.Color() };
  const heroRim = { value: new T.Color() }, ghostC = { value: new T.Color() };
  let winA = NaN, winB = NaN;
  const broken = new Map();                 // 倒した・斬った障害物: id → { cut, t0 }
  const C3 = h => new T.Color(h);
  const SOUL = C3('#5EF2E8'), BLOOD = C3('#E0243C'), PAD = C3('#C77BFF'), GOLD = C3('#FFD15C'), LENS = C3('#8BE8FF');

  function setup(p) {
    P = p;                                  // { S, D, SH, VY }: 1マスの横・奥行・ずれ・高さ (px)
    try {
      renderer = new T.WebGLRenderer({ canvas: glCv, alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { return; }
    renderer.setClearColor(0, 0);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
    glCv.addEventListener('webglcontextlost', e => { e.preventDefault(); S3.ready = false; });
    glCv.addEventListener('webglcontextrestored', () => { if (loaded) { S3.ready = true; winA = NaN; } });

    scene = new T.Scene();
    camera = new T.Camera(); camera.matrixAutoUpdate = false;
    hemi = new T.HemisphereLight('#B9A8F0', '#3A2050', 2.1);
    moon = new T.DirectionalLight('#FFF0DC', 2.9);   // 月は右奥の上。影は左手前へ落ちる
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 512); moon.shadow.camera.up.set(0, 0, -1);
    moon.shadow.bias = -0.002; moon.shadow.radius = 2;
    scene.add(hemi, moon, moon.target);

    const bin = atob(window.STAGE_GLB), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    new T.GLTFLoader().parse(buf.buffer, '', gltf => {
      gltf.scene.children.forEach(addKit);
      const quad = new T.PlaneGeometry(1, 1);
      addMesh('Mist', quad, soft(false, 'gl_FragColor = vec4(pow(tint, vec3(1.0 / 2.2)), 0.42 * a);'), 1);
      addMesh('Shade', quad, soft(false, 'gl_FragColor = vec4(0.02, 0.012, 0.04, vC.r * smoothstep(0.0, 0.35, a));'), 2);
      addMesh('Halo', quad, soft(true, 'gl_FragColor = vec4(pow(vC, vec3(1.0 / 2.2)), a * a);'), 4);
      makeTowel();
      loaded = true; S3.ready = true; winA = NaN; layScenery();
    }, e => console.error('stage', e));
  }

  // ---- 材質 ----
  // マントのはためき。鎌の先端が x = 0 なので、体（x = -1.1）より後ろほど大きく波打つ
  const WAVE = `
    float s = max(0.0, -1.1 - p.x);
    p.z += sin(rt * 6.2 + p.x * 2.4 + p.y * 1.5) * 0.16 * s;
    p.y += sin(rt * 5.1 + p.x * 1.9) * 0.085 * s;`;
  const vert = move => `
    varying vec3 vC; varying vec3 vW; varying vec2 vU; uniform float rt; uniform float t;
    void main() {
      vC = vec3(1.0); vU = uv;
      #ifdef USE_COLOR_ALPHA
        vC = color.rgb;
      #elif defined(USE_COLOR)
        vC = color;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vC *= instanceColor;
      #endif
      vec3 p = position;
      ${move || ''}
      vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  // 自分で光る部品。flow = 1 で進む向きに光が流れる
  const glow = (flow, move) => new T.ShaderMaterial({
    vertexColors: true, side: T.DoubleSide, uniforms: { t: time, rt: reap.t, flow: { value: flow } }, vertexShader: vert(move),
    fragmentShader: `
      varying vec3 vC; varying vec3 vW; uniform float t, flow;
      void main() {
        float q = fract(vW.x * 1.0 - t * 1.7);
        float b = mix(1.0, 0.62 + 0.5 * smoothstep(0.35, 1.0, q) * (1.0 - smoothstep(0.96, 1.0, q)), flow);
        gl_FragColor = vec4(pow(vC, vec3(1.0 / 2.2)) * b, 1.0);
      }`,
  });
  // 中心ほど濃い、やわらかい丸（霧・影・後光）
  const soft = (add, out) => new T.ShaderMaterial({
    uniforms: { t: time, rt: reap.t, tint: mistC }, vertexShader: vert(), transparent: true, depthWrite: false,
    ...(add ? { blending: T.AdditiveBlending } : {}),
    fragmentShader: `varying vec3 vC; varying vec2 vU; uniform vec3 tint;
      void main() { float a = max(0.0, 1.0 - length(vU * 2.0 - 1.0)); ${out} }`,
  });
  // 血の沼。波線は2D版と同じく1マスに3本
  const liquid = () => new T.ShaderMaterial({
    uniforms: { t: time, rt: reap.t }, vertexShader: vert(),
    fragmentShader: `
      varying vec3 vW; uniform float t;
      void main() {
        vec2 p = vec2(vW.x, -vW.z);
        float m = sin(p.x * 2.1 + t * 0.6) * sin(p.y * 2.7 - t * 0.4) + 0.5 * sin(p.x * 5.3 - p.y * 4.1 + t);
        vec3 c = mix(vec3(0.27, 0.035, 0.10), vec3(0.45, 0.06, 0.15), 0.5 + 0.33 * m);
        float w = sin(p.x * 12.0 + t * 2.5) * 0.17 + sin(p.x * 4.0 - t * 1.3) * 0.06;
        float d = abs(fract(p.y * 3.0 + w) - 0.5);
        c = mix(c, vec3(0.87, 0.23, 0.35), 1.0 - smoothstep(0.07, 0.12, d));
        float e = abs(fract(p.y * 3.0 + w - 0.05) - 0.5);
        c = mix(c, vec3(1.0, 0.68, 0.73), (1.0 - smoothstep(0.015, 0.05, e)) * smoothstep(0.1, 0.9, sin(p.x * 7.0 + t * 1.7 + floor(p.y * 3.0) * 2.0)));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  // 終点の門の中。渦を巻く光
  const portal = () => new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { t: time, rt: reap.t, tint: portalC }, vertexShader: vert('vU = position.xy;'),
    fragmentShader: `
      varying vec2 vU; uniform float t; uniform vec3 tint;
      void main() {
        vec2 p = vU - vec2(0.0, 0.85); float r = length(p), a = atan(p.y, p.x);
        float w = 0.5 + 0.5 * sin(a * 3.0 + r * 11.0 - t * 3.0);
        float v = 0.5 + 0.5 * sin(a * 5.0 - r * 17.0 + t * 2.0);
        vec3 c = pow(tint, vec3(1.0 / 2.2));
        c = c * (0.22 + 0.55 * w * w + 0.2 * v) + vec3(1.0) * pow(max(0.0, 1.0 - r * 2.1), 2.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  // 光を受ける死神の布と骨。輪郭が光って闇に浮く。止まっている間は青白く凍る
  function reaperMat(cloak) {
    const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: cloak });
    m.onBeforeCompile = s => {
      s.uniforms.rt = reap.t; s.uniforms.rim = reap.rim; s.uniforms.ice = reap.ice;
      if (cloak) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float rt;')
        .replace('#include <begin_vertex>', `vec3 transformed = position; { vec3 p = position; ${WAVE} transformed = p; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rim; uniform float ice;')
        .replace('#include <opaque_fragment>', `
          float edge = pow(1.0 - abs(normal.z), 2.5);
          outgoingLight = mix(outgoingLight, vec3(0.05, 0.35, 0.38) * (0.4 + dot(outgoingLight, vec3(2.0))), ice * 0.65) + rim * edge * 0.5;
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'reaper' + cloak;
    return m;
  }
  // 主人公。暗い場所でも埋もれないように、影の側も自分の色を少し残す。帯電中は輪郭が光る
  function heroMat() {
    const m = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    m.onBeforeCompile = s => {
      s.uniforms.rim = heroRim;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rim;')
        .replace('#include <opaque_fragment>', `
          outgoingLight = outgoingLight * 0.42 + diffuseColor.rgb * 0.74 + rim * pow(1.0 - abs(normal.z), 2.0);
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'hero';
    return m;
  }
  // 2D版と同じ黒いふち。ひと回り大きい形の裏側だけを黒く描く
  const inkMat = () => new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: `attribute vec3 puff; void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position + puff * 1.5, 1.0); }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.035, 0.027, 0.063, 1.0); }',
  });
  // 同じ場所にある点の法線を平均して、ふちが割れないようにふくらむ向きを作る
  function addPuff(geo) {
    const p = geo.attributes.position, n = geo.attributes.normal, sum = new Map(), out = new Float32Array(p.count * 3);
    const key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 50)).join();
    for (let i = 0; i < p.count; i++) { const k = key(i), v = sum.get(k) || sum.set(k, new T.Vector3()).get(k); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); }
    sum.forEach(v => v.normalize());
    for (let i = 0; i < p.count; i++) sum.get(key(i)).toArray(out, i * 3);
    geo.setAttribute('puff', new T.BufferAttribute(out, 3));
  }
  // ゴースト。先に奥行きだけを描き、手前の面だけを半透明で重ねる（手足が透けて濁らない）
  const ghostMat = solid => new T.ShaderMaterial({
    uniforms: { tint: ghostC }, transparent: !solid, colorWrite: !solid,
    vertexShader: 'varying vec3 vP; void main() { vec4 v = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); vP = v.xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: `varying vec3 vP; uniform vec3 tint;
      void main() { vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); float e = 1.0 - abs(n.z);
        gl_FragColor = vec4(pow(tint, vec3(1.0 / 2.2)) * (0.62 + 0.6 * e), 0.42 + 0.4 * e); }`,
  });
  // 遠景。足元ほど霧に沈む
  function sceneryMat(layer) {
    const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    layer.haze = layer.haze || { value: new T.Color() };
    m.onBeforeCompile = s => {
      s.uniforms.haze = layer.haze; s.uniforms.amt = { value: layer.amt };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 haze; uniform float amt; varying float vH;')
        .replace('#include <opaque_fragment>', `
          outgoingLight = mix(outgoingLight * 0.55, haze, clamp(amt + (1.0 - amt) * 0.8 * exp(-max(vH, 0.0) * 2.5), 0.0, 1.0));
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'scenery';
    return m;
  }
  function matFor(name, kind) {
    if (name === 'Ring') return new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    if (kind === 'liquid') return liquid();
    if (kind === 'portal') return portal();
    if (kind === 'glow') return glow(name === 'Boost' ? 1 : 0, name === 'ReaperCloak' ? WAVE : name === 'LanternFire' ? 'p.x += sin(t * 9.0 + p.y * 9.0) * 0.12 * max(0.0, p.y - 1.36);' : '');
    if (name.startsWith('Reaper')) return reaperMat(name === 'ReaperCloak');
    if (layerOf[name]) return sceneryMat(layerOf[name]);
    if (name.startsWith('Hero')) return heroMat();
    return new T.MeshLambertMaterial({ vertexColors: true });
  }

  // ---- 同じ部品をまとめて描く入れ物 ----
  const TINTED = /^(Floor|Ring|Spark|LanternFire|Reaper|Halo|Shade|Beam|HeroLens)/, CAST = /^(Hurdle|Board|Hero(?!Lens|Mouth))/, NOSHADE = /^(Pit|Reaper|Gate|Lantern|Verge|Fence|Hero)/;
  const capOf = n => /^(Reaper|Gate|Board|Hero|Ghost|Rays)/.test(n) ? 4 : layerOf[n] ? 24 : 256;
  function addMesh(name, geo, mat, order) {
    const q = kits[name] || (kits[name] = { list: [], n: 0, cap: capOf(name) });
    const m = new T.InstancedMesh(geo, mat, q.cap);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if (TINTED.test(name) && !(name.startsWith('Reaper') && mat.isMeshLambertMaterial)) m.setColorAt(0, C3('#FFFFFF'));   // 色の入れ物を最初に作っておく
    m.frustumCulled = false; m.renderOrder = order || 0; m.count = 0;
    scene.add(m); q.list.push(m);
    return m;
  }
  function addKit(node) {
    const name = node.name;
    node.traverse(o => {
      if (!o.isMesh) return;
      const kind = o.material.name.replace('runner_', ''), m = addMesh(name, o.geometry, matFor(name, kind), name === 'Ring' ? 3 : 0);
      m.castShadow = CAST.test(name);
      m.receiveShadow = kind === 'stone' && !NOSHADE.test(name) && !layerOf[name];
      if (/^Hero(?!Lens|Mouth)/.test(name)) { addPuff(o.geometry); addMesh(name, o.geometry, inkMat()); }
      if (/^Hero(?!Mouth)|^Board/.test(name)) {
        const g = 'Ghost' + name.replace('Hero', '');
        addMesh(g, o.geometry, ghostMat(true), 5); addMesh(g, o.geometry, ghostMat(false), 6);
      }
    });
  }
  const clear = names => names.forEach(n => { kits[n].n = 0; });
  const flush = names => names.forEach(n => kits[n].list.forEach(m => {
    m.count = kits[n].n; if (!m.count) return;
    for (const [b, size] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) if (b) {
      b.clearUpdateRanges(); b.addUpdateRange(0, m.count * size); b.needsUpdate = true;   // 使う分だけ GPU へ送る
    }
  }));
  function put(name, mat, color) {
    const q = kits[name]; if (q.n >= q.cap) return;
    for (const m of q.list) { m.setMatrixAt(q.n, mat); if (color && m.instanceColor) m.setColorAt(q.n, color); }
    q.n++;
  }
  const M = new T.Matrix4(), M2 = new T.Matrix4(), M3 = new T.Matrix4(), col = new T.Color(), stone = STONE.map(C3);
  // マスの中心 (x, z) に、上から見て turn × 90度まわして置く
  const at = (x, z, y, turn) => M.makeRotationY((turn || 0) * Math.PI / 2).setPosition(x, y || 0, -z);
  // 画面上の同じ場所のまま、視線方向へ d だけ奥（負なら手前）にずらす。前後関係だけが変わる
  const pushed = (x, y, z, d) => M.makeTranslation(x - d * P.SH / P.S, y - d * P.D / P.VY, -z - d);
  // 画面に正対する丸。rx, ry は px
  const disc = (name, x, y, z, rx, ry, color, d) => put(name, pushed(x, y, z, d || 0).multiply(M2.makeScale(rx * 2 / P.S, ry * 2 / P.VY, 1)), color);
  const tint = (c, f) => col.copy(c).multiplyScalar(f);
  const rnd = (c, r) => Math.imul(c * 73856093 ^ r * 19349663, 2654435761) >>> 0;

  // ---- 見えている範囲に部品を並べる（1マス進むごと） ----
  const GROUND = ['Floor1', 'Floor2', 'Floor3', 'Swamp', 'Boost', 'Pad', 'Goal', 'PitWall', 'PitBottom', 'PitEdge', 'Verge1', 'Verge2', 'Fence1', 'Fence2', 'Lantern', 'Gate', 'GatePortal'];
  function layGround() {
    clear(GROUND);
    for (let r = 0; r < 4; r++) for (let c = winA; c < winB; c++) {
      const t = cell(c, r), x = c + 0.5, z = r + 0.5;
      if (c === course.length) put('Goal', at(x, z, 0, r % 2 ? 2 : 0));
      else if (t === 'g') put('Swamp', at(x, z));
      else if (t === '>') put('Boost', at(x, z));
      else if (t === '^') put('Pad', at(x, z));
      else if (t === '_') {
        const open = (q, w) => w < 0 || w > 3 || cell(q, w) !== '_';
        put('PitBottom', at(x, z, 0, rnd(c, r) % 4));
        if (open(c, r + 1)) { put('PitWall', at(x, z)); put('PitEdge', at(x, r + 1)); }
        if (open(c - 1, r)) { put('PitWall', at(x, z, 0, 1)); put('PitEdge', at(c, z, 0, 1)); }
        if (open(c + 1, r)) put('PitEdge', at(c + 1, z, 0, 1));
        if (open(c, r - 1)) put('PitEdge', at(x, r));
      } else {
        const h = rnd(c, r);
        col.copy(stone[(c + r) & 1]).multiplyScalar(0.93 + (h >> 8) % 100 / 1000);
        put('Floor' + (1 + h % 3), at(x, z, 0, (h >> 4) % 4), col);
      }
    }
    const gx = course.length + 0.5;
    for (let c = winA; c < winB; c++) {
      const h = rnd(c, 9), f = (h >> 6) % 10;
      put('Verge' + (1 + h % 2), at(c + 0.5, 4));
      if (f < 8 && Math.abs(c + 0.5 - gx) > 1.9) put(f < 6 ? 'Fence1' : 'Fence2', at(c + 0.5, 4.46));
    }
    for (const x of course.stations) if (x > winA && x < winB) put('Lantern', pushed(x, 0, 4.02, -0.9));
    if (gx > winA - 2 && gx < winB + 2) for (const n of ['Gate', 'GatePortal']) put(n, at(gx, 4.6).multiply(M2.makeScale(1, 1, 0.4)));
    flush(GROUND);
  }
  // 遠景は部品を1回だけ並べ、あとは層ごとまとめて横に動かす
  function layScenery() {
    clear(Object.keys(layerOf));
    for (const l of LAYERS) for (let n = -1; n <= Math.ceil(W / P.S / l.per) + 1; n++) for (const [name, x, s] of l.list) {
      const z = Math.abs(s);
      put(name, pushed(x + n * l.per, 0, HORIZON, l.push).multiply(M2.makeScale(s, z, 0.35 * z)));
    }
    flush(Object.keys(layerOf));
  }

  // ---- 障害物。倒れる・斬られる動きつき ----
  const HURDLES = ['HurdleA', 'HurdleB', 'HurdleALow', 'HurdleAHigh', 'HurdleBLow', 'HurdleBHigh'];
  const kindOf = (c, r) => rnd(c, r) % 3 === 0 ? 'HurdleB' : 'HurdleA';
  const drop = q => q >= 1 ? 1 : q < 0.6 ? (q / 0.6) ** 2 : 1 - 0.12 * Math.sin((q - 0.6) / 0.4 * Math.PI);
  const topple = (x, z, q) => {   // 下の角を軸に、進む向きへ倒れる
    const e = 0.165;
    return M.makeTranslation(x + e, 0, -z).multiply(M2.makeRotationZ(-drop(Math.max(0, q)) * Math.PI / 2)).multiply(M2.makeTranslation(-e, 0, 0));
  };
  function layHurdles(clock) {
    let moving = false;
    clear(HURDLES);
    for (let r = 0; r < 4; r++) for (let c = winA; c < winB; c++) {
      if (cell(c, r) !== 'H') continue;
      const x = c + 0.5, z = r + 0.5, name = kindOf(c, r), b = broken.get(c * 4 + r);
      if (!b) { put(name, at(x, z)); continue; }
      const t = clock - b.t0;
      if (t < 1.2) moving = true;
      if (!b.cut) { put(name, topple(x, z, t / 0.3)); continue; }
      put(name + 'Low', topple(x, z, (t - 0.06) / 0.35));
      // 上半分は回りながら前へ飛び、床に落ちる（下が穴ならそのまま落ちる）
      const q = Math.min(1, t / 0.45), hx = x + 1.25 * q, hole = q >= 1 && cell(Math.floor(hx), r) === '_';
      const y = hole ? 0.17 - 12 * (t - 0.45) ** 2 : 0.6 + (0.17 - 0.6) * q + 1.1 * 4 * q * (1 - q) * 0.6;
      if (y < -PIT) continue;
      M.makeTranslation(hx, y, -z - 0.12 * q).multiply(M2.makeRotationY(0.35 * q)).multiply(M2.makeRotationZ(-q * Math.PI * 2.5)).multiply(M2.makeTranslation(0, -0.6, 0));
      put(name + 'High', M);
    }
    flush(HURDLES);
    return moving;
  }
  function track(hit, sliced, clock) {
    if (hit.length + sliced.length === broken.size) return false;
    if (hit.length + sliced.length < broken.size) broken.clear();   // やり直し
    for (const id of hit) if (!broken.has(id)) broken.set(id, { cut: false, t0: clock });
    for (const id of sliced) if (!broken.has(id)) broken.set(id, { cut: true, t0: clock });
    return true;
  }

  // ---- 毎コマ動く小物: 魂・骨ボード・灯り・光の輪 ----
  const LIVE = ['Ring', 'Soul', 'Spark', 'Board', 'LanternFire', 'Halo', 'Shade', 'Mist', 'ReaperBody', 'ReaperCloak', 'ReaperScythe', 'ReaperSeal', 'ReaperChain', 'Beam', 'Rays', 'GhostBoard',
    ...['Torso', 'Head', 'Lens', 'ArmU', 'Bicep', 'ArmL', 'LegU', 'LegL', 'Foot'].flatMap(n => ['Hero' + n, 'Ghost' + n]), 'HeroMouthA', 'HeroMouthB', 'HeroMouthC'];
  const soulY = (c, t) => 0.56 + Math.sin(t * 4.5 + c) * 0.11;
  const boardY = t => 0.2 + Math.abs(Math.sin(t * 4)) * 0.15;
  const boardAt = (x, y, z, a, yaw) => M.makeTranslation(x, y, -z).multiply(M2.makeRotationY(yaw || 0)).multiply(M2.makeRotationZ(-a));
  const pulse = (x, z, y, size, c, f) => put('Ring', at(x, z, y).multiply(M2.makeScale(size, 1, size)), tint(c, f));
  function layItems(o, t, a, b) {
    for (let r = 0; r < 4; r++) for (let c = a; c < b; c++) {
      const e = cell(c, r), x = c + 0.5, z = r + 0.5, id = c * 4 + r;
      if (e === '^' && !o.calm) { const q = t * 1.1 % 1; pulse(x, z, 0.06 + q * 0.9, 1, PAD, (1 - q) * 0.9); }
      if (e === 'o' && !o.souls.includes(id)) {
        const y = soulY(c, t), q = o.calm ? 0.5 : (t * 1.1 + c * 0.17) % 1, w = t * 3.8 + c;
        put('Soul', at(x, z, y));
        disc('Halo', x, y + 0.08, z, 46, 46, tint(SOUL, 0.4), -0.7);
        put('Shade', at(x, z, 0.03).multiply(M2.makeRotationX(-Math.PI / 2)).multiply(M3.makeScale(0.55, 0.45, 1)), col.setRGB(0.6, 0, 0));
        pulse(x, z, 0.03, 0.55 + 0.75 * q, SOUL, (1 - q) * 0.8);
        if (!o.calm) for (const h of [0, Math.PI]) put('Spark', at(x + Math.cos(w + h) * 0.26, z + Math.sin(w + h) * 0.22, y + 0.1 + Math.sin(w * 0.7 + h) * 0.1), col.setRGB(1, 1, 1));
      }
      if (e === 'S' && !o.got.includes(id)) {
        const q = o.calm ? 0.5 : t * 1.2 % 1;
        put('Board', boardAt(x, boardY(t), z, -0.12, 0.15));
        pulse(x, z, 0.03, 0.9 + 0.9 * q, SOUL, (1 - q) * 0.9);
        disc('Halo', x, 0.3, z, 74, 48, tint(SOUL, 0.28), -0.7);
      }
    }
    if (o.loose) { const f = Math.min(1, o.loose.t * 3); put('Board', boardAt(o.loose.x, o.loose.y, o.loose.z, o.loose.a).multiply(M2.makeScale(f, f, f))); }
    for (const x of course.stations) {
      if (x <= a || x >= b) continue;
      const lit = o.hero.x >= x, f = lit ? 1 : 0.62;
      put('LanternFire', pushed(x, 0, 4.02, -0.9).multiply(M2.makeTranslation(0, 1.31 * (1 - f), 0)).multiply(M3.makeScale(f, f, f)), lit ? SOUL : tint(PAD, 0.35));
      if (lit) disc('Halo', x, 1.44, 4.02, 46, 46, tint(SOUL, 0.7), -1.2);
    }
    const goal = o.hero.x >= course.length;
    portalC.value.copy(goal ? SOUL : BLOOD);
    if (course.length < b + 2) disc('Halo', course.length + 0.5, 0.95, 4.6, 120, 90, tint(goal ? SOUL : BLOOD, 0.4), -0.3);
  }

  // ---- 主人公とゴースト。体は px 単位の部品（build_stage.py）を、関節の角度どおりに組み立てる ----
  const pool = []; let used = 0;
  const fresh = () => pool[used++] || (pool[used - 1] = new T.Matrix4());   // 使い回しの行列。1コマごとに最初へ戻す
  const Tr = (x, y, z) => fresh().makeTranslation(x, y, z), Sc = (x, y, z) => fresh().makeScale(x, y, z);
  const Rx = a => fresh().makeRotationX(a), Ry = a => fresh().makeRotationY(a), Rz = a => fresh().makeRotationZ(a);
  const mul = (...m) => m.reduce((a, b) => a.multiply(b), fresh().identity());
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t, blend = (a, b, t) => Array.isArray(a) ? a.map((v, i) => blend(v, b[i], t)) : lerp(a, b, t);
  const YAW = { run: 0.42, air: 0.5, glide: 0.85, skate: 1.15, win: 1.42, idle: 0.95, set: 0.4, brake: 0.3, lose: 1.1, stun: 0.5, fall: 0.6 };   // こちらへ向く角度
  const PLANT = /idle|set|win|lose|skate|brake/;   // 両足を地面につけておく姿勢
  const rigs = { Hero: { w: {} }, Ghost: { w: {} } };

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
    const rig = rigs[kind], { pose, ph } = b.look, q = b.body, snap = !rig.on || dt <= 0 && !rig.on;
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
    const neck = V(0, 25, 0).applyMatrix4(spine);
    const limb = (from, [a1, a2, o1, o2], side, l1) => {
      const r1 = mul(Rx(-side * o1), Rz(a1)), r2 = mul(Rx(-side * o2), Rz(a2)), mid = V(0, -l1, 0).applyMatrix4(r1).add(from);
      return { side, r1, r2, from, mid, end: r => V(0, -r, 0).applyMatrix4(r2).add(mid) };
    };
    const arms = [1, -1].map((side, i) => limb(V(0, 21.5, side * 9.6).applyMatrix4(spine), now.arms[i], side, 13));
    const legs = [1, -1].map((side, i) => limb(V(0, -1, side * 4.6), now.legs[i], side, 16));
    let low = 99;
    for (const [i, l] of legs.entries()) {
      l.ankle = l.end(17);
      l.foot = mul(Ry(-l.side * now.legs[i][2] * 0.5), Rz(now.legs[i][1] * lerp(0.6, 0.12, rig.plant)));   // つま先は地面に合わせて寝かせる
      for (const x of [-5, 9.5]) low = Math.min(low, V(x, -3.6, 0).applyMatrix4(l.foot).add(l.ankle).y);
    }

    // 足元の高さ: 立つ姿勢は必ず足を着け、走る・跳ぶ姿勢は床にめり込む分だけ持ち上げる
    const deck = b.board ? 0.3 : 0, pxUp = P.VY / HF, above = b.look.pose === 'fall' ? 1e9 : (b.y + deck) * pxUp;
    const hip = lerp(Math.max(q.hipY, -low - above), -low, rig.plant) + q.jumpOff;
    const spin = pose === 'stun' || pose === 'fall' ? mul(Tr(0, 28, 0), Rz(-ph), Ry(ph * 0.5), Tr(0, -28, 0)) : fresh().identity();
    const root = mul(Tr(b.x, b.y + deck, -b.z), Sc(HF / P.S, HF / P.VY, HDEEP * HF / P.D), Rz(-q.bank), Sc(q.scX, q.scY, q.scX), spin, Ry(-rig.yaw), Tr(0, hip, 0));
    const add = (part, ...m) => put(kind + part, mul(root, ...m)), on = (v, ...m) => [Tr(v.x, v.y, v.z), ...m];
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
    const screen = v => { v.applyMatrix4(root); return [(v.x - o.cam) * P.S - v.z * P.SH, fy + o.oy + v.z * P.D - v.y * P.VY, v.z]; };
    return { neck: screen(neck.clone().add(V(-4, -1, 0))), head: screen(V(2, 14, 0).applyMatrix4(mul(...head))) };
  }

  // 首のタオル。game.js が決めた画面上の折れ線を、ねじれた布の帯にする（黒いふちつき）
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
    towelMesh = new T.Mesh(geo, mat); towelMesh.frustumCulled = false; towelMesh.castShadow = true; scene.add(towelMesh);
  }
  function layTowel(o, pts, z, t) {
    const p = towelMesh.geometry.attributes.position, m = TOWEL.length;
    for (let i = 0; i < TN; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(TN - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, tw = 0.75 * Math.sin(t * 7 - i * 0.8), end = i === TN - 1 ? 2 : i ? 0 : -2;
      TOWEL.forEach(([w, k], j) => {
        const h = w * 5.2 * Math.cos(tw), ex = k ? 0 : end * (b[0] - a[0]) / l, ey = k ? 0 : end * (b[1] - a[1]) / l;
        const px = pts[i][0] + nx * h + ex, py = pts[i][1] + ny * h + ey, d = (k ? 0 : 0.05) - w * Math.sin(tw) * 0.05;   // 奥へずらす量
        const wz = z - d, x = (px + wz * P.SH) / P.S + o.cam, y = (fy + o.oy + wz * P.D - py) / P.VY;
        p.setXYZ(i * m + j, x, y, wz);
      });
    }
    p.needsUpdate = true;
  }

  const flat = (name, x, z, y, w, d, c) => put(name, at(x, z, y).multiply(M2.makeRotationX(-Math.PI / 2)).multiply(M3.makeScale(w, d, 1)), c);
  function layHeroes(o, t) {
    used = 0;
    const h = o.hero, power = h.swing > 0 ? BLOOD : SOUL;
    for (const e of o.hops) {   // 踏み切りの波紋
      const q = e.t / 0.35; if (q >= 1) continue;
      pulse(e.x, e.z, 0.04, 0.8 + (1.5 + 0.3 * Math.min(e.n, 8)) * q, SOUL, (1 - q) * 0.6);
    }
    if (h.reap > 0) for (let c = Math.max(winA, Math.floor(h.x - 10)); c < h.x + 10; c++)   // 斬れる障害物の印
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
        put('Rays', pushed(h.x, 1.05, h.z, 0.8).multiply(M2.makeScale(r * HF / P.S, r * HF / P.VY, 1)).multiply(M3.makeRotationZ(o.calm ? 0 : -o.clock * 1.4)));
      }
    } else rigs.Hero.on = false;
    const g = o.ghost;
    if (g) {
      ghostC.value.lerpColors(GHOST_A, GHOST_B, o.vivid);
      if (g.shade) flat('Shade', g.x, g.z, 0.033, 0.8 * g.shade, 0.4 * g.shade, col.setRGB(0.4, 0, 0));
      if (g.board) put('GhostBoard', boardAt(g.x, g.y, g.z, 0));
      layBody('Ghost', o, g, t, o.dt);
    } else rigs.Ghost.on = false;
  }

  // ---- 死神。鎌の先端の画面上の位置が、2D版の到達ラインと一致する ----
  function layReaper(o) {
    const { nose, frozen, t } = o.reaper, px = (nose - o.cam) * P.S + RZ * P.SH;
    if (px < -120 || px - 400 > W + 120) return;
    const glowC = frozen ? SOUL : BLOOD, beat = o.calm ? 0.85 : 0.75 + 0.25 * Math.sin(t * 6.5);
    const x = nose + 0.5 * RFLAT * P.SH / P.S, y = 0.08 + (o.calm ? 0 : Math.sin(t * 3.4) * 0.1);
    reap.t.value = o.calm ? 0 : t % 1000; reap.rim.value.copy(glowC); reap.ice.value = frozen ? 1 : 0;
    const base = () => M.makeTranslation(x, y, -RZ).multiply(M2.makeScale(1, 1, RFLAT));
    put('ReaperBody', base(), glowC);
    put('ReaperCloak', base(), tint(glowC, 0.75));
    // 先端 (0, 0.79) を軸に揺らすので、到達ラインはずれない
    put('ReaperScythe', base().multiply(M2.makeTranslation(0, 0.79, 0)).multiply(M3.makeRotationZ(o.calm ? 0 : Math.sin(t * 3.8) * 0.045)).multiply(M2.makeTranslation(0, -0.79, 0)), glowC);
    disc('Halo', x - 0.76, y + 2.08, RZ - 0.3, 34, 34, tint(glowC, 0.75 * beat), -0.4);   // 瞳
    disc('Halo', x - 1.3, y + 1.2, RZ + 0.35, 150, 95, tint(glowC, 0.22 * beat), 0.5);
    put('Shade', at(x - 1.4, RZ + 0.05, 0.03).multiply(M2.makeRotationX(-Math.PI / 2)).multiply(M3.makeScale(3.4, 0.6, 1)), col.setRGB(0.75, 0, 0));
    if (!o.calm) for (let i = 0; i < 7; i++) {   // 後ろに引く霊気
      const q = (t * 1.2 + i * 0.143) % 1;
      disc('Halo', x - 1.5 - q * 3, y + 0.75 + Math.sin(t * 4 + i * 1.7) * 0.25, RZ + 0.3, 26 + q * 34, 22 + q * 26, tint(i % 2 ? SOUL : PAD, (1 - q) * (frozen ? 0.16 : 0.24)), 0.4);
    }
    if (frozen) {
      const c = () => M.makeTranslation(x - 1.12, y + 1.28, -RZ + 0.5);
      put('ReaperSeal', c().multiply(M2.makeRotationZ(o.calm ? 0 : o.clock * 0.7)), SOUL);
      put('ReaperChain', c().multiply(M2.makeTranslation(0, 0, 0.05)), SOUL);
    }
  }
  function layMist(o, t) {
    const per = 4;
    for (let n = -1; n < W / P.S / per + 2; n++) for (const [x, y, rx, ry, d, par] of [[1.1, 0.16, 170, 34, 3, 0.28], [2.9, 0.3, 140, 28, 5.5, 0.14]]) {
      const off = -((o.cam * par + t * 0.2) % per);
      disc('Mist', o.cam + off + x + n * per, y, HORIZON, rx, ry, null, d);
    }
  }

  // ---- 視点。2D版の斜め投影と1ピクセルもずれないように、行列を直接作る ----
  const dir = new T.Vector3(), eye = new T.Vector3(), zero = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  function aim(cam, ox, oy, w, h) {
    dir.set(-P.SH / P.S, -P.D / P.VY, -1).normalize();   // 視線の向き
    camera.matrix.lookAt(zero, dir, up);
    camera.matrixWorldNeedsUpdate = true;
    eye.set(cam + w / P.S / 2, 0, -2);
    const n = 1 / 40;
    M.set(
      2 * P.S / w, 0, -2 * P.SH / w, 2 * (ox - cam * P.S) / w - 1,
      0, 2 * P.VY / h, -2 * P.D / h, 1 - 2 * oy / h,
      dir.x * n, dir.y * n, dir.z * n, -dir.dot(eye) * n,
      0, 0, 0, 1);
    camera.projectionMatrix.multiplyMatrices(M, camera.matrix);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  function resize(w, h, scale, cssW, cssH, floorY) {
    W = w; H = h; k = scale; fy = floorY; winA = NaN;
    const top = document.getElementById('c');
    skyCv.width = top.width; skyCv.height = top.height;
    for (const c of [skyCv, glCv]) { c.style.width = cssW + 'px'; c.style.height = cssH + 'px'; }
    if (!renderer) return;
    renderer.setSize(top.width, top.height, false);
    const sc = moon.shadow.camera, half = W / P.S / 2 + 4;
    sc.left = -half; sc.right = half; sc.top = 4; sc.bottom = -4; sc.near = 0.5; sc.far = 20; sc.updateProjectionMatrix();
    if (loaded) layScenery();
  }

  // ---- 1コマ描く ----
  let moving = false;
  const calmHemi = C3('#B9A8F0'), hotHemi = C3('#FF9AA8'), mistA = C3('#4A3D78'), mistB = C3('#7A2440'), GHOST_A = C3('#66D6DE'), GHOST_B = C3('#B0F7FF');
  for (const l of LAYERS) { l.a = C3(l.cool); l.b = C3(l.hot); }
  // o: game.js の scene3d() が作る、このコマの様子
  function draw(o) {
    const t = o.calm ? 0 : o.clock;
    time.value = t % 1000;
    const a = Math.floor(o.cam) - 3, b = Math.ceil(o.cam + W / P.S) + 2, moved = a !== winA || b !== winB;
    if (moved) {
      winA = a; winB = b; layGround();
      moon.target.position.set(a + (b - a) / 2, 0, -2);
      moon.position.copy(moon.target.position).add(eye.set(3.2, 8, -4));
    }
    if (track(o.hit, o.sliced, o.clock) || moved || moving) moving = layHurdles(o.calm ? o.clock + 9 : o.clock);

    clear(LIVE); layItems(o, t, a, b); layHeroes(o, t); layReaper(o); layMist(o, t); flush(LIVE);
    for (const l of LAYERS) {
      l.haze.value.lerpColors(l.a, l.b, o.vivid);
      const x = o.cam - o.cam * l.par % l.per;
      for (const [n] of l.list) kits[n].list.forEach(m => { m.position.x = x; });
    }
    mistC.value.lerpColors(mistA, mistB, o.vivid);
    hemi.color.lerpColors(calmHemi, hotHemi, o.vivid);
    aim(o.cam, o.sx, fy + o.oy + o.sy, W, H);
    renderer.render(scene, camera);
  }
})();
