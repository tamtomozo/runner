// 3D描画（3d.html だけが読む）。game.js から STAGE3D として呼ばれる。主人公・ゴースト・光の粒・画面表示は2Dのまま
// 使えないとき（WebGL なし・読み込み前・途中で失われた）は ready が false のままで、game.js は全部2Dで描く
(function () {
  'use strict';
  const T = window.THREE, { course, cell } = SIM;
  const glCv = document.getElementById('gl'), skyCv = document.getElementById('sky');
  const S3 = window.STAGE3D = { ready: false, sky: skyCv.getContext('2d'), setup, resize, draw, mask,
    get info() { return renderer && { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; } };

  const PIT = 2.4;                          // 穴の底の深さ（build_stage.py の DEPTH）
  const STONE = ['#322B47', '#443B5D'];     // 市松の石の色（光が当たる前）
  const MASK = { l: 60, t: 100, w: 130, h: 150 };   // 切り抜き絵の範囲（マスの中心から、px）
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
  const kits = {}, masks = {}, time = { value: 0 };
  const reap = { t: { value: 0 }, rim: { value: new T.Color() }, ice: { value: 0 } };   // 死神の材質が共有する値
  const portalC = { value: new T.Color() }, mistC = { value: new T.Color() };
  let winA = NaN, winB = NaN, clockNow = 0;
  const broken = new Map();                 // 倒した・斬った障害物: id → { cut, t0 }
  const C3 = h => new T.Color(h);
  const SOUL = C3('#5EF2E8'), BLOOD = C3('#E0243C'), PAD = C3('#C77BFF');

  function setup(p) {
    P = p;                                  // { S, D, SH, VY }: 1マスの横・奥行・ずれ・高さ (px)
    try {
      renderer = new T.WebGLRenderer({ canvas: glCv, alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { return; }
    renderer.setClearColor(0, 0);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
    glCv.addEventListener('webglcontextlost', e => { e.preventDefault(); S3.ready = false; });
    glCv.addEventListener('webglcontextrestored', () => { if (loaded) { S3.ready = true; makeMasks(); } });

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
      loaded = true; S3.ready = true; makeMasks();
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
    return new T.MeshLambertMaterial({ vertexColors: true });
  }

  // ---- 同じ部品をまとめて描く入れ物 ----
  const TINTED = /^(Floor|Ring|Spark|LanternFire|Reaper|Halo|Shade)/, CAST = /^(Hurdle|Board)/, NOSHADE = /^(Pit|Reaper|Gate|Lantern|Verge|Fence)/;
  const capOf = n => /^Reaper|^Gate|^Board/.test(n) ? 4 : layerOf[n] ? 24 : 256;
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
  const LIVE = ['Ring', 'Soul', 'Spark', 'Board', 'LanternFire', 'Halo', 'Shade', 'Mist', 'ReaperBody', 'ReaperCloak', 'ReaperScythe', 'ReaperSeal', 'ReaperChain'];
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
    if (o.ride) {
      put('Board', boardAt(o.ride.x, o.ride.y, o.ride.z, o.ride.a));
      if (o.ride.shade) put('Shade', at(o.ride.x, o.ride.z, 0.035).multiply(M2.makeRotationX(-Math.PI / 2)).multiply(M3.makeScale(1.25 * o.ride.shade, 0.5 * o.ride.shade, 1)), col.setRGB(0.8, 0, 0));
    }
    if (o.loose) { const f = Math.min(1, o.loose.t * 3); put('Board', boardAt(o.loose.x, o.loose.y, o.loose.z, o.loose.a).multiply(M2.makeScale(f, f, f))); }
    for (const x of course.stations) {
      if (x <= a || x >= b) continue;
      const lit = o.x >= x, f = lit ? 1 : 0.62;
      put('LanternFire', pushed(x, 0, 4.02, -0.9).multiply(M2.makeTranslation(0, 1.31 * (1 - f), 0)).multiply(M3.makeScale(f, f, f)), lit ? SOUL : tint(PAD, 0.35));
      if (lit) disc('Halo', x, 1.44, 4.02, 46, 46, tint(SOUL, 0.7), -1.2);
    }
    const goal = o.x >= course.length;
    portalC.value.copy(goal ? SOUL : BLOOD);
    if (course.length < b + 2) disc('Halo', course.length + 0.5, 0.95, 4.6, 120, 90, tint(goal ? SOUL : BLOOD, 0.4), -0.3);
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
    if (loaded) makeMasks();
  }

  // 切り抜き絵。上に重なる2Dの絵（主人公など）を、手前にある3Dの物の形に消すために使う
  function makeMasks() {
    if (!S3.ready) return;
    const all = Object.keys(kits);
    for (const [name, put1] of [['HurdleA', n => put(n, at(0, 0))], ['HurdleB', n => put(n, at(0, 0))], ['Soul', n => put(n, at(0, 0))], ['Board', n => put(n, boardAt(0, 0, 0, -0.12, 0.15))]]) {
      clear(all); put1(name); flush(all);
      aim(0, MASK.l, MASK.t, W, H);
      renderer.render(scene, camera);
      const c = masks[name] || (masks[name] = document.createElement('canvas'));
      c.width = Math.ceil(MASK.w * k); c.height = Math.ceil(MASK.h * k);
      c.getContext('2d').drawImage(glCv, 0, 0);
    }
    clear(all); flush(all); layScenery();
    winA = NaN;
  }
  // (x, y) はマスの中心の床の、画面上の位置
  function mask(g, x, y, c, r) {
    const e = cell(c, r), m = masks[e === 'o' ? 'Soul' : e === 'S' ? 'Board' : kindOf(c, r)]; if (!m) return;
    if (e === 'o') y -= soulY(c, clockNow) * P.VY; else if (e === 'S') y -= boardY(clockNow) * P.VY;
    g.save(); g.globalCompositeOperation = 'destination-out';
    g.drawImage(m, x - MASK.l, y - MASK.t, m.width / k, m.height / k);
    g.restore();
  }

  // ---- 1コマ描く ----
  let moving = false;
  const calmHemi = C3('#B9A8F0'), hotHemi = C3('#FF9AA8'), mistA = C3('#4A3D78'), mistB = C3('#7A2440');
  for (const l of LAYERS) { l.a = C3(l.cool); l.b = C3(l.hot); }
  // o: { cam, oy, sx, sy（画面の揺れ）, clock, calm, vivid, x（主人公）, hit, sliced, souls, got, ride, loose, reaper }
  function draw(o) {
    const t = clockNow = o.calm ? 0 : o.clock;
    time.value = t % 1000;
    const a = Math.floor(o.cam) - 3, b = Math.ceil(o.cam + W / P.S) + 2, moved = a !== winA || b !== winB;
    if (moved) {
      winA = a; winB = b; layGround();
      moon.target.position.set(a + (b - a) / 2, 0, -2);
      moon.position.copy(moon.target.position).add(eye.set(3.2, 8, -4));
    }
    if (track(o.hit, o.sliced, o.clock) || moved || moving) moving = layHurdles(o.calm ? o.clock + 9 : o.clock);

    clear(LIVE); layItems(o, t, a, b); layReaper(o); layMist(o, t); flush(LIVE);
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
