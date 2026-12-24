// 遅い端末では3Dの解像度を自動で下げる
(function (S3) {
  'use strict';
  const STEPS = [1, 0.8, 0.65, 0.5];   // 解像度の倍率
  const SLOW = 21;                     // 1コマの平均がこれより長ければ下げる（ミリ秒。約48fps）
  const COUNT = 90, GAP = 150;         // 何コマごとに判定するか、これより長い間は別のタブなどとみなして無視
  let step = 0, n = 0, sum = 0, before = 0, done = false;
  S3.quality = STEPS[0];

  // 毎コマ呼ぶ。倍率を変えたときだけ true
  function watchSpeed(ms) {
    if (done || !(ms > 0) || ms > GAP) return false;
    sum += ms;
    if (++n < COUNT) return false;
    const avg = sum / n; n = sum = 0;
    if (before && avg > before * 0.93) { step--; done = true; }        // 下げても速くならない（省電力で30fpsに固定など）なら戻して終わり
    else if (avg > SLOW && step < STEPS.length - 1) { step++; before = avg; }
    else { before = 0; return false; }
    S3.quality = STEPS[step];
    return true;
  }

  Object.assign(S3, { watchSpeed });
})(window.STAGE3D);
