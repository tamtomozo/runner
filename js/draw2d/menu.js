// オプション画面（出走前だけ開ける）
(function (RUN) {
  'use strict';
  const G = RUN.G, V = RUN.V, { clamp, COL, FONT, g, rr, save, figure, eye, trash } = RUN;

  // ---- オプション（出走前だけ開ける） ----
  const menuBtn = i => { const q = clamp(V.u, 1, 1.6); return { q, w: 150 * q, h: 130 * q, x: V.W / 2 + (i ? 85 : -85) * q, y: V.H / 2 - 10 }; };
  const armed = () => G.menu && G.clock < G.menu.armed;
  function choose(i) {
    if (i === 0) {
      G.ghostOn = !G.ghostOn; G.menu.armed = 0; SND.play(G.ghostOn ? 'respawn' : 'ditch');
      try { localStorage.setItem('run.ghost', G.ghostOn ? '1' : '0'); } catch (e) {}
    } else if (G.best && G.best.rec) {
      if (armed()) { G.best.rec = G.best.ghost = null; save(); G.menu.armed = 0; SND.play('fall'); }
      else { G.menu.armed = G.clock + 4; SND.play('land'); }
    }
    G.menu.sel = i;
  }
  function drawMenu() {
    g.globalAlpha = 0.68; g.fillStyle = COL.ink; g.fillRect(0, 0, V.W, V.H); g.globalAlpha = 1;
    const p = menuBtn(0), has = !!(G.best && G.best.rec), sure = armed();
    g.save(); g.translate(V.W / 2, p.y); g.scale(p.q, p.q);
    rr(COL.boneShade, -185, -90, 370, 180, 28); rr('#140F24', -180, -85, 360, 170, 24);
    for (const i of [0, 1]) {
      const x = i ? 85 : -85, body = i && sure ? COL.blood : '#211938';
      if (!G.touch && G.menu.sel === i) rr(COL.soul, x - 81, -71, 162, 142, 22);
      rr(body, x - 75, -65, 150, 130, 16);
      if (i && sure) { trash(x - 28, 2, COL.white); g.fillStyle = COL.white; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 74px ${FONT}`; g.fillText('?', x + 32, 4); continue; }
      if (!i || has) figure(x - 36, 38, 'run', 0.9, 10, 1, i || G.ghostOn ? COL.soul : '#4E4668', false, 0.95, { ghost: true, who: G.best && G.best.who });
      if (i) trash(has ? x + 34 : x, 2, has ? COL.bone : '#534A6B'); else eye(x + 34, 0, G.ghostOn, COL.bone);
    }
    g.restore();
  }

  Object.assign(RUN, { menuBtn, choose, drawMenu, armed });
})(window.RUN);
