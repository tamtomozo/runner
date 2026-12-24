// 床・穴・障害物の3D描画（3d.html だけが読む）。game.js から STAGE3D として呼ばれる
// 使えないとき（WebGL なし・読み込み前・途中で失われた）は ready が false のままで、game.js は2Dで描く
(function () {
  'use strict';
  const T = window.THREE, { course, cell } = SIM;
  const glCv = document.getElementById('gl'), skyCv = document.getElementById('sky');
  const S3 = window.STAGE3D = { ready: false, sky: skyCv.getContext('2d'), setup, resize, draw, mask,
    get info() { return renderer && { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; } };

  const CAP = 256, PIT = 2.4;               // 同じ部品を一度に置ける数、穴の底の深さ（build_stage.py の DEPTH）
  const STONE = ['#322B47', '#443B5D'];     // 市松の石の色（光が当たる前）
  const MASK = { l: 45, t: 100, w: 110, h: 150 };   // 障害物の切り抜き絵の範囲（マスの中心から、px）

  let P = null, W = 960, H = 540, k = 1, fy = 466;
  let renderer, scene, camera, hemi, moon, ringMat, loaded = false;
  const kits = {}, masks = [], time = { value: 0 };
  let winA = NaN, winB = NaN;
  const broken = new Map();                 // 倒した・斬った障害物: id → { cut, t0 }

  function setup(p) {
    P = p;                                  // { S, D, SH, VY }: 1マスの横・奥行・ずれ・高さ (px)
    try {
      renderer = new T.WebGLRenderer({ canvas: glCv, alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { return; }
    renderer.setClearColor(0, 0);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
    glCv.addEventListener('webglcontextlost', e => { e.preventDefault(); S3.ready = false; });
    glCv.addEventListener('webglcontextrestored', () => { if (loaded) { winA = NaN; S3.ready = true; makeMasks(); } });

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
      loaded = true; S3.ready = true; makeMasks();
    }, e => console.error('stage', e));
  }

  // ---- 材質 ----
  const vert = `
    varying vec3 vC; varying vec3 vW;
    void main() {
      vC = vec3(1.0);
      #ifdef USE_COLOR_ALPHA
        vC = color.rgb;
      #elif defined(USE_COLOR)
        vC = color;
      #endif
      vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  // 自分で光る部品。flow = 1 で進む向きに光が流れる
  const glow = flow => new T.ShaderMaterial({
    vertexColors: true, uniforms: { t: time, flow: { value: flow } }, vertexShader: vert,
    fragmentShader: `
      varying vec3 vC; varying vec3 vW; uniform float t, flow;
      void main() {
        float q = fract(vW.x * 1.0 - t * 1.7);
        float b = mix(1.0, 0.62 + 0.5 * smoothstep(0.35, 1.0, q) * (1.0 - smoothstep(0.96, 1.0, q)), flow);
        gl_FragColor = vec4(pow(vC, vec3(1.0 / 2.2)) * b, 1.0);
      }`,
  });
  // 血の沼。波線は2D版と同じく1マスに3本
  const liquid = () => new T.ShaderMaterial({
    uniforms: { t: time }, vertexShader: vert,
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

  // 同じ部品をまとめて描く入れ物
  function addKit(node) {
    const list = [], name = node.name, solid = name.startsWith('Hurdle');
    node.traverse(o => {
      if (!o.isMesh) return;
      const kind = o.material.name.replace('runner_', '');
      let mat;
      if (name === 'PadRing') mat = ringMat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
      else mat = kind === 'glow' ? glow(name === 'Boost' ? 1 : 0) : kind === 'liquid' ? liquid() : new T.MeshLambertMaterial({ vertexColors: true });
      const m = new T.InstancedMesh(o.geometry, mat, CAP);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      if (name.startsWith('Floor')) m.setColorAt(0, new T.Color(1, 1, 1));   // 色の入れ物を最初に作っておく
      m.frustumCulled = false; m.castShadow = solid; m.receiveShadow = kind === 'stone' && !name.startsWith('Pit');
      m.count = 0; scene.add(m); list.push(m);
    });
    kits[name] = { list, n: 0 };
  }
  const clear = (...names) => names.forEach(n => { kits[n].n = 0; });
  const flush = (...names) => names.forEach(n => kits[n].list.forEach(m => {
    m.count = kits[n].n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }));
  function put(name, mat, color) {
    const q = kits[name]; if (q.n >= CAP) return;
    for (const m of q.list) { m.setMatrixAt(q.n, mat); if (color) m.setColorAt(q.n, color); }
    q.n++;
  }
  const M = new T.Matrix4(), M2 = new T.Matrix4(), col = new T.Color(), stone = STONE.map(c => new T.Color(c));
  // マスの中心 (x, z) に、上から見て turn × 90度まわして置く
  const at = (x, z, y, turn) => M.makeRotationY((turn || 0) * Math.PI / 2).setPosition(x, y || 0, -z);
  const rnd = (c, r) => { const h = Math.imul(c * 73856093 ^ r * 19349663, 2654435761) >>> 0; return h; };

  // ---- 見えている範囲に部品を並べる（1マス進むごと） ----
  const GROUND = ['Floor1', 'Floor2', 'Floor3', 'Swamp', 'Boost', 'Pad', 'Goal', 'PitWall', 'PitBottom', 'PitEdge'];
  function layGround() {
    clear(...GROUND);
    for (let r = 0; r < 4; r++) for (let c = winA; c < winB; c++) {
      const t = cell(c, r), x = c + 0.5, z = r + 0.5;
      if (c === course.length) put('Goal', at(x, z, 0, r % 2 ? 2 : 0));
      else if (t === 'g') put('Swamp', at(x, z, 0, 0));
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
    flush(...GROUND);
  }

  // ---- 障害物。倒れる・斬られる動きつき ----
  const HURDLES = ['HurdleA', 'HurdleB', 'HurdleALow', 'HurdleAHigh', 'HurdleBLow', 'HurdleBHigh'];
  const kindOf = (c, r) => rnd(c, r) % 3 === 0 ? 'HurdleB' : 'HurdleA';
  const drop = q => q >= 1 ? 1 : q < 0.6 ? (q / 0.6) ** 2 : 1 - 0.12 * Math.sin((q - 0.6) / 0.4 * Math.PI);
  const topple = (x, z, q) => {   // 下の角を軸に、進む向きへ倒れる
    const e = 0.165;
    M.makeTranslation(x + e, 0, -z).multiply(M2.makeRotationZ(-drop(q) * Math.PI / 2)).multiply(M2.makeTranslation(-e, 0, 0));
    return M;
  };
  function layHurdles(clock) {
    let moving = false;
    clear(...HURDLES);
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
    flush(...HURDLES);
    return moving;
  }
  function track(hit, sliced, clock) {
    if (hit.length + sliced.length === broken.size) return false;
    if (hit.length + sliced.length < broken.size) broken.clear();   // やり直し
    for (const id of hit) if (!broken.has(id)) broken.set(id, { cut: false, t0: clock });
    for (const id of sliced) if (!broken.has(id)) broken.set(id, { cut: true, t0: clock });
    return true;
  }

  // ---- 視点。2D版の斜め投影と1ピクセルもずれないように、行列を直接作る ----
  const dir = new T.Vector3(), eye = new T.Vector3(), zero = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  function aim(cam, ox, oy, w, h) {
    dir.set(-P.SH / P.S, -P.D / P.VY, -1).normalize();   // 視線の向き
    camera.matrix.lookAt(zero, dir, up);
    camera.matrixWorldNeedsUpdate = true;
    eye.set(cam + w / P.S / 2, 0, -2);
    const n = 1 / 24;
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

  // 立っている障害物の形の切り抜き絵。上に重なる2Dの絵（主人公など）を、手前の障害物の形に消すために使う
  function makeMasks() {
    if (!S3.ready) return;
    for (const n in kits) { kits[n].n = 0; flush(n); }
    ['HurdleA', 'HurdleB'].forEach((name, i) => {
      clear('HurdleA', 'HurdleB'); put(name, at(0, 0)); flush('HurdleA', 'HurdleB');
      aim(0, MASK.l, MASK.t, W, H);
      renderer.render(scene, camera);
      const c = masks[i] || (masks[i] = document.createElement('canvas'));
      c.width = Math.ceil(MASK.w * k); c.height = Math.ceil(MASK.h * k);
      c.getContext('2d').drawImage(glCv, 0, 0);
    });
    winA = NaN;
  }
  function mask(g, x, y, c, r) {
    const m = masks[kindOf(c, r) === 'HurdleB' ? 1 : 0]; if (!m) return;
    g.save(); g.globalCompositeOperation = 'destination-out';
    g.drawImage(m, x - MASK.l, y - MASK.t, m.width / k, m.height / k);
    g.restore();
  }

  // ---- 1コマ描く ----
  let moving = false;
  const calmHemi = new T.Color('#B9A8F0'), hotHemi = new T.Color('#FF9AA8');
  // o: { cam, oy, sx, sy（画面の揺れ）, clock, calm, vivid, hit, sliced }
  function draw(o) {
    time.value = o.calm ? 0 : o.clock % 1000;
    const a = Math.floor(o.cam) - 3, b = Math.ceil(o.cam + W / P.S) + 2, moved = a !== winA || b !== winB;
    if (moved) {
      winA = a; winB = b; layGround();
      moon.target.position.set(a + (b - a) / 2, 0, -2);
      moon.position.copy(moon.target.position).add(eye.set(3.2, 8, -4));
    }
    if (track(o.hit, o.sliced, o.clock) || moved || moving) moving = layHurdles(o.calm ? o.clock + 9 : o.clock);

    clear('PadRing');
    if (!o.calm) {
      const q = o.clock * 1.1 % 1;
      ringMat.opacity = (1 - q) * 0.9;
      for (let r = 0; r < 4; r++) for (let c = a; c < b; c++) if (cell(c, r) === '^') put('PadRing', at(c + 0.5, r + 0.5, 0.06 + q * 0.9));
    }
    flush('PadRing');
    hemi.color.lerpColors(calmHemi, hotHemi, o.vivid);
    aim(o.cam, o.sx, fy + o.oy + o.sy, W, H);
    renderer.render(scene, camera);
  }
})();
