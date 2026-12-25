// 材質（シェーダー）。どの部品がどの材質かは matFor
(function (S3) {
  'use strict';
  const T = window.THREE;
  const { time, mistC, portalC, heroRim, heroLens, heroScale, ghostC, soulOn, layerOf, SOUL } = S3;

  // ---- 材質 ----
  const vert = move => `
    varying vec3 vC; varying vec3 vW; varying vec2 vU; uniform float t;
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
    vertexColors: true, side: T.DoubleSide, uniforms: { t: time, flow: { value: flow } }, vertexShader: vert(move),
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
    uniforms: { t: time, tint: mistC }, vertexShader: vert(), transparent: true, depthWrite: false,
    ...(add ? { blending: T.AdditiveBlending } : {}),
    fragmentShader: `varying vec3 vC; varying vec2 vU; uniform vec3 tint;
      void main() { float a = max(0.0, 1.0 - length(vU * 2.0 - 1.0)); ${out} }`,
  });
  // 血の沼。波線は1マスに3本
  const liquid = () => new T.ShaderMaterial({
    uniforms: { t: time }, vertexShader: vert(),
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
    side: T.DoubleSide, uniforms: { t: time, tint: portalC }, vertexShader: vert('vU = position.xy;'),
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
  // 主人公とゴーストの体。部品を1つのメッシュにまとめてあり、頂点の bone が何番の行列（bones）で動くかを表す
  const BONES = 18;   // 行列の数
  const boneHead = `attribute float bone; uniform mat4 bones[${BONES}];`;
  const boned = (bones, vertex, rest) => new T.ShaderMaterial({
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', ...rest, uniforms: { bones, ...rest.uniforms },
    vertexShader: `${boneHead} ${vertex.replace('POSE', 'viewMatrix * modelMatrix * bones[int(bone + 0.5)]')}`,
  });
  // 主人公と骨ボードの陰影。明るさの調整はここ。向きは x = 進む向き、y = 上、z = 手前
  const HERO_LIGHT = `
    const vec3 KEY = vec3(0.70, 0.61, 0.37), KEY_C = vec3(1.42, 1.28, 1.06);        // 主な光（右の上、少し手前）
    const vec3 MOON = vec3(0.45, 0.62, -0.64), MOON_C = vec3(0.62, 0.74, 1.15);     // 月の逆光（右奥の上）。輪郭を床から浮かせる
    const vec3 SKY_C = vec3(0.25, 0.25, 0.44), GROUND_C = vec3(0.11, 0.07, 0.14);   // 影の側に回り込む光: 空と床
    const vec3 EYE = vec3(0.14, 0.41, 0.90);                                        // 見ている側`;
  // 色の4つ目はツヤ。1 は光るガラス（ゴーグルのレンズ、骨ボードの車輪と瞳）の印で、lens の色が self の強さで光る。rim は輪郭の光
  const litMat = (uniforms, self, head, place, twoSided) => new T.ShaderMaterial({
    vertexColors: true, side: twoSided ? T.DoubleSide : T.FrontSide, uniforms,
    vertexShader: `
      ${head} varying vec3 vN; varying vec4 vC;
      void main() {
        vC = color;
        ${place}
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 vN; varying vec4 vC; uniform vec3 rim, lens; ${HERO_LIGHT}
      void main() {
        vec3 n = normalize(vN); ${twoSided ? 'if (dot(n, EYE) < 0.0) n = -n;' : ''}
        float gloss = vC.a, glass = step(0.97, gloss), edge = pow(1.0 - max(dot(n, EYE), 0.0), 2.4);
        vec3 base = mix(vC.rgb, lens * 0.7, glass);
        vec3 wrap = vec3(0.24, 0.13, 0.10);   // 明暗の境目に赤みを残し、肌を柔らかく見せる
        vec3 lit = clamp((dot(n, KEY) + wrap) / (1.0 + wrap), 0.0, 1.0);
        vec3 c = base * (mix(GROUND_C, SKY_C, n.y * 0.5 + 0.5) + KEY_C * lit + glass * ${self.toFixed(2)});
        float shine = pow(max(dot(n, normalize(KEY + EYE)), 0.0), mix(10.0, 75.0, gloss));
        c += KEY_C * shine * gloss * gloss * 1.5 + SKY_C * edge * gloss * 0.8;
        c += MOON_C * edge * smoothstep(-0.25, 0.6, dot(n, MOON)) * 0.75 + rim * edge;
        gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
      }`,
  });
  // 魂の陰影。自分でも光るので影の側も暗くしすぎず、深い青緑に落として丸みを見せる
  const SOUL_LIGHT = `${HERO_LIGHT}
    vec3 soulShade(vec3 n, vec3 base, float gloss) {
      float lit = smoothstep(-0.05, 1.0, dot(n, KEY)), edge = pow(1.0 - max(dot(n, EYE), 0.0), 2.6);
      vec3 c = base * mix(vec3(0.07, 0.24, 0.34), vec3(1.35), lit);
      return c + vec3(0.16, 0.85, 0.85) * edge * 0.55 + vec3(0.9) * pow(max(dot(n, normalize(KEY + EYE)), 0.0), 42.0) * gloss;
    }`;
  const soulMat = place => new T.ShaderMaterial({
    vertexColors: true,
    vertexShader: `varying vec3 vN; varying vec4 vC; void main() { vC = color; ${place} gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 vN; varying vec4 vC; ${SOUL_LIGHT} void main() { gl_FragColor = vec4(pow(soulShade(normalize(vN), vC.rgb, vC.a), vec3(1.0 / 2.2)), 1.0); }`,
  });
  const heroUni = { rim: heroRim, lens: heroLens, scale: heroScale };
  const heroMat = bones => litMat({ ...heroUni, bones }, 0.35, boneHead + 'uniform vec3 scale;', 'mat4 b = bones[int(bone + 0.5)]; vN = mat3(b) * normal / scale; vec4 p = b * vec4(position, 1.0);');
  const towelMat = () => litMat(heroUni, 0, '', 'vN = normal; vec4 p = vec4(position, 1.0);', true);
  const boardMat = () => litMat({ rim: { value: SOUL.clone().multiplyScalar(0.1) }, lens: { value: SOUL } }, 0.75, '', 'vN = mat3(instanceMatrix) * normal; vec4 p = instanceMatrix * vec4(position, 1.0);');
  const heroShadowMat = bones => boned(bones, 'void main() { gl_Position = projectionMatrix * POSE * vec4(position, 1.0); }', {});
  // 自己ベストのゴーストと、時間切れで抜けた魂の体。soulOn = 1 のときは魂で、陰影のついた立体にする
  // ゴースト。先に奥行きだけを描き、手前の面だけを半透明で重ねる（手足が透けて濁らない）
  // bones を渡すと体用、渡さないと骨ボード用
  const GHOST = 'varying vec3 vP; void main() { vec4 v = POSE * vec4(position, 1.0); vP = v.xyz; gl_Position = projectionMatrix * v; }';
  const GHOST_BODY = 'uniform vec3 scale; varying vec3 vN; varying vec4 vC; ' + GHOST.replace('void main() {', 'void main() { vC = color; vN = mat3(bones[int(bone + 0.5)]) * normal / scale;');
  const ghostMat = (solid, bones) => (bones ? boned.bind(null, bones, GHOST_BODY) : o => new T.ShaderMaterial({ ...o, vertexShader: GHOST.replace('POSE', 'viewMatrix * modelMatrix * instanceMatrix') }))({
    uniforms: bones ? { tint: ghostC, soulOn, scale: heroScale } : { tint: ghostC }, transparent: !solid, colorWrite: !solid, vertexColors: !!bones,
    fragmentShader: `varying vec3 vP; uniform vec3 tint; ${bones ? 'uniform float soulOn; varying vec3 vN; varying vec4 vC;' + SOUL_LIGHT : ''}
      void main() { vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); float e = 1.0 - abs(n.z);
        gl_FragColor = vec4(pow(tint, vec3(1.0 / 2.2)) * (0.62 + 0.6 * e), 0.42 + 0.4 * e);
        ${bones ? `if (soulOn > 0.5) {
          vec3 m = normalize(vN); float l = dot(vC.rgb, vec3(0.3, 0.6, 0.1));   // 服や髪の明るさの差だけを残し、全身を魂の色にする
          gl_FragColor = vec4(pow(soulShade(m, tint * mix(0.35, 1.2, sqrt(l)), 0.5 * vC.a), vec3(1.0 / 2.2)), 0.93);
        }` : ''} }`,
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
    if (name === 'Board') return boardMat();
    if (name === 'Soul') return soulMat('vN = mat3(instanceMatrix) * normal; vec4 p = instanceMatrix * vec4(position, 1.0);');
    if (kind === 'liquid') return liquid();
    if (kind === 'portal') return portal();
    if (kind === 'glow') return glow(name === 'Boost' ? 1 : 0, name === 'LanternFire' ? 'p.x += sin(t * 9.0 + p.y * 9.0) * 0.12 * max(0.0, p.y - 1.36);' : '');
    if (layerOf[name]) return sceneryMat(layerOf[name]);
    return new T.MeshLambertMaterial({ vertexColors: true });
  }

  Object.assign(S3, { BONES, heroShadowMat, ghostMat, matFor, heroMat, towelMat, soulMat, soft });
})(window.STAGE3D);
