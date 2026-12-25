// 3D描画の入り口（STAGE3D.setup / resize / draw）。視点と描く順番
(function (S3) {
  'use strict';
  const T = window.THREE;
  const V = S3.V, {
    M, C3, LAYERS, kits, rigs, time, mistC, clear, flush, soft, addMesh, addKit, addBodies, watchSpeed, layScenery, layGround, layHurdles, track, layItems,
    layMist, makeTie, makeCord, layHeroes, layPortrait,
  } = S3;

  const glCv = document.getElementById('gl'), skyCv = document.getElementById('sky');
  Object.defineProperty(S3, 'info', { get: () => V.renderer && { calls: V.renderer.info.render.calls, triangles: V.renderer.info.render.triangles } });

  const notice = on => { document.getElementById('no3d').hidden = !on; };   // 3Dを描けないときの案内
  function setup(p) {
    V.P = p;                                  // { S, D, SH, VY }: 1マスの横・奥行・ずれ・高さ (px)
    try {
      V.renderer = new T.WebGLRenderer({ canvas: glCv, alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { return notice(true); }
    V.renderer.setClearColor(0, 0);
    V.renderer.shadowMap.enabled = true; V.renderer.shadowMap.type = T.PCFShadowMap;
    glCv.addEventListener('webglcontextlost', e => { e.preventDefault(); S3.ready = false; notice(true); });
    glCv.addEventListener('webglcontextrestored', () => { if (V.loaded) { S3.ready = true; warmed = false; notice(false); } });

    V.scene = new T.Scene();
    V.camera = new T.Camera(); V.camera.matrixAutoUpdate = false;
    V.hemi = new T.HemisphereLight('#B9A8F0', '#3A2050', 2.1);
    V.moon = new T.DirectionalLight('#FFF0DC', 2.9);   // 月は右奥の上。影は左手前へ落ちる
    V.moon.castShadow = true;
    V.moon.shadow.mapSize.set(1024, 512); V.moon.shadow.camera.up.set(0, 0, -1);
    V.moon.shadow.bias = -0.002; V.moon.shadow.radius = 2;
    V.scene.add(V.hemi, V.moon, V.moon.target);

    const bin = atob(window.STAGE_GLB), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    new T.GLTFLoader().parse(buf.buffer, '', gltf => {
      gltf.scene.children.forEach(addKit); addBodies();
      const quad = new T.PlaneGeometry(1, 1);
      addMesh('Mist', quad, soft(false, 'gl_FragColor = vec4(pow(tint, vec3(1.0 / 2.2)), 0.42 * a);'), 1);
      addMesh('Shade', quad, soft(false, 'gl_FragColor = vec4(0.02, 0.012, 0.04, vC.r * smoothstep(0.0, 0.35, a));'), 2);
      addMesh('Halo', quad, soft(true, 'gl_FragColor = vec4(pow(vC, vec3(1.0 / 2.2)), a * a);'), 4);
      makeTie(); makeCord();
      V.loaded = true; S3.ready = true;
    }, e => { console.error('stage', e); notice(true); });
  }

  // ---- 毎コマ動く小物: ドリンク・骨ボード・灯り・光の輪 ----
  const LIVE = ['Ring', 'Drink', 'Spark', 'Board', 'LanternFire', 'Halo', 'Shade', 'Mist', 'Beam', 'GhostBoard'];

  // ---- 視点。上に重ねる2Dの絵（js/game/view.js の X, Y）と1ピクセルもずれないように、行列を直接作る ----
  const dir = new T.Vector3(), eye = new T.Vector3(), zero = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  function aim(cam, ox, oy, w, h) {
    dir.set(-V.P.SH / V.P.S, -V.P.D / V.P.VY, -1).normalize();   // 視線の向き
    V.camera.matrix.lookAt(zero, dir, up);
    V.camera.matrixWorldNeedsUpdate = true;
    eye.set(cam + w / V.P.S / 2, 0, -2);
    const n = 1 / 40;
    M.set(
      2 * V.P.S / w, 0, -2 * V.P.SH / w, 2 * (ox - cam * V.P.S) / w - 1,
      0, 2 * V.P.VY / h, -2 * V.P.D / h, 1 - 2 * oy / h,
      dir.x * n, dir.y * n, dir.z * n, -dir.dot(eye) * n,
      0, 0, 0, 1);
    V.camera.projectionMatrix.multiplyMatrices(M, V.camera.matrix);
    V.camera.projectionMatrixInverse.copy(V.camera.projectionMatrix).invert();
  }

  const SKY_MARGIN = 125;   // 高く跳んで景色が下がる分と、画面の揺れの分 (px)
  function resize(w, h, scale, cssW, cssH, floorY) {
    V.W = w; V.H = h; V.fy = floorY; V.winA = NaN;
    // 見えない所は描かない: 空は地平線のすぐ下まで、3Dは画面下の帯に隠れる手前まで
    const { width, height } = document.getElementById('c'), k = height / h, part = y => Math.min(height, Math.ceil(y * k));
    const skyH = part(floorY - 4 * V.P.D + SKY_MARGIN), glH = part(floorY + 2);
    for (const [c, ch] of [[skyCv, skyH], [glCv, glH]]) { c.style.width = cssW + 'px'; c.style.height = cssH * ch / height + 'px'; }
    skyCv.width = width; skyCv.height = skyH;
    V.viewH = glH / k; V.pxW = width; V.pxH = glH;
    if (!V.renderer) return;
    V.renderer.setSize(Math.round(width * S3.quality), Math.round(glH * S3.quality), false);
    const sc = V.moon.shadow.camera, half = V.W / V.P.S / 2 + 4;
    sc.left = -half; sc.right = half; sc.top = 4; sc.bottom = -4; sc.near = 0.5; sc.far = 20; sc.updateProjectionMatrix();
    if (V.loaded) layScenery();
  }

  // 最初の1回だけ全部の部品を（大きさ0で）描き、材質の準備を済ませる。途中で何かが初めて出たときに止まらない
  let warmed = false;
  function warm() {
    warmed = true; V.winA = NaN;
    for (const q of Object.values(kits)) for (const m of q.list) { m.visible = true; m.count = 1; m.instanceMatrix.array.fill(0); m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.needsUpdate = true; }
    for (const r of Object.values(rigs)) r.begin();
    V.renderer.render(V.scene, V.camera);
    layScenery();
  }

  // ---- 1コマ描く ----
  let moving = false;
  const calmHemi = C3('#B9A8F0'), hotHemi = C3('#FF9AA8'), mistA = C3('#4A3D78'), mistB = C3('#7A2440');
  for (const l of LAYERS) { l.a = C3(l.cool); l.b = C3(l.hot); }
  // o: js/draw3d/scene.js の scene3d() が作る、このコマの様子
  // ms: 前のコマからの実時間（ミリ秒）
  function draw(o, ms) {
    if (watchSpeed(ms)) V.renderer.setSize(Math.round(V.pxW * S3.quality), Math.round(V.pxH * S3.quality), false);
    if (!warmed) warm();
    const t = o.calm ? 0 : o.clock;
    time.value = t % 1000;
    const a = Math.floor(o.cam) - 3, b = Math.ceil(o.cam + V.W / V.P.S) + 2, moved = a !== V.winA || b !== V.winB || o.stage !== V.stage;
    if (moved) {
      V.winA = a; V.winB = b; V.stage = o.stage; layGround();
      V.moon.target.position.set(a + (b - a) / 2, 0, -2);
      V.moon.position.copy(V.moon.target.position).add(eye.set(3.2, 8, -4));
    }
    if (track(o, o.clock) || moved || moving) moving = layHurdles(o.clock, o.calm);

    clear(LIVE); layItems(o, t, a, b); layHeroes(o, t); layMist(o, t); flush(LIVE);
    for (const l of LAYERS) {
      l.haze.value.lerpColors(l.a, l.b, o.vivid);
      const x = o.cam - o.cam * l.par % l.per;
      for (const [n] of l.list) kits[n].list.forEach(m => { m.position.x = x; m.updateMatrix(); });
    }
    mistC.value.lerpColors(mistA, mistB, o.vivid);
    V.hemi.color.lerpColors(calmHemi, hotHemi, o.vivid);
    aim(o.cam, o.sx, V.fy + o.oy + o.sy, V.W, V.viewH);
    V.renderer.render(V.scene, V.camera);
  }

  // ---- マップの主人公。コースは描かず、1人ずつ gl の左上から横に並べて描く。ゲーム側はそこから2Dのマップへ写し取る ----
  const BOX = { W: 136, H: 152, FOOT: 134 };   // 1人分の枠と、枠の上から足元まで (px。主人公はコースと同じ大きさ)
  // list: js/draw2d/map.js の shoot() か、導入の js/draw2d/intro.js の sleeper() が作る。scale: 枠の1pxを何画素で描くか。返り値の w, h は、1人分の画素数
  function portraits(list, scale, t, dt) {
    const r = V.renderer, k = Math.min(scale * S3.quality, glCv.width / list.length / BOX.W, glCv.height / BOX.H), w = Math.floor(BOX.W * k), h = Math.floor(BOX.H * k);
    aim(0, BOX.W / 2 - 2 * V.P.SH, BOX.FOOT + 2 * V.P.D, BOX.W, BOX.H);
    r.clear(); V.camera.layers.set(1); r.setScissorTest(true);
    list.forEach((p, i) => {
      layPortrait(p, t, dt);
      r.setViewport(i * w, glCv.height - h, w, h); r.setScissor(i * w, glCv.height - h, w, h);
      r.render(V.scene, V.camera);
    });
    V.camera.layers.set(0); r.setScissorTest(false); r.setViewport(0, 0, glCv.width, glCv.height);
    return { cv: glCv, w, h, BOX };
  }

  Object.assign(S3, { setup, resize, draw, portraits });
})(window.STAGE3D);
