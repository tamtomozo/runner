// キーボード・タッチ・ゲームパッド
(function (RUN) {
  'use strict';
  const { C } = SIM;
  const G = RUN.G, V = RUN.V, { BTN, clamp, REACH, DEAD, cv, reset, openMap, leaveGoal, pick, depart, cast, CAST, isWaiting } = RUN;

  // ---- 入力 ----
  const held = new Set();
  const MAP = {
    ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd',
    KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd', Space: 'j', KeyZ: 'j', KeyJ: 'j', Enter: 'j',
    KeyR: 'R', Backspace: 'R', KeyO: 'O', Escape: 'X',
  };
  for (let n = 1; n <= 9; n++) MAP['Digit' + n] = MAP['Numpad' + n] = String(n);   // マップで、その番号のステージを選ぶ
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM') { if (!e.repeat) SND.toggle(); return; }
    const k = MAP[e.code]; if (!k) return;
    e.preventDefault(); if (e.repeat) return;
    G.touch = false; held.add(e.code); SND.unlock(); down(k);
  });
  addEventListener('keyup', e => held.delete(e.code));
  const halt = () => { held.clear(); stick.id = null; taps.clear(); if (G.mode === 'run' || G.mode === 'count') G.paused = true; };
  addEventListener('blur', halt);
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });

  // タッチ: 左半分に置いた指で上下（左へ引くとブレーキ）、右半分でジャンプ（空中長押しで霊体滑空）。前へは自動で走る
  G.touch = matchMedia('(pointer: coarse)').matches;
  const stick = { id: null, x: 0, y: 0, px: 0, py: 0 }, taps = new Map();
  cv.addEventListener('pointerdown', e => {
    SND.unlock();
    const x = e.clientX, y = e.clientY, fromRight = innerWidth - x;
    if (e.pointerType !== 'mouse') G.touch = true;
    if (G.mode === 'intro' || G.mode === 'ending') return down('j');
    const corner = G.touch ? BTN : BTN / V.u;
    if (fromRight < corner && y < corner) return SND.toggle();
    if (isWaiting() && x < corner && y < corner) return down('O');
    if (isWaiting() && !G.menu && x < corner * 2 && y < corner) return down('X');
    if (G.menu) {
      const i = [0, 1].find(n => { const b = RUN.menuBtn(n); return Math.abs(x * V.u - b.x) < b.w / 2 && Math.abs(y * V.u - b.y) < b.h / 2; });
      if (i !== undefined) return RUN.choose(i);
      const b = RUN.menuBtn(0), far = Math.abs(x * V.u - V.W / 2) > b.w + b.q * 30 || Math.abs(y * V.u - b.y) > b.h / 2 + b.q * 20;
      if (far) G.menu = null;
      return;
    }
    const on = b => Math.abs(x * V.u - b.x) < b.w / 2 && Math.abs(y * V.u - b.y) < b.h / 2;
    if (G.mode === 'map') {   // 島を押すと歩いていき、いる島をもう一度押すと出発する
      const n = SIM.stages.findIndex((q, n) => on(RUN.islandBox(n)));
      if (G.map.show !== null) return RUN.endShow();
      const who = [...Array(CAST).keys()].find(n => on(RUN.castBox(n)));
      if (who !== undefined) return change(who);
      const way = [-1, 1].find(d => on(RUN.areaBox(d)));   // 隣のエリアへ
      if (way) return choose(RUN.nextDoor(way));
      return n < 0 ? undefined : n === G.stage ? down('j') : choose(n);
    }
    if (G.mode === 'fail' && settled()) {
      const i = [0, 1].findIndex(i => on(RUN.resultBtn(i)));
      if (i >= 0) { G.go = !!i; return down('j'); }
    }
    if (e.pointerType === 'mouse') return;
    if ((G.mode === 'run' || G.mode === 'count') && fromRight < BTN * 2 && y < BTN) return down('R');
    if (G.mode === 'goal' || G.mode === 'fail') return down('j');
    const resumed = G.paused; G.paused = false;
    if (x < innerWidth / 2 && stick.id === null) { stick.id = e.pointerId; stick.x = stick.px = x; stick.y = stick.py = y; }
    else { taps.set(e.pointerId, [x, y]); if (!resumed) down('j'); }
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerId !== stick.id) return;
    stick.px = e.clientX; stick.py = e.clientY;
    stick.x = clamp(stick.x, stick.px - REACH, stick.px + REACH);
    stick.y = clamp(stick.y, stick.py - REACH, stick.py + REACH);
  });
  const lift = e => { if (e.pointerId === stick.id) stick.id = null; taps.delete(e.pointerId); };
  addEventListener('pointerup', e => { SND.unlock(); lift(e); });
  addEventListener('pointercancel', lift);
  cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  cv.addEventListener('contextmenu', e => { if (G.touch) e.preventDefault(); });
  function readTouch() {
    const x = stick.px - stick.x, y = stick.py - stick.y, steer = stick.id !== null;
    const brake = steer && x < -DEAD * 1.6 && -x > Math.abs(y);
    return { dx: brake ? -1 : steer || G.mode === 'run' ? 1 : 0, dz: steer && !brake && Math.abs(y) > DEAD ? -Math.sign(y) : 0, jump: taps.size > 0 };
  }
  const settled = () => G.endT / C.PACE > (G.touch ? 1 : 0.5);   // 走りの勢いで押したものを、ゴール・時間切れのあとに受け取らない
  const choose = n => SND.play(pick(n) ? 'jump' : 'ditch');
  const change = n => { if (cast(n)) SND.play('board'); };   // 主人公を替える
  function down(k) {
    if (G.mode === 'intro') return RUN.nextIntro();
    if (G.mode === 'ending') { if (G.ending.t > 0.8) RUN.nextEnding(); return; }   // ゴール前後の連打では飛ばさない
    if (k === 'X' && !G.menu) { if (isWaiting() || (G.mode === 'goal' || G.mode === 'fail') && settled()) { G.paused = false; if (G.mode === 'goal') leaveGoal(); else openMap(); } return; }
    if (k === 'O' || k === 'X') { if (G.menu) G.menu = null; else if (isWaiting()) { reset(); G.paused = false; G.menu = { sel: 0, armed: 0 }; } return; }   // 閉じると、3 から数え直す
    if (G.menu) {
      if (k === 'l' || k === 'r') { G.menu.sel = k === 'r' ? 1 : 0; G.menu.armed = 0; }
      else if (k === 'j') RUN.choose(G.menu.sel);
      else if (k === 'R') G.menu = null;
      return;
    }
    if (G.paused) { G.paused = false; if (k !== 'R') return; }
    if (G.mode === 'map') {
      if (G.map.show !== null) RUN.endShow();   // 開く場面は、何か押せば飛ばせる
      else if (k === 'j') { SND.play('go'); depart(); }
      else if (k === 'r') choose(G.stage + 1); else if (k === 'l') choose(G.stage - 1);
      else if (k === 'u' || k === 'd') change((G.who + 1) % CAST);
      else if (SIM.stages[k - 1] && k - 1 !== G.stage) choose(k - 1);
      return;
    }
    if (k === 'R') return reset();
    if (G.mode === 'goal' || G.mode === 'fail') {
      if (!settled()) return;
      if (k === 'j') { if (G.mode === 'goal') leaveGoal(); else if (G.go) openMap(); else reset(); }   // ゴール後は、待たずに次へ
      else if (G.mode === 'fail' && (k === 'l' || k === 'r') && G.go !== (k === 'r')) { G.go = k === 'r'; SND.play('land'); }
      return;
    }
    if (k === 'j' && G.mode === 'run') G.press = true;
  }

  const pad = { on: false, l: 0, r: 0, u: 0, d: 0, j: 0, R: 0, O: 0 };
  let pads = false; addEventListener('gamepadconnected', () => { pads = true; });   // つながるまでは調べない
  function pollPad() {
    if (!pads) return;
    const p = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(x => x && x.connected);
    pad.on = !!p;
    const b = i => p && p.buttons[i] && p.buttons[i].pressed, ax = i => (p && p.axes[i]) || 0;
    const n = {
      l: b(14) || ax(0) < -0.4, r: b(15) || ax(0) > 0.4, u: b(12) || ax(1) < -0.4, d: b(13) || ax(1) > 0.4,
      j: b(0) || b(1), R: b(3) || b(9), O: b(8),
    };
    for (const k in n) { if (n[k] && !pad[k]) { G.touch = false; down(k); } pad[k] = n[k]; }
  }
  const on = k => pad[k] || [...held].some(c => MAP[c] === k);
  const read = () => G.touch ? readTouch() : ({ dx: (on('r') ? 1 : 0) - (on('l') ? 1 : 0), dz: (on('u') ? 1 : 0) - (on('d') ? 1 : 0), jump: !!on('j') });

  Object.assign(RUN, { halt, read, pad, stick, taps, pollPad });
})(window.RUN);
