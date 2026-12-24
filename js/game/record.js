// 自己ベストとゴーストの保存・再生
(function (RUN) {
  'use strict';
  const { C, course } = SIM;
  const G = RUN.G, { lerp, clamp } = RUN;

  // 記録を全員分リセットしたいときは SAVE の数字を上げる（古い記録は次に開いたとき消える）
  const SAVE = 'run.best.6.', KEY = SAVE + hash(course.rows.join());
  try { Object.keys(localStorage).filter(k => k.startsWith('run.best.') && !k.startsWith(SAVE)).forEach(k => localStorage.removeItem(k)); } catch (e) {}

  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
  G.best = null;   // rem: 自己ベスト残り時間、time: 完走タイム、rec と ghost: ゴースト
  try { G.best = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (G.best && G.best.rec && !G.best.ghost) G.best.ghost = G.best.time;
  // 自己ベストは残り時間なので、カウントダウンの初期値を変えたら、その差だけ直す（limit のない記録は初期値 48 のころのもの）
  if (G.best) {
    const d = C.LIMIT - (G.best.limit || 48);
    for (const k of ['rem', 'ghostRem']) if (G.best[k] !== undefined) G.best[k] = Math.max(0, G.best[k] + d);
    G.best.limit = C.LIMIT;
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(G.best, { limit: C.LIMIT }))); } catch (e) {} };
  G.ghostOn = true;
  try { G.ghostOn = localStorage.getItem('run.ghost') !== '0'; } catch (e) {}
  G.ghostRec = null;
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

  Object.assign(RUN, { save, ghostAt });
})(window.RUN);
