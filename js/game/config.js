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
    stoneA: '#282236', stoneB: '#332C45', stoneEdge: '#191426',
    shade: '#05030A', band: '#0C0815', bandEdge: '#5B4B75',
    soul: '#5EF2E8', soulDeep: '#1A798A', soulDim: '#274E5E',
    blood: '#E0243C', bloodDark: '#6A0C1C',
    slow: '#5A0E22', slowWave: '#DF3C59',
    boost: '#B87212', boostGlow: '#FFF0A6',
    pad: '#7C20C9', padGlow: '#E8B8FF',
    board: '#EDE4D3',
    pit: '#040308', pitWall: '#201830',
    cloak: '#141022', cloakInner: '#231A38', cloakRim: '#C8D6E8',
    vermilion: '#EA2B3F', vermilionDark: '#991225', gold: '#FFD15C', skin: '#F6DCC4',
    jersey: '#3CA36B', shorts: '#2A3759', helmet: '#F5CD42', helmetShade: '#C79B1E',
    padGear: '#FF7838', padStrap: '#242A3B', goggle: '#8BE8FF',
    metal: '#E2ECF7', metalShade: '#7B8A9E',
    hero: '#EA2B3F',
    tiers: ['#E0243C', '#B66BFF', '#FF9A3C', '#F4EDE1'],   // 死神の段ごとの目と衣の光
  };
  const FONT = 'Georgia,"Times New Roman","Palatino Linotype",serif';
  const D = 77, SH = 24, S = Math.hypot(D, SH), RISE = 54;   // 1タイルの奥行・ずれ・横・高さ (px)
  const F = 1.3, SX = 31, SY = 13;                        // 主人公と骨ボードの倍率、影の大きさ
  const TOP = 158, STOP = 4;                              // 奥の死神追走エリアの高さ (px)、ゴール後に流れる距離 (タイル)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  function mix(a, b, t) {
    const p = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)), x = p(a), y = p(b);
    return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join()})`;
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const COUNT_STEP = 0.7;   // スタートカウントダウン 1拍の実時間（秒）
  const SPLIT_SHOW = 1.6;   // 駅で自己ベストとの差を出しておく実時間（秒）
  const STRIKE = 0.1;       // カウントダウンが 0 になってから、死神が鎌を振り下ろすまでの実時間（秒）
  const SPOILS = { AT: 0.9, EACH: 1.5 };   // 鎌を受け取る場面: 力こぶから始まるまでと、1本ごとの実時間（秒）
  const BTN = 68, DEAD = 10, REACH = 20;

  Object.assign(RUN, { D, TOP, S, SH, RISE, lerp, COL, calm, STOP, BTN, clamp, REACH, DEAD, COUNT_STEP, SPLIT_SHOW, SPOILS, STRIKE, mix, F, SX, SY, FONT });
})(window.RUN);
