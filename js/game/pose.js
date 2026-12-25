// 姿勢の計算（手足の角度・傾き・腰の高さ・伸縮）。コースの主人公と、マップの小さな絵が同じものを使う
(function (RUN) {
  'use strict';
  const { C } = SIM;
  const G = RUN.G, { clamp, lerp } = RUN;

  // ---- 転倒: 足を取られて前へ宙返り → 背中から落ちて大の字 → 足を振って起き上がり、低い姿勢から走り出す ----
  // 進み具合 k は 0〜1（C.STUN の長さ）。手足は体から見た角度で、[k, 傾き, 前脚2, 後脚2, 前腕2, 後腕2]
  const SLAM = 0.4, WAKE = 0.66;   // 背中が地面に着くとき、起き上がり始めるとき
  const TUMBLE = [
    [0.00, 0.35, -0.7, -1.5, 0.5, -0.4, 1.9, 2.2, -1.4, -1.0],
    [0.16, 0.50, 0.9, -0.7, -0.3, -0.9, 2.9, 3.1, 1.6, 2.2],
    [0.32, 0.00, 0.6, 0.3, -0.4, -0.6, 2.4, 2.6, 0.9, 1.5],
    [SLAM, -0.05, 1.3, 0.9, 0.9, 0.3, 2.4, 2.2, 0.7, 1.0],
    [0.48, 0.00, 0.7, 0.1, 0.4, -0.2, 2.9, 3.0, 0.3, 0.2],
    [0.54, 0.05, 0.15, 0.1, 0.55, -0.5, 2.95, 3.05, 0.15, 0.25],
    [WAKE, 0.05, 0.18, 0.1, 0.6, -0.55, 2.95, 3.05, 0.15, 0.25],
    [0.76, 0.50, 2.0, 0.7, 1.8, 0.4, 1.3, 1.6, 0.9, 1.3],
    [0.88, 0.70, 1.5, -0.7, 0.9, -1.3, 1.2, 1.9, -0.6, 0.4],
    [1.00, 0.50, 1.0, -0.35, -0.3, -1.2, -0.8, 0.9, 0.9, 2.4],
  ];
  const ease = (k, a, b) => { const t = clamp((k - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function tumble(k) {
    let i = 0; while (i < TUMBLE.length - 2 && k > TUMBLE[i + 1][0]) i++;
    const a = TUMBLE[i], b = TUMBLE[i + 1], t = clamp((k - a[0]) / (b[0] - a[0]), 0, 1), v = a.map((x, j) => lerp(x, b[j], t));
    const back = Math.PI * 1.5;   // 前へ 3/4 回ると仰向けになる
    return {
      lean: v[1], legs: [[v[2], v[3]], [v[4], v[5]]], arms: [[v[6], v[7]], [v[8], v[9]]],
      spin: back * Math.min(1, k / SLAM) - 0.28 * ease(k, WAKE, 0.76) + (Math.PI * 0.5 + 0.28) * ease(k, 0.75, 1),
      hop: k < SLAM ? Math.sin(k / SLAM * Math.PI) * 30 : k < 0.54 ? Math.sin((k - SLAM) / (0.54 - SLAM) * Math.PI) * 8 : 0,   // 跳ね上がりと、落ちたあとの弾み
      splay: ease(k, 0.28, SLAM) - ease(k, WAKE, 0.76),   // 大の字の開き具合
    };
  }
  // 転倒中の腰の高さ: 体のいちばん低いところが地面に着く高さ
  function tumbleHip(lean, legs, arms, spin) {
    const c = Math.cos(spin), s = Math.sin(spin), sx = Math.sin(lean) * 25, sy = -Math.cos(lean) * 25;
    let h = 6.5; const low = (x, y, r) => { h = Math.max(h, x * s + y * c + r); };
    low(sx, sy, 6.5); low(sx + Math.sin(lean) * 14 + 2, sy - 13, 11);
    for (const [x, y, l1, l2, r, [a, b]] of [...legs.map(q => [0, 0, 16, 17, 1 + 3 * Math.abs(s), q]), ...arms.map(q => [sx, sy + 3, 13, 12, 3, q])]) {
      const kx = x + Math.sin(a) * l1, ky = y + Math.cos(a) * l1;
      low(kx, ky, 5); low(kx + Math.sin(b) * l2, ky + Math.cos(b) * l2, r);
    }
    return h;
  }

  // ---- もう1人の主人公：やる気のないOL（opts.who = 1）。顔は斜め上を向き、手足は力が抜けて、付け根より遅れてぶらぶら揺れる ----
  // 決めた姿勢だけを返す（ほかはサラリーマンと共通）。open: 手足の開き [上, 下] を [前腕, 後腕, 前脚, 後脚] の順に。roll: 頭の横の傾き
  function limpPose(pose, ph, u, vy, opts) {
    const t = G.clock, sin = Math.sin, up = { nod: -0.5, roll: 0.1 };
    const hang = (a, b, k) => [[a + k, a * 0.7 + k * 1.5], [b - k, b * 0.7 - k * 1.5]];   // ただ垂れた両腕
    if (pose === 'run') {
      if (opts.power) return { nod: -0.15 };   // ドリンクの間は、同じ全力疾走
      const amp = 0.45 + 0.5 * Math.min(u, 1.1);
      const arm = q => { const a = -sin(q) * amp; return [a + 0.05, a - sin(q - 1.3) * amp * 1.25 + 0.1]; };
      const leg = q => { const a = sin(q) * amp * 0.75 + 0.2; return [a, a - 0.25 - Math.max(0, Math.cos(q - 0.7)) * 1.55 * Math.min(1, u + 0.2) + 0.3 * sin(q - 1.4)]; };
      const o = q => [0.42 + 0.32 * sin(q), 0.35 + 0.6 * sin(q - 1.1)], l = q => [0.1 + 0.08 * sin(q), 0.02 - 0.3 * Math.max(0, Math.cos(q - 0.7))];
      return {
        arms: [arm(ph), arm(ph + Math.PI)], legs: [leg(ph), leg(ph + Math.PI)], open: [o(ph * 2), o(ph * 2 + 2), l(ph), l(ph + Math.PI)],
        lean: -0.1 + 0.05 * sin(ph * 2), hipY: 28.5 + Math.abs(Math.cos(ph)) * 3, sway: 0.09 * sin(ph), nod: -0.5 + 0.1 * sin(ph * 2 - 1), roll: 0.24 * sin(ph - 0.8),
      };
    }
    if (pose === 'air') {   // 投げ出された人形のように、手足が浮く
      const d = clamp((-vy + 3) / 6, 0, 1), f = sin(t * 13) * 0.22;
      return { arms: [[lerp(0.5, 2.1, d) + f, lerp(-0.2, 2.8, d) + f * 2], [lerp(-0.5, -1.7, d) - f, lerp(-1.2, -2.6, d) - f * 2]], legs: [[0.55 + f, 0.1 - f], [-0.3 - f, -0.95 + f]], open: [[0.6, 0.8], [0.6, 0.8], [0.15, 0.2], [0.15, 0.2]], lean: -0.05, nod: -0.45, roll: 0.15 };
    }
    if (pose === 'set') { const k = sin(t * 3) * 0.12; return { ...up, legs: [[0.16, -0.02], [-0.12, -0.26]], arms: hang(0.12, 0.05, k), lean: -0.04, hipY: 30, sway: k * 0.3, nod: G.countNum === 1 ? -0.3 : -0.55 }; }
    if (pose === 'idle') {
      const c = t % 10;
      if (c < 4.2) {   // 体をひねって、両腕をぶらぶらさせる
        const k = sin(c / 4.2 * Math.PI * 6), lag = sin(c / 4.2 * Math.PI * 6 - 0.9);
        return { ...up, legs: [[0.12, 0], [-0.1, -0.2]], arms: [[0.55 * k, 0.5 * k + 0.6 * lag], [-0.55 * k, -0.5 * k - 0.6 * lag]], open: [[0.3, 0.45], [0.3, 0.45], [0.05, 0.03], [0.05, 0.03]], lean: -0.06, hipY: 30, sway: 0.04 * k, roll: 0.2 * lag };
      }
      if (c < 7) {   // だんだんのけぞって、空をぼんやり見る
        const k = ease(c, 4.2, 5.6) * (1 - ease(c, 6.5, 7));
        return { nod: -0.5 - 0.15 * k, roll: 0.1 + 0.25 * k, legs: [[0.2 + 0.1 * k, -0.05], [0, -0.3 * k - 0.1]], arms: hang(0.02, -0.05, sin(t * 2) * 0.06), lean: -0.06 - 0.24 * k, hipY: 30, sway: 0.03 * sin(t * 1.5) };
      }
      const k = ease(c, 7.1, 7.9) * (1 - ease(c, 9.2, 9.7)), f = sin(t * 22) * 0.03 * k;   // 大きなのび
      return { ...up, legs: [[0.12, 0], [-0.1, -0.2]], arms: [[lerp(0.05, 2.75, k) + f, lerp(0.1, 3.1, k)], [lerp(-0.05, 2.6, k) - f, lerp(0, 3.0, k)]], open: [[lerp(0.2, -0.35, k), lerp(0.12, 0.1, k)], [lerp(0.2, -0.35, k), lerp(0.12, 0.1, k)], [0.05, 0.03], [0.05, 0.03]], lean: -0.05 - 0.12 * k, hipY: 30, nod: -0.5 - 0.1 * k };
    }
    if (pose === 'win') {   // 上を向いたまま、ときどき片手をひらひらさせる
      const c = Math.max(0, opts.winT || 0) % 4.2, k = opts.ghost ? 0 : ease(c, 0.8, 1.2) - ease(c, 3.2, 3.8), w = sin(t * 9) * 0.45 * k;
      return { ...up, cheer: k, legs: [[0.14, 0], [-0.1, -0.2]], arms: [[lerp(0.05, 2.5, k), lerp(0.1, 2.9, k) + w], [0, 0.08]], open: [[lerp(0.25, -0.65, k), lerp(0.2, -0.3, k)], [0.2, 0.12], [0.06, 0.04], [0.06, 0.04]], lean: -0.08, hipY: 30, roll: 0.18 };
    }
    if (pose === 'lose') return { ...up, legs: [[0.15, -0.25], [-0.05, -0.35]], arms: hang(0.1, 0, sin(t * 2.2) * 0.15), lean: -0.05, hipY: 29 };
    return { nod: pose === 'stun' || pose === 'fall' ? 0 : -0.4 };
  }

  // ---- 主人公：疲れたサラリーマン。ふだんは猫背でよろよろ走り、ドリンクの間（opts.power）だけ背筋が伸びる ----
  // pose: run air glide skate stun fall idle set win lose。ph は走りの位相（stun のときは転倒の進み具合 0〜1）
  // 姿勢の計算（手足の角度・傾き・腰の高さ・伸縮）。js/draw2d/figure.js と js/draw3d/hero.js が同じものを使う
  function bodyPose(pose, ph, speed, vy, opts) {
    const ghost = !!opts.ghost, swing = opts.swing || 0;
    const wt = opts.winT === undefined ? 1 : opts.winT;

    const u = clamp(speed / 10, 0, 1.5);
    let lean = 0.08 + 0.16 * u, hipY = 30, jumpOff = 0, skateC = -1, cheer = 0, nod = 0, sway = 0, spin = 0, hop = 0, splay = 0, legs, arms;
    const sw = 0.38 + 0.55 * Math.min(u, 1.1);
    const leg = q => { const a = Math.sin(q) * sw + 0.08; return [a, a - 0.32 - Math.max(0, Math.cos(q)) * 1.45 * Math.min(1, u + 0.2)]; };

    if (pose === 'run') {
      if (opts.power) {   // 全力疾走: 胸を張り、ひじを曲げて大きく振る
        const arm = q => { const a = -Math.sin(q) * sw * 1.4; return [a, a + 1.9]; };
        legs = [leg(ph), leg(ph + Math.PI)].map(([a, b]) => [a * 1.2 + 0.08, b * 1.1]);
        arms = [arm(ph), arm(ph + Math.PI)];
        hipY += Math.abs(Math.cos(ph)) * 4.5; nod = -0.12;
      } else {   // 猫背で頭を垂れ、腕をだらりと下げて、足を引きずる
        const arm = q => { const a = -Math.sin(q) * sw * 0.6 + 0.3; return [a, a + 0.42 - 0.3 * Math.sin(q - 0.7)]; };
        const drag = q => { const [a, b] = leg(q); return [a * 0.72 + 0.1, lerp(b, a - 0.4, 0.45)]; };
        legs = [drag(ph), drag(ph + Math.PI)];
        arms = [arm(ph), arm(ph + Math.PI)];
        lean += 0.26; hipY += Math.abs(Math.cos(ph)) * 2 - 2.5;
        nod = 0.2 + 0.12 * Math.sin(ph * 2 - 0.8); sway = 0.07 * Math.sin(ph * 0.5);
      }
      if (swing > 0) {
        // 帯電突破時の、カバンを振り回す体当たり
        const fl = (1 - clamp(swing / C.SWING_DUR, 0, 1)) * Math.PI * 3;
        arms = [[fl, fl + 0.4], [-fl + 1.4, -fl + 1.8]];
      }
    } else if (pose === 'stun') {
      ({ lean, legs, arms, spin, hop, splay } = tumble(ph));
    } else if (pose === 'glide') {
      // 必死に両腕をバタバタさせて空中で踏ん張る滑空
      const flap = Math.sin(G.clock * 24) * 0.65;
      legs = [[-0.25 + flap * 0.2, -1.1], [0.25 - flap * 0.2, -0.7]];
      arms = [[1.65 + flap, 2.0 + flap * 1.2], [-1.65 - flap, -2.0 - flap * 1.2]];
      lean = 0.22; hipY = 29;
    } else if (pose === 'air') {
      // 上昇→頂点→下降を滑らかに切り替えるバタ足ジャンプ
      const fl = Math.sin(G.clock * 16) * 0.18;
      const d = clamp((-vy + 3) / 6, 0, 1);
      legs = [[lerp(0.95, 0.7 + fl, d), lerp(-0.55, -0.2, d)], [lerp(-0.45, -0.5 - fl, d), lerp(-1.35, -1.05, d)]];
      arms = [[lerp(2.25, 1.85 + fl, d), lerp(2.65, 2.35, d)], [lerp(-1.95, -1.75 - fl, d), lerp(-2.35, -2.15, d)]];
      lean = lerp(0.14, 0.04, d); nod = opts.power ? 0 : 0.12;
    } else if (pose === 'brake') {
      // ゴール・時間切れ直後の急ブレーキ踏ん張り（次ポーズへの切り替わり）
      legs = [[0.78, 0.45], [-0.45, -0.75]];
      arms = [[1.5, 2.1], [-1.4, -1.9]];
      lean = -0.32; hipY = 26;
    } else if (pose === 'skate') {
      // スケボー上：両足をデッキに接地させ、膝クッションで程よくリズムよく上下バウンド（60%振幅）
      const b = G.clock * 9.5;
      const c = (1 - Math.cos(b)) * 0.5;   // 0=伸び、1=膝クッション沈み
      skateC = c;
      const d = clamp(-vy / 14, -0.25, 0.25);
      // 足先をボード上に保ちつつ、膝クッションで程よく上下
      legs = [
        [lerp(0.42, 1.12, c) - d * 0.15, lerp(0.16, -0.36, c)],
        [lerp(-0.28, 0.38, c), lerp(-0.40, -1.16, c)],
      ];
      // 上下リズムに合わせて両腕もノリノリで連動（60%振幅）
      const wave = Math.sin(b * 0.5) * 0.16;
      arms = [
        [lerp(2.35 + wave, 1.21, c) + d, lerp(2.75 + wave, 2.09, c) + d],
        [lerp(-2.15 + wave, -1.07, c) - d, lerp(-2.55 + wave, -0.51, c) - d],
      ];
      lean = lerp(0.10, 0.38, c);
      hipY = 31.0 - 9.0 * c + Math.sin(c * Math.PI) * 1.5;
    } else if (pose === 'win') {
      // ゴール後：ひざに手をついて息を切らし、ときどき力なく片手を突き上げる
      const c = Math.max(0, wt - 0.09) % 4.2, up = ghost ? 0 : ease(c, 1.9, 2.25) - ease(c, 3.5, 4.0);
      const pant = Math.sin(G.clock * 9) * (1 - up);
      cheer = up;
      legs = [[lerp(0.55, 0.3, up), lerp(-0.4, -0.05, up)], [lerp(0.2, -0.2, up), lerp(-0.7, -0.3, up)]];
      arms = [[lerp(0.5, 2.75 + Math.sin(G.clock * 30) * 0.05, up), lerp(0.1, 3.0, up)], [lerp(0.42, 0.2, up), lerp(0.05, 0.3, up)]];
      lean = lerp(0.82 + pant * 0.07, 0.12, up); nod = lerp(0.1 + pant * 0.06, 0.1, up);
      hipY = lerp(27, 30, up);
    } else if (pose === 'lose') {
      legs = [[0.32, -0.2], [-0.08, -0.3]];
      arms = [[0.45, 0.15], [0.3, 0.08]];
      lean = 0.65; hipY = 29;
    } else if (pose === 'set') {
      // 3, 2, 1 スタンディングスタート（うつむいたまま、だるそうに構えて震える）
      const pulse = Math.sin(G.clock * 28) * (G.countNum === 1 ? 0.035 : 0.015);
      nod = G.countNum >= 3 ? 0.4 : G.countNum === 2 ? 0.25 : 0.05;
      if (G.countNum >= 3) {
        legs = [[0.38, 0.18], [-0.26, -0.38]];
        arms = [[0.45, 1.55], [-0.45, 0.65]];
        lean = 0.1 + pulse; hipY = 31;
      } else if (G.countNum === 2) {
        legs = [[0.52, 0.1], [-0.36, -0.58]];
        arms = [[0.85, 2.15], [-0.78, 0.45]];
        lean = 0.26 + pulse; hipY = 29.5;
      } else {
        legs = [[0.62, 0.02], [-0.42, -0.68]];
        arms = [[1.05, 2.35], [-0.95, 0.35]];
        lean = 0.34 + pulse; hipY = 28.5;
      }
    } else if (pose === 'idle') {
      // スタート前：疲れ切った待ち方を繰り返す。ため息 → ひざに手をついて息切れ → 立ったまま居眠りして、はっと起きる
      const cyc = G.clock % 9.6;
      if (cyc < 3.6) {   // 肩を落とし、大きなため息
        const q = (1 - Math.cos(cyc / 3.6 * Math.PI * 4)) * 0.5, sw2 = Math.sin(G.clock * 1.7) * 0.06;
        legs = [[0.2, -0.02], [-0.08, -0.22]];
        arms = [[0.34 + sw2, 0.3 + sw2], [0.26 - sw2, 0.24 - sw2]];
        lean = 0.42 - q * 0.2; nod = 0.42 - q * 0.3; hipY = 29.5 + q;
      } else if (cyc < 6) {   // ひざに手をついて息切れ
        const b = Math.sin(G.clock * 8);
        legs = [[0.55, -0.4], [0.2, -0.7]];
        arms = [[0.5, 0.1], [0.42, 0.05]];
        lean = 0.84 + b * 0.06; nod = 0.12 + b * 0.05; hipY = 27;
      } else {   // 居眠り
        const t = cyc - 6, k = ease(t, 0.3, 2.7), jerk = ease(t, 2.75, 2.85) - ease(t, 3.1, 3.6);
        legs = [[0.16, 0], [-0.1, -0.2]];
        arms = [[0.12 + k * 0.35 + jerk * 0.7, 0.15 + k * 0.3 + jerk * 1.3], [0.08 + k * 0.3 - jerk * 0.8, 0.12 + k * 0.28]];
        const down = k * (1 - ease(t, 2.75, 2.85));
        lean = 0.14 + down * 0.42 - jerk * 0.2; nod = 0.12 + down * 0.6 - jerk * 0.3; sway = Math.sin(t * 2.2) * 0.05 * k; hipY = 30;
        jumpOff = jerk * 3;
      }
    } else {
      legs = [[1.5, 0], [0.7, -0.9]];
      arms = [[2.4, 2.8], [-2, -1.6]];
      lean = 0.2;
    }

    let open = null, roll = 0;
    if (opts.who) ({ lean, hipY, legs, arms, cheer, nod, sway, open, roll } = { lean, hipY, legs, arms, cheer, nod, sway, open, roll, ...limpPose(pose, ph, u, vy, opts) });

    // ---- 主人公専用：ポーズ間の滑らかな切り替わり補間＋短い予備動作＆伸縮 ----
    let scX = 1, scY = 1, visY = 0, bank = 0;
    if (opts.heroAnim && G.anim) {
      const rdt = opts.rdt || 0;
      if (G.act.type) { G.act.t += rdt; if (G.act.t >= G.act.dur) G.act.type = ''; }
      // 骨格ポーズの高速補間（操作を妨げない ~0.06s のキレのある切り替わり）
      const rate = !G.anim.init || rdt <= 0 ? 1 : (1 - Math.exp(-rdt * 32));
      G.anim.init = true;
      G.anim.lean = lerp(G.anim.lean, lean, rate);
      G.anim.nod = lerp(G.anim.nod, nod, rate); nod = G.anim.nod;
      G.anim.hipY = lerp(G.anim.hipY, hipY, rate);
      for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) {
        G.anim.legs[k][j] = lerp(G.anim.legs[k][j], legs[k][j], rate);
        G.anim.arms[k][j] = lerp(G.anim.arms[k][j], arms[k][j], rate);
      }
      G.anim.zTilt = lerp(G.anim.zTilt, G.zMove, 1 - Math.exp(-rdt * 18));
      lean = G.anim.lean; hipY = G.anim.hipY;
      legs = [[G.anim.legs[0][0], G.anim.legs[0][1]], [G.anim.legs[1][0], G.anim.legs[1][1]]];
      arms = [[G.anim.arms[0][0], G.anim.arms[0][1]], [G.anim.arms[1][0], G.anim.arms[1][1]]];
      bank = G.anim.zTilt * 0.08 + sway;

      // スケボー上の膝クッションに連動する弾力スカッシュ＆ストレッチ（60%振幅）
      if (skateC >= 0) {
        const k = skateC - 0.5;
        scX = 1 + k * 0.13;
        scY = 1 - k * 0.12;
      }

      // 各アクションの短い予備動作（沈み・溜め）＆切り替わり伸縮（スカッシュ＆ストレッチ）
      if (G.act.type) {
        const at = G.act.t, ad = G.act.dur;
        if (G.act.type === 'jump' || G.act.type === 'hop' || G.act.type === 'pad') {
          const ant = G.act.type === 'pad' ? 0.065 : 0.058;
          if (at < ant) {
            // 短い予備動作：膝をグッと沈み込ませて腕を引く（接地感を保ちつつ溜める）
            const e = Math.sin(at / ant * Math.PI);
            const k0 = G.act.type === 'pad' ? 1.2 : 1.0;
            hipY -= 8.5 * e * k0; lean += 0.16 * e;
            arms[0][0] -= 0.75 * e; arms[1][0] -= 0.65 * e;
            scX = 1 + 0.22 * e * k0; scY = 1 - 0.20 * e * k0;
            visY = 9 * e * k0;
          } else {
            // 飛び出しの伸び
            const e = Math.sin(clamp((at - ant) / (ad - ant), 0, 1) * Math.PI);
            scX = 1 - 0.15 * e; scY = 1 + 0.19 * e;
          }
        } else if (G.act.type === 'land') {
          // 着地クッション → 次の走り・ホップへ弾んで切り替わる
          const e = Math.sin(clamp(at / ad, 0, 1) * Math.PI);
          hipY -= 7.5 * e; lean += 0.14 * e;
          arms[0][0] += 0.35 * e; arms[1][0] -= 0.35 * e;
          scX = 1 + 0.21 * e; scY = 1 - 0.19 * e;
        } else if (G.act.type === 'glideIn') {
          // 滑空の予備動作（一瞬すくめてからバタバタ開く）
          const ant = 0.055;
          if (at < ant) {
            const e = Math.sin(at / ant * Math.PI);
            arms[0][0] *= (1 - 0.55 * e); arms[1][0] *= (1 - 0.55 * e);
            scX = 1 - 0.13 * e; scY = 1 + 0.13 * e;
          } else {
            const e = Math.sin(clamp((at - ant) / (ad - ant), 0, 1) * Math.PI);
            scX = 1 + 0.15 * e; scY = 1 - 0.09 * e;
          }
        } else if (G.act.type === 'glideOut') {
          // 滑空解除→下降への切り替わり
          const e = Math.sin(clamp(at / ad, 0, 1) * Math.PI);
          scX = 1 - 0.11 * e; scY = 1 + 0.12 * e;
        } else if (G.act.type === 'board') {
          // 骨ボード乗り込み：グッと沈んで「へいへーい♪」へポップイン！
          const ant = 0.055;
          if (at < ant) {
            const e = Math.sin(at / ant * Math.PI);
            hipY -= 6.5 * e; scX = 1 + 0.18 * e; scY = 1 - 0.16 * e;
          } else {
            const e = Math.sin(clamp((at - ant) / (ad - ant), 0, 1) * Math.PI);
            scX = 1 - 0.10 * e; scY = 1 + 0.14 * e;
          }
        } else if (G.act.type === 'start') {
          // スタンディングスタートからの蹴り出し沈み→前傾ダッシュ
          const ant = 0.055;
          if (at < ant) {
            const e = Math.sin(at / ant * Math.PI);
            hipY -= 6 * e; scX = 1 + 0.17 * e; scY = 1 - 0.16 * e;
          } else {
            const e = Math.sin(clamp((at - ant) / (ad - ant), 0, 1) * Math.PI);
            lean += 0.24 * e; scX = 1 + 0.12 * e; scY = 1 - 0.09 * e;
          }
        } else if (G.act.type === 'reap') {
          // 障害物突破タックルの溜め→突撃フォロースルー
          const ant = 0.055;
          if (at < ant) {
            const e = Math.sin(at / ant * Math.PI);
            lean -= 0.22 * e; scX = 1 - 0.14 * e; scY = 1 + 0.13 * e;
          } else {
            const e = Math.sin(clamp((at - ant) / (ad - ant), 0, 1) * Math.PI);
            lean += 0.30 * e; scX = 1 + 0.20 * e; scY = 1 - 0.14 * e;
          }
        } else if (G.act.type === 'winIn') {
          // ゴール停止→歓喜ジャンプ直前の短い予備しゃがみ
          const e = Math.sin(clamp(at / ad, 0, 1) * Math.PI);
          hipY -= 8.5 * e; scX = 1 + 0.22 * e; scY = 1 - 0.20 * e;
        } else if (G.act.type === 'hit') {
          const e = Math.sin(clamp(at / ad, 0, 1) * Math.PI);
          scX = 1 - 0.18 * e; scY = 1 + 0.18 * e;
        } else if (G.act.type === 'slam') {
          // 背中から落ちて、べちゃっとつぶれる
          const e = Math.sin(clamp(at / ad, 0, 1) * Math.PI);
          scX = 1 + 0.20 * e; scY = 1 - 0.30 * e;
        } else if (G.act.type === 'getup') {
          // 起き上がった低い姿勢のまま、前のめりに走り出す
          const e = 1 - clamp(at / ad, 0, 1);
          lean += 0.4 * e; hipY -= 4 * e * (1 - e) * 2;
        }
      }
      G.anim.sx = lerp(G.anim.sx, scX, 1 - Math.exp(-rdt * 36));
      G.anim.sy = lerp(G.anim.sy, scY, 1 - Math.exp(-rdt * 36));
      scX = G.anim.sx; scY = G.anim.sy;
    }
    if (pose === 'stun') {
      hipY = tumbleHip(lean, legs, arms, spin) + hop;
      if (opts.heroAnim && G.anim) G.anim.hipY = hipY;   // 走り出しは、起き上がった高さから続ける
    }
    return { lean, hipY, legs, arms, jumpOff, cheer, nod, open, roll, skateC, spin, hop, splay, scX, scY, visY, bank, tilt: opts.heroAnim && G.anim ? G.anim.zTilt : 0 };
  }

  Object.assign(RUN, { bodyPose, SLAM });
})(window.RUN);
