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

  // ---- 主人公：かっこ悪い完全防備の脱出者（ヘルメット・ひざ/ひじサポーター・ゴーグル） ----
  // pose: run air glide skate stun fall idle set win lose。ph は走りの位相（stun のときは転倒の進み具合 0〜1）
  // 姿勢の計算（手足の角度・傾き・腰の高さ・伸縮）。js/draw2d/figure.js と js/draw3d/hero.js が同じものを使う
  function bodyPose(pose, ph, speed, vy, opts) {
    const ghost = !!opts.ghost, swing = opts.swing || 0;
    const wt = opts.winT === undefined ? 1 : opts.winT;

    const u = clamp(speed / 10, 0, 1.5);
    let lean = 0.08 + 0.16 * u, hipY = 30, jumpOff = 0, skateC = -1, flexF = 0, spin = 0, hop = 0, splay = 0, legs, arms;
    const sw = 0.38 + 0.55 * Math.min(u, 1.1);
    const leg = q => { const a = Math.sin(q) * sw + 0.08; return [a, a - 0.32 - Math.max(0, Math.cos(q)) * 1.45 * Math.min(1, u + 0.2)]; };
    // かっこ悪いドタバタ腕振り（肘を曲げてバタバタ走る）
    const arm = q => { const a = -Math.sin(q) * sw * 1.05; return [a, a + 1.75]; };

    if (pose === 'run') {
      legs = [leg(ph), leg(ph + Math.PI)];
      arms = [arm(ph), arm(ph + Math.PI)];
      hipY += Math.abs(Math.cos(ph)) * 3.5;
      if (swing > 0) {
        // 帯電突破時の必死なドタバタ腕振り回し（プロテクタータックル）
        const fl = (1 - clamp(swing / C.SWING_DUR, 0, 1)) * Math.PI * 3;
        arms = [[fl, fl + 0.4], [-fl + 1.4, -fl + 1.8]];
      }
    } else if (pose === 'stun') {
      ({ lean, legs, arms, spin, hop, splay } = tumble(ph));
    } else if (pose === 'glide') {
      // 必死に両腕をバタバタさせて空中で踏ん張るかっこ悪い滑空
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
      lean = lerp(0.14, 0.04, d);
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
      // ゴール後：かっこ悪く上腕二頭筋をアピール！（ダブルバイセップスでギュッギュッと力こぶ自慢＆プルプル震える）
      const wEff = Math.max(0, wt - 0.09);
      const f = ghost ? 0.8 : Math.pow((1 - Math.cos(wEff * 5.2)) * 0.5, 1.4);   // 0=緩め、1=全力ギュッ！
      flexF = f;
      const trem = ghost ? 0 : Math.sin(G.clock * 48) * 0.048 * f;
      // ださく仁王立ち＆腰を少し落として胸を反らす
      legs = [[0.46 + f * 0.06, 0.24], [-0.46 - f * 0.06, -0.24]];
      // 両肘を左右に張り、前腕を頭側へギュッと曲げるダブルバイセップス！
      arms = [
        [1.62 + f * 0.22 + trem, -2.42 - f * 0.42 + trem],
        [-1.62 - f * 0.22 - trem, 2.42 + f * 0.42 - trem],
      ];
      lean = -0.14 - f * 0.14;
      hipY = 29.5 - f * 2.0;
    } else if (pose === 'lose') {
      legs = [[0.32, -0.2], [-0.08, -0.3]];
      arms = [[0.45, 0.15], [0.3, 0.08]];
      lean = 0.65; hipY = 29;
    } else if (pose === 'set') {
      // 3, 2, 1 スタンディングスタート！（直立寄りでぎこちなく構えてプルプル震える）
      const pulse = Math.sin(G.clock * 28) * (G.countNum === 1 ? 0.035 : 0.015);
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
      // スタート前のぎこちないラジオ体操風・準備体操アニメ（4種目ループ）
      const cyc = G.clock % 7.6;
      if (cyc < 2.2) {
        const q = (1 - Math.cos(cyc / 2.2 * Math.PI * 4)) * 0.5;
        legs = [[0.34 + q * 0.68, -0.1 - q * 0.9], [-0.28 - q * 0.5, -0.1 - q * 0.82]];
        arms = [[0.45 + q * 0.5, 0.85 + q * 0.15], [-0.35 - q * 0.2, 0.25]];
        lean = 0.14 + q * 0.36;
        hipY = 30.5 - q * 9;
      } else if (cyc < 4.4) {
        const t = (cyc - 2.2) / 2.2, a = t * Math.PI * 4;
        const stretch = Math.sin(t * Math.PI * 2);
        legs = [[0.3, 0.16], [-0.3, -0.16]];
        arms = [[a, a + 0.3], [-a + 1.0, -a + 1.3]];
        lean = 0.04 + stretch * 0.32;
        hipY = 31;
      } else if (cyc < 6.2) {
        const t = (cyc - 4.4) / 1.8;
        const b = Math.abs(Math.sin(t * Math.PI * 3));
        legs = [[0.88 + b * 0.14, -0.16 - b * 0.22], [-0.68 - b * 0.1, -0.78 - b * 0.08]];
        arms = [[0.5 + b * 0.18, 0.9], [-0.25, 0.45]];
        lean = 0.42 + b * 0.18;
        hipY = 25.5 - b * 2.8;
      } else {
        const t = (cyc - 6.2) / 1.4;
        const b = Math.abs(Math.sin(t * Math.PI * 3));
        jumpOff = b * 13;
        legs = [[0.28 + b * 0.24, -0.12 - b * 0.32], [-0.24 - b * 0.2, -0.22 - b * 0.32]];
        arms = [[0.75 + Math.sin(t * 26) * 0.45, 1.7 + Math.cos(t * 26) * 0.35], [-0.75 - Math.sin(t * 26) * 0.45, -1.5]];
        lean = 0.06;
        hipY = 30.5;
      }
    } else {
      legs = [[1.5, 0], [0.7, -0.9]];
      arms = [[2.4, 2.8], [-2, -1.6]];
      lean = 0.2;
    }

    // ---- 主人公専用：ポーズ間の滑らかな切り替わり補間＋短い予備動作＆伸縮 ----
    let scX = 1, scY = 1, visY = 0, bank = 0;
    if (opts.heroAnim && G.anim) {
      const rdt = opts.rdt || 0;
      if (G.act.type) { G.act.t += rdt; if (G.act.t >= G.act.dur) G.act.type = ''; }
      // 骨格ポーズの高速補間（操作を妨げない ~0.06s のキレのある切り替わり）
      const rate = !G.anim.init || rdt <= 0 ? 1 : (1 - Math.exp(-rdt * 32));
      G.anim.init = true;
      G.anim.lean = lerp(G.anim.lean, lean, rate);
      G.anim.hipY = lerp(G.anim.hipY, hipY, rate);
      for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) {
        G.anim.legs[k][j] = lerp(G.anim.legs[k][j], legs[k][j], rate);
        G.anim.arms[k][j] = lerp(G.anim.arms[k][j], arms[k][j], rate);
      }
      G.anim.zTilt = lerp(G.anim.zTilt, G.zMove, 1 - Math.exp(-rdt * 18));
      lean = G.anim.lean; hipY = G.anim.hipY;
      legs = [[G.anim.legs[0][0], G.anim.legs[0][1]], [G.anim.legs[1][0], G.anim.legs[1][1]]];
      arms = [[G.anim.arms[0][0], G.anim.arms[0][1]], [G.anim.arms[1][0], G.anim.arms[1][1]]];
      bank = G.anim.zTilt * 0.08;

      // スケボー上の膝クッションに連動する弾力スカッシュ＆ストレッチ（60%振幅）
      if (skateC >= 0) {
        const k = skateC - 0.5;
        scX = 1 + k * 0.13;
        scY = 1 - k * 0.12;
      }
      // ゴール後の上腕二頭筋アピール：力むたびに横へムキッと膨らむ
      if (pose === 'win' && !G.act.type) {
        scX = 1 + flexF * 0.09;
        scY = 1 - flexF * 0.06;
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
    return { lean, hipY, legs, arms, jumpOff, flexF, skateC, spin, hop, splay, scX, scY, visY, bank, tilt: opts.heroAnim && G.anim ? G.anim.zTilt : 0 };
  }

  Object.assign(RUN, { bodyPose, SLAM });
})(window.RUN);
