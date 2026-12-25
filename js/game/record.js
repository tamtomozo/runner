// 自己ベスト・ゴースト・開いたステージの保存と再生
(function (RUN) {
  'use strict';
  const { C, course, stages } = SIM;
  const G = RUN.G, { lerp, clamp } = RUN;

  // 記録を全員分リセットしたいときは SAVE の数字を上げる（古い記録は次に開いたとき消える）。ステージの配置を変えると、そのステージの記録だけが新しくなる
  const SAVE = 'run.best.8.', keyOf = n => SAVE + hash(stages[n].rows.join());
  try { Object.keys(localStorage).filter(k => k.startsWith('run.best.') && !k.startsWith(SAVE)).forEach(k => localStorage.removeItem(k)); } catch (e) {}

  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
  const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  // 選んでいる主人公。0 = 疲れたサラリーマン、1 = やる気のないOL。速さなどの性能は同じで、記録も共通
  const CAST = 2;
  G.who = clamp(Math.floor(+load('run.who')) || 0, 0, CAST - 1);
  function cast(n) { if (n === G.who || n < 0 || n >= CAST) return false; G.who = n; store('run.who', n); return true; }
  // ステージごとの自己ベスト。rem: 残り時間、time: 完走タイム、rec と ghost: ゴースト、who: そのときの主人公、splits: 各駅を通ったときに使っていた時間
  // 残り時間で持つので、制限時間（limit）を変えたら、その差だけ直す
  G.bests = stages.map((q, n) => {
    const b = load(keyOf(n)); if (!b) return null;
    for (const k of ['rem', 'ghostRem']) b[k] += q.limit - b.limit;
    b.limit = q.limit; return b;
  });
  const save = () => { G.bests[G.stage] = Object.assign(G.best, { limit: course.limit }); store(keyOf(G.stage), G.best); };
  // 開いているいちばん先のステージと、選んでいるステージ（どちらも 0 から）
  const known = k => clamp(Math.floor(+load(k)) || 0, 0, stages.length - 1);
  G.open = known('run.open'); G.stage = Math.min(known('run.stage'), G.open);
  function enter(n) { G.stage = n; SIM.setStage(n); G.best = G.bests[n]; store('run.stage', n); }
  function unlock(n) { G.open = n; store('run.open', n); }
  enter(G.stage);
  G.ghostOn = true;
  try { G.ghostOn = localStorage.getItem('run.ghost') !== '0'; } catch (e) {}
  // 導入のオフィスを見たか。見たあとは、題名から始める（index.html?intro なら毎回オフィスから）
  G.seen = load('run.intro') === 1 && !new URLSearchParams(location.search).has('intro');
  function sawIntro() { G.seen = true; store('run.intro', 1); }
  G.ghostRec = null; G.ghostWho = 0;
  function ghostAt() {
    if (!G.ghostRec || !G.ghostOn || G.mode === 'ready' || G.mode === 'count') return null;
    const f = RUN.raceT() * 30, i = Math.floor(f), n = G.ghostRec.length - 1;
    if (i >= n) {
      const p = G.ghostRec[n], v = Math.max(3, (p[0] - G.ghostRec[n - 1][0]) * 30), d = Math.max(0.5, course.length + 2.2 - p[0]);
      const q = Math.min((f - n) / 30, 2 * d / v), y = Math.max(0, p[1] - 8 * q), end = q >= 2 * d / v;
      return [p[0] + v * q - v * v / (4 * d) * q * q, y, p[2], end ? 4 : y > 0 ? 1 : 0, p[4]];
    }
    const a = G.ghostRec[i], b = G.ghostRec[i + 1], t = f - i;
    let hit = i; while (a[3] === 2 && hit > 0 && G.ghostRec[hit - 1][3] === 2) hit--;   // 転び始めたコマ
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), a[3], a[4], clamp((f - hit) / 30 / C.STUN, 0, 1)];
  }

  Object.assign(RUN, { CAST, cast, sawIntro, save, ghostAt, enter, unlock });
})(window.RUN);
