// 残り時間・地図・操作説明・結果などの画面表示
(function (RUN) {
  'use strict';
  const { C, course } = SIM;
  const G = RUN.G, V = RUN.V, {
    COL, clamp, lerp, FONT, D, calm, COUNT_STEP, BTN, g, line, disc, poly, rr, ghostAt, trainClock, isFrozen, trainPos, remTime,
    stick, taps, trainIcon, keycap, arrow, jumpArc, jumpKey, finger, retryIcon, crown, gear, digits, gain, gainCol, SPLIT_SHOW, doomed, X, Y, drawSpoils, portrait, drawMenu,
  } = RUN;

  function drawMap() {
    const y = V.fy + Math.min(56, (V.H - V.fy) * 0.46), x0 = 50, x1 = V.W - 50, at = x => lerp(x0, x1, clamp(x / course.length, 0, 1));
    line('#3B3052', 7, [[x0, y], [x1, y]]);
    line(COL.bone, 7, [[x0, y], [at(G.s.x), y]]);
    // 結果では、走り終えた区間を自己ベストとの勝ち負けで塗り分け、差を出す
    if (G.gains && (G.mode === 'goal' || G.mode === 'fail')) {
      const ends = [0].concat(course.stations, course.length), q = clamp(V.u, 1, 1.5);
      G.gains.forEach((d, k) => {
        line(gainCol(d), 7, [[at(ends[k]), y], [at(ends[k + 1]), y]]);
        gain(d, (at(ends[k]) + at(ends[k + 1])) / 2, y - 11 - 6 * q, 19 * q);
      });
    }
    course.stations.concat(course.length).forEach((x, i) => {
      const R = i === course.stations.length ? 12 : 8, px = at(x);
      disc(COL.bone, px, y, R); disc(G.s.x >= x ? COL.soul : COL.band, px, y, R - 3.5);
    });
    const tx = at(trainPos(trainClock()));
    trainIcon(tx, y + 22);
    if (isFrozen()) {
      g.strokeStyle = COL.soul; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(tx, y + 21, 22, 13, 0, 0, 7); g.stroke();
    }
    const gh = ghostAt(); if (gh) { disc('#7CEBF2', at(gh[0]), y, 7); }
    disc(COL.bone, at(G.s.x), y, 11); disc(G.s.reap > 0 ? COL.soul : COL.blood, at(G.s.x), y, 8);
  }

  function drawUI() {
    const top = V.fy - 4 * D, beat = Math.floor(G.clock * 2) % 2 === 0;
    const cx = G.mode === 'goal' || G.mode === 'fail' ? V.W - 180 : V.W / 2;

    // ---- 死神が近いほど、左の端が死神の色に染まる ----
    if (G.mode === 'run' && !isFrozen()) {
      const a = clamp(1 - remTime() / C.PACE / 2.5, 0, 1) * 0.6, w = V.W * 0.3;
      if (a > 0.01) {
        const c = g.createLinearGradient(0, 0, w, 0); c.addColorStop(0, COL.tiers[G.tier]); c.addColorStop(1, COL.tiers[G.tier] + '00');
        g.globalAlpha = a * (calm.matches ? 0.85 : 0.8 + 0.2 * Math.sin(G.clock * 7)); g.fillStyle = c; g.fillRect(0, 0, w, V.fy); g.globalAlpha = 1;
      }
    }

    // ---- 上部中央：死神との差（秒）。追いつかれたら、刈られるまでの残り ----
    if (G.mode !== 'fail') {
      const rem = doomed() ? G.reaper.left : remTime(), frozen = isFrozen(), urgent = !frozen && G.mode === 'run' && (doomed() || rem < 1.2 * C.PACE);
      const q = G.touch ? clamp(V.u * 0.85, 0.9, 1.35) : 1;
      const bw = 178, bh = 46, by = 32 * q;
      g.save(); g.translate(V.W / 2, by); g.scale(q, q);
      const borderC = frozen ? COL.soul : urgent ? COL.blood : COL.bandEdge;
      if (frozen || G.freezeFlash > 0.05) {
        g.globalAlpha = 0.25 + G.freezeFlash * 0.35;
        rr(COL.soul, -bw / 2 - 7, -bh / 2 - 7, bw + 14, bh + 14, 22);
        g.globalAlpha = 1;
      }
      rr(borderC, -bw / 2 - 3, -bh / 2 - 3, bw + 6, bh + 6, 17);
      rr(frozen ? '#102430' : '#140F24', -bw / 2, -bh / 2, bw, bh, 14);
      // 左アイコン（死神の顔：停止中は蒼白）
      portrait(-bw / 2 + 27, 0, 0.56, frozen ? COL.soul : COL.tiers[G.tier]);
      // 差の秒数
      const numC = frozen ? COL.soul : urgent ? (beat ? COL.blood : '#FF8596') : COL.bone;
      digits(rem, 16, 1, 31, numC);
      // 魂による一時停止ゲージ（停止中のみ下に表示）
      const fLeft = G.mode === 'goal' ? Math.max(0, G.result.freeze - G.endT) : G.s.freeze;
      if (frozen && fLeft > 0) {
        const frac = clamp(fLeft / C.SOUL_FREEZE, 0, 1.5);
        const gw = (bw - 24) * Math.min(1, frac);
        rr(COL.ink, -(bw - 20) / 2, bh / 2 + 5, bw - 20, 8, 4);
        rr(COL.soul, -(bw - 24) / 2, bh / 2 + 6.5, gw, 5, 3);
      }
      g.restore();
    }

    // ---- 追いつかれたあとの 3, 2, 1。先の障害物を隠さないよう、主人公の頭の上に出す ----
    if (doomed()) {
      const left = G.reaper.left / C.PACE, n = Math.ceil(left), p = n - left, sc = calm.matches ? 1 : lerp(1.6, 1, Math.min(1, p * 5)), c = isFrozen() ? COL.soul : n === 1 ? '#FF5A70' : COL.bone;
      g.save(); g.translate(X(G.s.x, G.s.z) + 6, Math.max(top - 40, Y(G.s.z, G.s.y) - 150)); g.scale(sc, sc);
      disc(COL.ink, 0, 0, 37); g.strokeStyle = isFrozen() ? COL.soul : COL.tiers[G.tier]; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.arc(0, 0, 33, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left / (C.GRACE / C.PACE)); g.stroke();
      g.font = `700 50px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(n, 0, 2);
      g.restore();
    }

    // ---- 駅を通ったとき: 自己ベストの同じ駅との、時間の差 ----
    if (G.split && G.mode === 'run') {
      const q = G.touch ? clamp(V.u * 0.85, 0.9, 1.35) : 1, t = G.split.t;
      const sc = calm.matches ? 1 : lerp(1.35, 1, Math.min(1, t * 6));
      g.save(); g.translate(V.W / 2, 100 * q); g.scale(q * sc, q * sc);
      g.globalAlpha = clamp((SPLIT_SHOW - t) * 4, 0, 1);
      rr(gainCol(G.split.d), -77, -25, 154, 50, 17); rr('#140F24', -74, -22, 148, 44, 14);
      gain(G.split.d, 0, 1, 33);
      g.restore();
    }

    if (G.mode === 'ready' && G.best) {
      const bx = G.touch ? V.W / 2 : V.W / 2 - 215, by = G.touch ? 78 : 34;
      crown(bx - 56, by - 1, COL.bone); digits(C.LIMIT - G.best.rem, bx + 14, by + 1, 30, COL.bone);
    }
    if (G.mode === 'ready' && G.touch) {
      const q = clamp(V.u, 1, 1.7), y = top - 56 * q, move = Math.sin(G.clock * 3), up = move > 0.3, dn = move < -0.3;
      for (const side of [0, 1]) {
        g.save(); g.translate(V.W * (side ? 0.76 : 0.24), y); g.scale(q, q);
        if (side) { jumpArc(0, -21); finger(0, 3, !beat); }
        else { arrow(-62, 0, Math.PI); arrow(-44, -42, -Math.PI / 2, up ? COL.soul : COL.bone); arrow(-44, 42, Math.PI / 2, dn ? COL.soul : COL.bone); finger(0, -14 - move * 22, up || dn); }
        g.restore();
      }
    } else if (G.mode === 'ready') {
      const x = cx - 100, y = top - 50;
      keycap(x, y - 48, 40); arrow(x, y - 48, -Math.PI / 2);
      keycap(x - 52, y, 40); arrow(x - 52, y, Math.PI);
      keycap(x, y, 40); arrow(x, y, Math.PI / 2);
      keycap(x + 52, y, 40, beat); arrow(x + 52, y, 0);
      jumpArc(x + 210, y - 34); jumpKey(x + 210, y, !beat);
    }
    // ---- スタート 3, 2, 1 カウントダウン & GO! 表示 ----
    if (G.mode === 'count' && G.countNum > 0) {
      const sub = (G.countT % COUNT_STEP) / COUNT_STEP;
      const sc = calm.matches ? 1 : lerp(1.55, 1.0, Math.min(1, sub * 3.5));
      const cy = top + D * 1.15;
      const col = G.countNum === 1 ? COL.blood : COL.bone;
      const ringC = G.countNum === 1 ? COL.blood : COL.soul;
      g.save();
      g.translate(V.W / 2, cy);
      // 鼓動する魔法陣リング
      g.globalAlpha = (1 - sub) * 0.85;
      g.strokeStyle = ringC; g.lineWidth = 6 * (1 - sub) + 2;
      g.beginPath(); g.arc(0, 0, 56 + sub * 52, 0, 7); g.stroke();
      g.globalAlpha = 1;
      g.scale(sc, sc);
      g.font = `700 128px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 14; g.strokeStyle = COL.ink; g.lineJoin = 'round';
      g.strokeText(String(G.countNum), 0, 0);
      g.fillStyle = col; g.fillText(String(G.countNum), 0, 0);
      g.restore();
    } else if (G.goFlash > 0) {
      const p = 1 - G.goFlash / 0.65;
      const sc = calm.matches ? 1 : lerp(1.35, 1.05, Math.min(1, p * 2.5));
      g.save();
      g.translate(V.W / 2, top + D * 1.15);
      g.globalAlpha = clamp((1 - p) * 1.4, 0, 1);
      g.scale(sc, sc);
      g.font = `700 112px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 14; g.strokeStyle = COL.ink; g.lineJoin = 'round';
      g.strokeText('GO!', 0, 0);
      g.fillStyle = COL.soul; g.fillText('GO!', 0, 0);
      g.restore();
    }

    if ((G.mode === 'goal' || G.mode === 'fail') && G.endT > 0.3) {
      const goal = G.mode === 'goal', h = goal ? 156 : 84, over = top - 130 - h, y = over > 100 ? over : top + 2 * D - h / 2;
      rr(COL.boneShade, cx - 165, y - 5, 330, h + 10, 25); rr('#140F24', cx - 160, y, 320, h, 20);
      if (goal) {
        if (G.result.isBest) { digits(G.result.trainT, cx + 20, y + 50, 72, COL.soul); crown(cx - 108, y + 48, COL.blood); }
        else { digits(G.result.trainT, cx - 52, y + 50, 72, COL.bone); crown(cx + 98, y + 30, COL.boneShade); digits(C.LIMIT - G.result.old, cx + 98, y + 62, 30, COL.boneShade); }
      }
      if (goal) drawSpoils(cx, y - 12);
      const by = y + h - 42;
      retryIcon(cx - 92, by, 17, COL.bone); jumpKey(cx + 30, by, beat);
    }
    if (G.paused) {
      const y = top + 2 * D - 50;
      rr(COL.boneShade, cx - 53, y - 3, 106, 106, 26); rr('#140F24', cx - 50, y, 100, 100, 24);
      g.fillStyle = COL.bone; g.fillRect(cx - 24, y + 25, 16, 50); g.fillRect(cx + 8, y + 25, 16, 50);
    }
    // 音・リトライ・オプションアイコン
    const c = COL.bone, mx = 0, my = 0, q = G.touch ? V.u : 1;
    if (G.touch && (G.mode === 'run' || G.mode === 'count')) {
      g.save(); g.scale(V.u, V.u);
      g.save(); g.translate(V.W / V.u - BTN * 1.5, 33); g.scale(0.7, 0.7); retryIcon(0, 0, 17, c); g.restore();
      g.globalAlpha = 0.25;
      if (stick.id !== null) {
        disc(COL.soul, stick.x, stick.y, 48); g.globalAlpha = 0.6;
        g.strokeStyle = COL.bone; g.lineWidth = 3; g.beginPath(); g.arc(stick.x, stick.y, 48, 0, 7); g.stroke(); disc(COL.bone, stick.px, stick.py, 20);
      }
      for (const [x, y] of taps.values()) { g.globalAlpha = 0.25; disc(COL.soul, x, y, 40); g.globalAlpha = 0.6; g.strokeStyle = COL.bone; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 40, 0, 7); g.stroke(); }
      g.restore();
    }
    if (G.menu) drawMenu();
    if (G.mode === 'ready') {
      g.save(); g.translate(34 * q, 32 * q); g.scale(q, q);
      if (G.menu) { line(COL.bone, 6, [[-11, -11], [11, 11]]); line(COL.bone, 6, [[11, -11], [-11, 11]]); } else gear(0, 0, c);
      g.restore();
    }
    g.save(); g.translate(V.W - 34 * q, 32 * q); g.scale(q, q);
    poly(c, mx - 14, my - 5, mx - 7, my - 5, mx + 1, my - 12, mx + 1, my + 12, mx - 7, my + 5, mx - 14, my + 5);
    if (SND.muted) { line(COL.blood, 3.5, [[mx + 7, my - 5], [mx + 17, my + 5]]); line(COL.blood, 3.5, [[mx + 17, my - 5], [mx + 7, my + 5]]); }
    else { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.arc(mx + 2, my, 8, -0.8, 0.8); g.stroke(); g.beginPath(); g.arc(mx + 2, my, 14, -0.8, 0.8); g.stroke(); }
    g.restore();
  }

  Object.assign(RUN, { drawMap, drawUI });
})(window.RUN);
