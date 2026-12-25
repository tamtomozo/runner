// ステージを選ぶマップと、結果の札
(function (RUN) {
  'use strict';
  const { stages, AREA, areaOf } = SIM;
  const G = RUN.G, V = RUN.V, {
    CAST, COL, FONT, D, SHOW, clamp, lerp, mix, calm, g, poly, line, disc, rr, crown, digits, retryIcon, mapIcon, arrow, lock, F, S3, in3d, bodyPose, tie,
  } = RUN;

  const numeral = (n, x, y, size, c) => { g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px ${FONT}`; g.fillText(n + 1, x, y); };
  const oval = (c, x, y, rx, ry) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };

  // ---- 配置。1画面に1エリア（3島）を映す。主人公が立つ所を島の中心にする。縦長の画面では下から上へ、ほかは左から右へ。次のエリアも同じ向きに続く ----
  const WIDE = [[0.18, 0.6], [0.5, 0.42], [0.82, 0.58]], TALL = [[0.3, 0.74], [0.7, 0.51], [0.32, 0.28]];
  const tall = () => V.H > V.W, size = () => tall() ? 1.75 : clamp(Math.min(V.u, V.W / 960), 1, 1.25);
  const spot = n => { const p = (tall() ? TALL : WIDE)[n % AREA], far = areaOf(n) - G.map.cam; return tall() ? [p[0] * V.W, (p[1] - far) * V.H] : [(p[0] + far) * V.W, p[1] * V.H]; };
  const seen = n => Math.abs(areaOf(n) - G.map.cam) < 1;   // 画面に入るエリアの島か
  const islandBox = n => { const [x, y] = spot(n), q = size(); return { x, y: y - 5 * q, w: 250 * q, h: 230 * q }; };
  // 島から島への、たわんだ橋の上の点。p: ステージの番号（小数なら橋の途中）
  function way(p) {
    const i = clamp(Math.floor(p), 0, stages.length - 2), t = p - i, a = spot(i), b = spot(i + 1), sag = 46 * size() * 4 * t * (1 - t);
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + sag];
  }

  // ---- 島。shut なら、霧の中の影だけにする ----
  function island(n, x, y, q, shut) {
    const c = (a, b) => shut ? b || '#1D1730' : a, t = calm.matches ? 0 : G.clock, bob = calm.matches ? 0 : Math.sin(G.clock * 0.9 + n * 2) * 3;
    g.save(); g.translate(x, y + bob); g.scale(q, q);
    poly(c('#1B1530', '#15102A'), -118, -4, -92, 34, -64, 46, -38, 88, -14, 116, 10, 90, 34, 78, 58, 44, 92, 32, 118, -4);
    poly(c('#28203F', '#181230'), -118, -4, -92, 34, -64, 46, -38, 88, -30, 30, 20, 26, 118, -4);
    oval(c('#4A3F66', '#221A3A'), 0, -4, 119, 35); oval(c('#352C4C', '#1B1531'), 0, -6, 114, 31);
    const kind = n % AREA;
    const swamp = (x, y) => { oval(c(COL.slow), x, y, 38, 12); if (!shut) line(COL.slowWave, 3, [...Array(9).keys()].map(i => [x - 26 + i * 6.5, y + Math.sin(i * 1.5 + t * 2.5) * 3])); };
    const pit = (x, y) => { oval(c(COL.blood), x, y - 2, 40, 14); oval(c(COL.pit, '#0C0818'), x, y, 36, 11); };
    const pad = (x, y) => {
      poly(c(COL.pad), x - 26, y + 6, x - 14, y - 14, x + 26, y - 14, x + 14, y + 6);
      if (!shut) for (const k of [0, 1]) { const o = (t * 0.9 + k * 0.5) % 1; g.globalAlpha = 1 - o; g.strokeStyle = COL.padGlow; g.lineWidth = 3.5; g.beginPath(); g.ellipse(x, y - 6 - o * 46, 22, 7, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
    };
    const tree = (x, y) => { line(c('#5B4B75'), 6, [[x, y], [x + 4, y - 36], [x - 12, y - 58]]); line(c('#5B4B75'), 4, [[x + 3, y - 30], [x + 20, y - 50]]); };
    if (n === 3) { swamp(-30, -24); swamp(-64, 2); swamp(62, 8); tree(66, -18); }        // エリア2: 奥と手前に並ぶ沼
    else if (n === 4) { pit(-34, -22); pit(-66, 4); pit(62, 6); tree(60, -20); }          // 穴
    else if (n === 5) { pad(-66, 8); pad(62, -10); }                                      // 高さの違うジャンプ台
    else if (kind === 0) {   // 墓標と、血の沼（練習用のエリア1では加速床）
      if (n) swamp(62, 4);
      else for (const k of [0, 1, 2]) line(c(COL.gold), 5, [[44 + k * 14, -3], [51 + k * 14, 4], [44 + k * 14, 11]]);
      for (const [a, b, s] of [[-84, -14, 0.8], [-56, -24, 1.05], [48, -22, 0.9]]) {
        g.save(); g.translate(a, b); g.scale(s, s);
        g.fillStyle = c('#8C82A3'); g.beginPath(); g.moveTo(-14, 6); g.lineTo(-14, -22); g.arc(0, -22, 14, Math.PI, 0); g.lineTo(14, 6); g.fill();
        if (!shut) { line('#3A304F', 4, [[0, -29], [0, -6]]); line('#3A304F', 4, [[-7, -21], [7, -21]]); }
        g.restore();
      }
    } else if (kind === 1) {   // 底なしの穴（練習用のエリア1では血の沼）と、ジャンプ台
      if (n < AREA) swamp(-66, 0); else pit(-66, 0);
      pad(66, 0); tree(-34, -22);
    } else {   // 大聖堂と、冥界の門
      const w = c('#3D3357');
      poly(w, -78, -14, -78, -78, -65, -112, -52, -78, -52, -14); poly(w, 52, -14, 52, -78, 65, -112, 78, -78, 78, -14);
      poly(w, -52, -16, -52, -62, 0, -100, 52, -62, 52, -16);
      if (!shut) {
        for (const a of [-65, 65]) disc('#FF9A3C', a, -66, 5);
        g.fillStyle = COL.ink; g.beginPath(); g.moveTo(-25, -14); g.lineTo(-25, -46); g.arc(0, -46, 25, Math.PI, 0); g.lineTo(25, -14); g.fill();
        g.globalAlpha = 0.75 + 0.2 * Math.sin(t * 3); g.fillStyle = COL.soul; g.beginPath(); g.moveTo(-18, -14); g.lineTo(-18, -46); g.arc(0, -46, 18, Math.PI, 0); g.lineTo(18, -14); g.fill(); g.globalAlpha = 1;
      }
    }
    if (shut) for (const [a, b, r] of [[-50, -8, 74], [44, -24, 80], [0, 26, 92]]) { g.globalAlpha = 0.3; oval('#4A3F70', a + Math.sin(t * 0.7 + r) * 10, b, r, 19); g.globalAlpha = 1; }
    g.restore();
  }
  // 島の下の札: 番号と自己ベスト。選んでいる島は赤く、出発の矢印が付く
  function plate(n, x, y, q, shut, lift) {
    const here = n === G.stage && G.map.show === null, best = G.bests[n], beat = calm.matches ? 0 : Math.sin(G.clock * 5) * 0.025;
    g.save(); g.translate(x, y + 74 * q); g.scale(q * (here ? 1.06 + beat : 1), q * (here ? 1.06 + beat : 1));
    if (here) rr(COL.soul, -91, -33, 182, 66, 21);
    rr(here ? COL.ink : COL.bandEdge, -86, -28, 172, 56, 17); rr(shut ? '#120E1F' : here ? COL.blood : '#2A2046', -82, -24, 164, 48, 14);
    if (shut) lock(0, -1, 0.95, lift ? COL.gold : '#6A5C8A', lift);
    else {
      numeral(n, best ? -65 : here ? -20 : 0, 1, 38, COL.white);
      if (best) { g.save(); g.translate(-37, 0); g.scale(0.58, 0.58); crown(0, 0, COL.gold); g.restore(); digits(stages[n].limit - best.rem, 10, 1, 24, COL.bone); }
      if (here) arrow(best ? 62 : 26, 0, 0, COL.white);
    }
    g.restore();
  }
  function bridge(i, grow, q) {
    const at = t => way(i + t), edge = 0.17, end = lerp(edge, 1 - edge, grow), pts = (a, b) => [...Array(17).keys()].map(k => at(lerp(a, b, k / 16)));
    g.setLineDash([2, 17 * q]); line('#3F3560', 7 * q, pts(edge, 1 - edge)); g.setLineDash([]);
    if (grow <= 0) return;
    line(COL.ink, 17 * q, pts(edge, end)); line('#6B5F86', 12 * q, pts(edge, end));
    for (let t = edge; t <= end; t += 0.045) { const [x, y] = at(t); line(COL.bone, 5 * q, [[x - 1.5 * q, y - 7 * q], [x + 1.5 * q, y + 7 * q]]); }   // 骨の踏み板
  }

  // ---- 3Dの主人公。先に全員を js/draw3d/stage.js の portraits で描いておき、返り値の関数で1人ずつマップへ写す ----
  const WALKER = CAST, SIZE = 1.15, people = [...Array(CAST + 1)].map(() => ({ rig: { w: {} }, tie: [] }));   // 選ぶ札の人たちと、最後がマップを歩く人
  function shoot(walk, q, t, dt) {
    if (!in3d()) return () => {};   // 読み込みが済むまでは出さない
    const list = people.map((p, n) => {
      const me = n === WALKER, who = me ? G.who : n, v = me && walk ? 8 : 0, look = { pose: v ? 'run' : 'idle', ph: G.clock * 11 };
      return { who, look, rig: p.rig, body: bodyPose(look.pose, look.ph, v, 0, me ? { who, heroAnim: true, rdt: dt / SIM.C.PACE } : { who }), tie: knot => tie(p.tie, knot, v, 0, dt) };
    });
    const { cv, w, h, BOX } = S3.portraits(list, SIZE * q / F * V.k, t, dt);
    return (n, x, y, size) => { const s = size / F; g.drawImage(cv, n * w, 0, w, h, x - BOX.W / 2 * s, y - BOX.FOOT * s, BOX.W * s, BOX.H * s); };   // x, y は足元
  }

  // ---- 主人公を選ぶ札。横長の画面では左上、縦長では右上（音の印の下）に並べる ----
  const castBox = n => { const q = size(), w = 88 * q, h = 104 * q; return { x: (tall() ? V.W - 20 * q - w * 2 - 10 * q : 20 * q) + w / 2 + n * (w + 10 * q), y: (tall() ? 74 * V.u : 20 * q) + h / 2, w, h }; };
  function drawCast(q, person) {
    for (let n = 0; n < CAST; n++) {
      const b = castBox(n), on = n === G.who;
      g.save(); g.translate(b.x, b.y); g.scale(q, q);
      rr(on ? COL.soul : COL.bandEdge, -45, -53, 90, 106, 18); rr(on ? '#2E2450' : '#140F24', -41, -49, 82, 98, 15);
      g.save(); g.beginPath(); g.roundRect(-41, -49, 82, 98, 15); g.clip(); person(n, -2, 42, 0.98);
      if (!on) { g.globalAlpha = 0.55; rr('#140F24', -41, -49, 82, 98, 15); g.globalAlpha = 1; }   // 選んでいないほうは暗くする
      g.restore();
      g.restore();
    }
  }

  // ---- エリアの移動。となりのエリアへの矢印（閉じていれば錠）と、いまどのエリアかを示す点。エリアが1つだけなら出さない ----
  const areas = areaOf(stages.length - 1) + 1;
  const nextDoor = d => { const a = areaOf(G.stage); return d > 0 ? (a + 1) * AREA : a * AREA - 1; };   // となりのエリアの、いちばん近いステージ
  function areaBox(d) {
    const a = areaOf(G.stage) + d, q = size(), w = a < 0 || a >= areas ? 0 : 64 * q, off = 40 * q;
    return tall() ? { x: V.W / 2, y: d > 0 ? off : V.H - off, w, h: w } : { x: d > 0 ? V.W - off : off, y: V.H * 0.4, w, h: w };
  }
  function drawAreas(q) {
    if (areas < 2) return;
    if (G.map.show === null) for (const d of [-1, 1]) {
      const b = areaBox(d), shut = nextDoor(d) > G.open; if (!b.w) continue;
      g.save(); g.translate(b.x, b.y); g.scale(q, q);
      disc(shut ? '#3B3358' : COL.bandEdge, 0, 0, 28); disc('#140F24', 0, 0, 24);
      if (shut) lock(0, 0, 0.7, '#6A5C8A', 0); else arrow(0, 0, tall() ? -d * Math.PI / 2 : d > 0 ? 0 : Math.PI, COL.bone);
      g.restore();
    }
    const now = Math.round(G.map.cam);
    for (let a = 0; a < areas; a++) {
      const o = (a - (areas - 1) / 2) * 26 * q, x = tall() ? 26 * q : V.W / 2 + o, y = tall() ? V.H / 2 - o : V.H - 26 * q;
      disc(COL.ink, x, y, (a === now ? 10 : 8) * q); disc(a === now ? COL.soul : a * AREA > G.open ? '#3B3358' : COL.boneShade, x, y, (a === now ? 7 : 5) * q);
    }
  }
  // エリアごとの空と山の色 [上, 地平線, 下, 遠い山, 近い山]。移る途中は混ぜる
  const TONES = [[COL.void, COL.horizon, '#0B0714', '#1A1330', '#140E25'], ['#1C0A14', '#43142A', '#14050B', '#2E1020', '#210B18'], ['#08121C', '#12343E', '#050C12', '#0E2430', '#0A1A24']];
  function tone(k) {
    const a = clamp(Math.floor(G.map.cam), 0, areas - 1), t = G.map.cam - a, at = n => TONES[n % TONES.length][k];
    return t > 0 ? mix(at(a), at(a + 1), t) : at(a);
  }

  function drawWorld(dt) {
    const q = size(), m = G.map, t = calm.matches ? 0 : G.clock, last = stages.length - 1;
    const d = G.stage - m.pos, walk = Math.abs(d) > 0.001, person = shoot(walk, q, t, dt);
    const sky = g.createLinearGradient(0, 0, 0, V.H); [0, 0.55, 1].forEach((y, k) => sky.addColorStop(y, tone(k)));
    g.fillStyle = sky; g.fillRect(0, 0, V.W, V.H);
    const mx = V.W * (tall() ? 0.78 : 0.66), my = V.H * (tall() ? 0.12 : 0.15);
    g.globalAlpha = 0.12; disc(COL.moon, mx, my, 74 * q); g.globalAlpha = 0.2; disc(COL.moon, mx, my, 52 * q); g.globalAlpha = 0.95; disc(COL.moon, mx, my, 34 * q);
    g.globalAlpha = 0.16; disc(COL.void, mx - 9 * q, my - 6 * q, 9 * q); disc(COL.void, mx + 11 * q, my + 8 * q, 6 * q); g.globalAlpha = 1;
    // 遠くの山と、流れる霧
    const far = V.H * 0.8;
    for (const [c, h, w, o] of [[tone(3), 150, 330, 0], [tone(4), 95, 230, 120]]) for (let x = -o - (tall() ? 0 : m.cam * h * 2.4 % w); x < V.W + w; x += w) poly(c, x - w * 0.6, V.H, x - w * 0.6, far + 40, x, far - h * q, x + w * 0.35, far - h * 0.4 * q, x + w * 0.6, far + 40, x + w * 0.6, V.H);
    for (let k = 0; k < 6; k++) { const per = V.W + 700; g.globalAlpha = 0.16; oval('#5A4C86', (k * 390 + t * (9 + k * 2)) % per - 350, far + 20 + (k % 3) * 38 * q, 300, 34 * q); }
    for (let k = 0; k < 16; k++) { const y = V.H - (k * 137 + t * (14 + k % 4 * 5)) % (V.H + 40); g.globalAlpha = 0.25 + 0.2 * Math.sin(t * 3 + k); disc(k % 4 ? COL.soul : COL.blood, (k * 211) % V.W + Math.sin(t + k) * 12, y, 2.5 + k % 2); }
    g.globalAlpha = 1;

    // 開く場面: 橋が架かり、錠が外れて、霧が晴れる
    const show = m.show, shut = n => n > G.open || show !== null && n === G.fresh && show < SHOW.LOCK + 0.2;
    for (let i = 0; i < last; i++) if (seen(i) || seen(i + 1)) bridge(i, i + 1 > G.open ? 0 : show !== null && i + 1 === G.fresh ? clamp(show / SHOW.BRIDGE, 0, 1) : 1, q);
    const order = stages.map((s, n) => n).filter(seen).sort((a, b) => spot(a)[1] - spot(b)[1]);
    for (const n of order) {
      const [x, y] = spot(n), opening = show !== null && n === G.fresh, flash = opening ? clamp((show - SHOW.LOCK - 0.2) / 0.35, 0, 1) : 1;
      if (n === G.stage && show === null) { const p = calm.matches ? 0.5 : t * 0.8 % 1; g.globalAlpha = (1 - p) * 0.8; g.strokeStyle = COL.soul; g.lineWidth = 5 * q; g.beginPath(); g.ellipse(x, y - 4 * q, (122 + 26 * p) * q, (37 + 10 * p) * q, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
      island(n, x, y, q, shut(n)); plate(n, x, y, q, shut(n), opening ? clamp((show - SHOW.LOCK) / 0.15, 0, 1) : 0);
      if (opening && !shut(n) && flash < 1) { g.globalAlpha = 1 - flash; g.strokeStyle = COL.gold; g.lineWidth = 9 * q; g.beginPath(); g.ellipse(x, y, (90 + 110 * flash) * q, (40 + 60 * flash) * q, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
    }
    // 主人公。選んだ島まで橋を渡る
    const [hx, hy] = way(m.pos), bob = walk || calm.matches ? 0 : Math.sin(G.clock * 0.9 + G.stage * 2) * 3;
    oval(COL.shade, hx, hy + 2 * q, 24 * q, 7 * q);
    g.save(); g.translate(hx, hy + bob); g.scale(d < 0 ? -1 : 1, 1);
    person(WALKER, 0, 0, SIZE * q); g.restore();
    drawAreas(q);
    drawCast(q, person);
    RUN.drawSpeaker();
  }

  // ---- 時間切れの札。もう一度か、マップへ戻るかを選ばせる ----
  function panel() {
    const top = V.fy - 4 * D, h = 98, over = top - 130 - h;
    return { h, cx: V.W - 180, y: over > 100 ? over : top + 2 * D - h / 2 };
  }
  const resultBtn = i => { const p = panel(); return { x: p.cx + (i ? 76 : -76), y: p.y + 49, w: 140, h: 76 }; };
  function drawResult() {
    const { h, cx, y } = panel();
    rr(COL.boneShade, cx - 165, y - 5, 330, h + 10, 25); rr('#140F24', cx - 160, y, 320, h, 20);
    for (const i of [0, 1]) {
      const b = resultBtn(i), on = G.go === !!i;
      if (on) rr(COL.soul, b.x - 72, b.y - 40, 144, 80, 20);
      rr(on ? COL.blood : '#2A2046', b.x - 67, b.y - 35, 134, 70, 16);
      if (i) mapIcon(b.x, b.y, 1.35, COL.bone); else retryIcon(b.x, b.y, 18, COL.bone);
    }
  }

  Object.assign(RUN, { numeral, islandBox, areaBox, nextDoor, castBox, drawWorld, resultBtn, drawResult });
})(window.RUN);
