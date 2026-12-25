// 1ステップ進める。物理（sim.js）の結果から音と演出を出す
(function (RUN) {
  'use strict';
  const { C, course, cell, rowOf, areaOf, step } = SIM;
  const G = RUN.G, { COL, STOP, calm, clamp, COUNT_STEP, triggerAct, dust, raceT, finish, fail, passStation, burst, isPowered, toMiddle, lastSecs, endShow, leaveGoal, nextEnding, SHOW, INTRO, ENDING, WIN_SHOW, nextIntro, in3d, read } = RUN;

  // 転倒中の区切り: 背中が地面に着いた瞬間と、起き上がって走り出す瞬間
  function tumbled(was) {
    const slam = C.STUN * (1 - RUN.SLAM);
    if (was > slam && G.s.stun <= slam) { triggerAct('slam', 0.16); G.shake = 0.9; SND.play('slam'); dust(14, COL.bone); }
    if (was > 0 && G.s.stun <= 0 && G.s.ground) { triggerAct('getup', 0.24); dust(6, COL.boneShade); }
  }

  // 時間切れ: 倒れたまま起き上がらず、体から魂が抜けて昇っていく
  function stayDown() {
    if (G.mode !== 'fail' || G.s.fall) return;
    const LAID = C.STUN * (1 - RUN.SLAM) * 0.97;   // 背中が地面に着いた直後
    G.s.stun = Math.max(G.s.stun, LAID);
    if (!G.out && G.s.ground && G.s.wait <= 0 && G.s.stun <= LAID) { G.out = { x: G.s.x, z: G.s.z, t: 0 }; SND.play('leave'); burst(12, COL.soul); }
  }
  // 導入: オフィスは3Dの主人公が出せるまで待つ。3秒待っても出せなければ、題名へ進む
  function updateIntro() {
    const o = G.intro, dt = C.DT / C.PACE, was = o.t;
    if (was < INTRO.OFFICE && !in3d()) { o.wait += dt; if (o.wait >= 3) o.t = INTRO.OFFICE; return; }
    o.t += dt;
    if (was < INTRO.OFFICE ? o.t >= INTRO.OFFICE : o.t >= INTRO.OFFICE + INTRO.TITLE) { o.t = was; nextIntro(); }
  }
  function updateEnding() {
    const o = G.ending, was = o.t; o.t += C.DT / C.PACE;
    if (was < ENDING.OFFICE && o.t >= ENDING.OFFICE) SND.play('station');
    if (o.t >= ENDING.OFFICE + ENDING.TITLE) nextEnding();
  }
  // マップ: 開く場面を進め、主人公を選んだステージまで歩かせる
  function updateMap() {
    const m = G.map, dt = C.DT / C.PACE, was = m.show;
    if (was !== null) {
      m.show += dt;
      const q = calm.matches ? 1 : clamp(m.show / SHOW.BRIDGE, 0, 1);   // 次のエリアが開くときは、伸びる橋を追って映す所を移す
      m.cam = areaOf(G.stage) + (areaOf(G.fresh) - areaOf(G.stage)) * q * q * (3 - 2 * q);
      if (was < SHOW.LOCK && m.show >= SHOW.LOCK) SND.play('station');
      if (m.show >= SHOW.END) endShow();
      return;
    }
    const d = G.stage - m.pos; m.pos += Math.sign(d) * Math.min(Math.abs(d), dt * Math.max(1.3, Math.abs(d) * 2));
    const e = areaOf(G.stage) - m.cam; m.cam = calm.matches || Math.abs(e) < 0.002 ? areaOf(G.stage) : m.cam + e * (1 - Math.exp(-dt * 6));
  }

  const left = () => course.length + STOP - G.s.x;   // ゴール後に止まる所までの残り

  // ---- 更新 ----
  let lastN = 0;   // 前のコマで出していた残りの秒
  function update() {
    let i = read(); i.press = G.press; G.press = false;
    if (G.mode === 'intro') return updateIntro();
    if (G.mode === 'ending') return updateEnding();
    if (G.mode === 'map') return updateMap();
    if (G.mode === 'ready') {
      if (G.menu) return;   // オプションを閉じるまで待つ
      G.mode = 'count'; G.countT = 0; G.countNum = 3;
      SND.play('tick', 3);
    }
    if (G.mode === 'count') {
      G.countT += C.DT / C.PACE;   // 実時間でカウントダウン
      const n = 3 - Math.floor(G.countT / COUNT_STEP);
      if (n <= 0) {
        G.mode = 'run'; G.countNum = 0; G.goFlash = 0.65;
        SND.play('go');
        triggerAct('start', 0.15);
        G.hops.push({ x: G.s.x, z: G.s.z, t: 0, n: 4 });
        burst(14, COL.soul); dust(5, COL.bone);
      } else {
        if (n !== G.countNum) { G.countNum = n; SND.play('tick', n); }
        return;
      }
    }
    if (G.mode === 'goal' || G.mode === 'fail') {
      const was = raceT(); G.endT += C.DT;
      if (G.out) G.out.t += C.DT / C.PACE;
      if (G.mode === 'goal') {
        const passed = t => was < t && raceT() >= t;
        if (G.ghostOn && G.result.ghost && passed(G.result.ghost)) SND.play('respawn');
        if (!G.s.ground) G.s.vx = Math.min(G.s.vx, 9, Math.max(1.5, left() * 3));   // 止まる所を大きく飛び越さない
      }
      i = { dx: 0, dz: clamp(toMiddle() * 3, -1, 1), jump: false, press: false }; G.zMove = 0;   // 逃げ切ったら、跳んでいる間も縦中央へ寄る
      if (G.s.ground && !G.s.fall && G.s.wait <= 0) {
        const brake = G.mode === 'goal' ? clamp(G.s.vx * G.s.vx / (2 * Math.max(0.05, left())), 4, 45) : 26;
        const off = G.s.stun > 0 ? 0 : toMiddle();
        G.s.vx = Math.max(0, G.s.vx - brake * C.DT);
        if (off) {   // 縦中央に着くまでは、止まらずに走って寄る
          const d = Math.min(Math.abs(off), Math.min(C.ZG * 0.8, 0.6 + Math.abs(off) * 7) * C.DT);
          G.s.z = d === Math.abs(off) ? C.ROWS / 2 : G.s.z + Math.sign(off) * d;
          G.zMove = clamp(off * 2, -1, 1);
          if (G.s.vx < 3) G.s.vx = Math.min(3, G.s.vx + (brake + C.ACCEL) * C.DT);
        }
        G.s.x += G.s.vx * C.DT; G.s.t += C.DT; G.s.landT += C.DT;
        const was = G.s.stun; G.s.stun = Math.max(0, was - C.DT); stayDown(); tumbled(was);   // 転んだまま終わったら、起き上がるところまで見せる
        G.s.reap = Math.max(0, G.s.reap - C.DT); G.s.swing = Math.max(0, G.s.swing - C.DT);
        if (G.s.vx >= 0.4 || toMiddle()) {
          G.wasBrake = true;
          if (Math.floor(G.s.t * 120) % 14 === 0) dust(2, COL.boneShade);
        } else if (G.mode === 'goal') {
          if (G.wasBrake) { G.wasBrake = false; triggerAct('winIn', 0.10); }
          G.winT += C.DT / C.PACE;
          if (G.winT >= WIN_SHOW) return leaveGoal();
          if (!G.winBurst && G.winT >= 0.10) {
            G.winBurst = true;
            G.hops.push({ x: G.s.x, z: G.s.z, t: 0, n: 6 });
            burst(16, COL.gold); burst(14, COL.vermilion); burst(12, COL.soul);
          }
          if (!calm.matches && Math.floor(G.winT * 60) % 14 === 0) {
            G.parts.push({
              x: G.s.x + (Math.random() - 0.5) * 1.6, y: 0.7 + Math.random() * 1.2, z: G.s.z,
              vx: (Math.random() - 0.5) * 6, vy: 5 + Math.random() * 5, t: 0.65,
              c: [COL.gold, COL.vermilion, COL.soul, COL.white][Math.floor(Math.random() * 4)],
            });
          }
        }
        return;
      }
    }
    const wasGlide = G.s.glide, wasStun = G.s.stun;
    G.zMove = G.s.stun > 0 ? 0 : i.dz;
    const ev = []; step(G.s, i, ev);
    stayDown(); tumbled(wasStun);
    if (wasGlide && !G.s.glide && !G.s.ground && !G.s.fall) triggerAct('glideOut', 0.09);
    G.tick++;
    if (G.mode === 'run' && G.s.t * 30 >= G.rec.length) {   // ゲーム内の1/30秒ごと
      const flags = (G.s.board ? 1 : 0) | (G.s.glide ? 2 : 0) | (G.s.swing > 0 ? 4 : 0) | (G.s.reap > 0 ? 8 : 0);
      G.rec.push([+G.s.x.toFixed(2), +G.s.y.toFixed(2), +G.s.z.toFixed(2), G.s.fall ? 3 : G.s.stun > 0 ? 2 : G.s.ground ? 0 : 1, flags]);
    }
    for (const e of ev) {
      if (G.mode !== 'run' && e !== 'land' || e === 'land' && G.s.stun > 0) continue;   // 転倒中の着地は tumbled() が受け持つ
      SND.play(e, G.s.chain);
      if (e === 'jump') { triggerAct('jump', 0.15); dust(4, COL.bone); }
      if (e === 'hop') { triggerAct('hop', 0.16); G.hops.push({ x: G.s.x, z: G.s.z, t: 0, n: G.s.chain }); burst(6, COL.soul); dust(4, COL.soul); }
      if (e === 'land') { triggerAct('land', 0.12); dust(4, COL.boneShade); }
      if (e === 'glide') { triggerAct('glideIn', 0.11); burst(7, COL.soul); }
      if (e === 'reap') {
        triggerAct('reap', 0.24);
        G.shake = 0.65;
        G.slashes.push({ x: G.s.x + 0.4, y: G.s.y + 0.5, z: G.s.z, t: 0 });
        burst(12, COL.soul); burst(10, COL.blood); burst(8, COL.bone);
      }
      if (e === 'hit') { triggerAct('hit', 0.14); G.shake = 1; burst(10, COL.blood); }
      if (e === 'boost') { triggerAct('start', 0.13); burst(10, COL.boostGlow); }
      if (e === 'board') { triggerAct('board', 0.12); burst(12, COL.soul); burst(6, COL.bone); }
      if (e === 'drink') { triggerAct('start', 0.15); G.drinkFlash = 1; G.hops.push({ x: G.s.x, z: G.s.z, t: 0, n: 5 }); burst(16, COL.gold); burst(8, COL.white); }
      if (e === 'smash') { G.shake = Math.max(G.shake, 0.55); burst(10, COL.bone); burst(8, COL.gold); dust(6, COL.boneShade); }
      if (e === 'sober') dust(8, COL.boneShade);
      if (e === 'drop') G.loose = { x: G.s.x, y: Math.max(G.s.y, 0.2), z: G.s.z, vx: 11, vy: 7, a: 0, va: 9, t: 1.2 };
      if (e === 'ditch') G.loose = { x: G.s.x, y: 0, z: G.s.z, vx: G.s.vx * 0.7, vy: 0, a: 0, va: 0, t: 1 };
      if (e === 'pad') { triggerAct('pad', 0.18); burst(10, COL.padGlow); dust(5, COL.padGlow); }
      if (e === 'fall') G.shake = 0.5;
      if (e === 'station') passStation();
      if (e === 'goal') { burst(26, COL.soul); burst(26, COL.blood); finish(); }
    }
    // 血の沼のしぶき（骨ボード滑走中）
    if (G.s.board && G.s.ground && G.s.vx > 3 && G.tick % 7 === 0 && cell(Math.floor(G.s.x), rowOf(G.s.z)) === 'g') {
      G.parts.push({ x: G.s.x - 0.4, y: 0.1, z: G.s.z, vx: G.s.vx * 0.3, vy: 3 + Math.random() * 4, t: 0.45, c: COL.slowWave });
    }
    // 霊体滑空中の霊気トレイル
    if (G.s.glide && G.tick % 5 === 0) {
      G.parts.push({ x: G.s.x - 0.3, y: G.s.y + 0.2, z: G.s.z + (Math.random() - 0.5) * 0.25, vx: G.s.vx * 0.15 - 1.5, vy: 1 + Math.random() * 2, t: 0.4, c: COL.soul });
    }
    // パワーアップ中に体からこぼれる光
    if (isPowered() && G.tick % 5 === 0 && !G.s.fall) {
      G.parts.push({ x: G.s.x - 0.2, y: G.s.y + 0.3 + Math.random() * 0.7, z: G.s.z, vx: G.s.vx * 0.25 - 1, vy: 2 + Math.random() * 3, t: 0.4, c: G.tick % 10 ? COL.gold : COL.white });
    }
    // 魂刈り帯電中の大鎌オーラ火花
    if (G.s.reap > 0 && !isPowered() && G.tick % 9 === 0 && !G.s.fall) {
      G.parts.push({ x: G.s.x + 0.15, y: G.s.y + 0.65, z: G.s.z, vx: G.s.vx * 0.2 - 1, vy: 2 + Math.random() * 3, t: 0.35, c: G.tick % 18 === 0 ? COL.blood : COL.soul });
    }
    if (G.mode === 'run') {   // 残り5秒から数え、0 で魂が抜ける
      const n = lastSecs();
      if (n && n !== lastN) SND.play('tick', n);
      lastN = n;
      if (G.s.t >= course.limit) {
        fail(); SND.play('fail'); G.shake = 0.6;
        if (!G.s.fall) G.s.stun = C.STUN;
        if (G.s.board) { G.s.board = false; G.loose = { x: G.s.x, y: Math.max(G.s.y, 0.2), z: G.s.z, vx: 11, vy: 7, a: 0, va: 9, t: 1.2 }; }
      }
    }
  }

  Object.assign(RUN, { update });
})(window.RUN);
