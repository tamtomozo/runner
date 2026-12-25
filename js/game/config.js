// 色・寸法・共通の計算。見た目の調整値はここ
//
// ゲーム側のファイルは window.RUN を通してつながる。
//   RUN.G  ゲームの状態（js/game/state.js に一覧）
//   RUN.V  画面の状態: W, H = 画面の広さ (px, 縮尺前)、k = 縮尺、u = 1/縮尺、fy = 床の手前の縁、oy = 上へ跳んだときのずらし
//   そのほかは各ファイルの最後の Object.assign で公開した関数と値
window.RUN = { G: {}, V: {} };
(function (RUN) {
  'use strict';

  const COL = {
    ink: '#090710', white: '#F4EDE1', bone: '#EDE4D3', boneShade: '#A99C88',
    void: '#110C1D', skyHot: '#2B091A', horizon: '#231736', horizonHot: '#4A1024',
    moon: '#F3E5CE', moonHot: '#D92638',
    shade: '#05030A', band: '#0C0815', bandEdge: '#5B4B75',
    soul: '#5EF2E8',
    blood: '#E0243C',
    slow: '#5A0E22', slowWave: '#DF3C59',
    boostGlow: '#FFF0A6',
    pad: '#7C20C9', padGlow: '#E8B8FF',
    pit: '#040308',
    vermilion: '#EA2B3F', gold: '#FFD15C', skin: '#E9D3BC',
    suit: '#6A80B4', suitShade: '#46588A', pants: '#52659A', hair: '#2C2838', tie: '#D8334A',
    shoe: '#9A5B34', bag: '#A86A3A', bagShade: '#6E4224', sheet: '#8FDCF4', bruise: '#7E5A86',
    cardi: '#6FCBAE', cardiShade: '#469C84', skirt: '#5E6A9C', tights: '#D2A68E', sandal: '#F08CA8', olHair: '#8C5640', cord: '#35B4E6', shop: '#2FA866',
  };
  const FONT = 'Georgia,"Times New Roman","Palatino Linotype",serif';
  const D = 77, SH = 24, S = Math.hypot(D, SH), RISE = 54;   // 1タイルの奥行・ずれ・横・高さ (px)
  const F = 1.3;                                          // 主人公の倍率
  const TOP = 158, STOP = 4;                              // 奥の空き地と空の高さ (px)、ゴール後に流れる距離 (タイル)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  function mix(a, b, t) {
    const p = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)), x = p(a), y = p(b);
    return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join()})`;
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const COUNT_STEP = 0.7;   // スタートカウントダウン 1拍の実時間（秒）
  const SPLIT_SHOW = 1.6;   // 駅で自己ベストとの差を出しておく実時間（秒）
  const WIN_SHOW = 3.5;     // ゴールのポーズを見せてから、マップへ移るまでの実時間（秒）
  const SHOW = { BRIDGE: 0.9, LOCK: 1.15, END: 1.7 };   // マップで次のステージが開く場面: 橋が架かる、錠が外れる、終わるまでの実時間（秒）
  const BTN = 68, DEAD = 10, REACH = 20;

  Object.assign(RUN, { D, TOP, S, SH, RISE, lerp, COL, calm, STOP, BTN, clamp, REACH, DEAD, COUNT_STEP, SPLIT_SHOW, WIN_SHOW, SHOW, mix, F, FONT });
})(window.RUN);
