# 帰りたい

- `index.html` … ゲーム本体。`index.html?fps` で1秒あたりの描画回数を表示。WebGL が使えない端末では遊べず、その案内を出す。`index.html?intro` で、導入を毎回オフィスの場面から、`index.html?ending` で、結末をすぐに見られる

ビルドは不要。HTML を開けばそのまま動く。

## どこを直すか

| 直したいもの | ファイル |
|---|---|
| ステージの配置と数（`STAGES`。前から3つずつが1エリア）、速さ、ジャンプなどの物理 | `js/sim.js` |
| 効果音、BGM | `js/audio.js` |
| 色、寸法 | `js/game/config.js` |
| キー、タッチ、ゲームパッド | `js/game/input.js` |
| 出来事ごとの音と演出（火花、揺れなど） | `js/game/update.js` |
| 主人公の姿勢（ふだんの疲れた走り、ドリンク中の全力疾走、待っている間のため息や居眠り） | `js/game/pose.js`。3D専用の姿勢と、メガネ・カバン・ネクタイの付け方は `js/draw3d/hero.js` |
| 主人公の選択 | マップの札は `js/draw2d/map.js` の `castBox` `drawCast`、マップの主人公を3Dで描くところは同じファイルの `shoot` と `js/draw3d/stage.js` の `portraits`、選ぶ操作は `js/game/input.js` の `change`、保存は `js/game/record.js` の `cast`。`G.who` が 0 ならサラリーマン、1 ならOL。性能と記録は共通 |
| OLの動き（上を向いた顔、ぶらぶらする手足） | `js/game/pose.js` の `limpPose` |
| 主人公の顔と服 | `tools/build_stage.py` の `hero_`（サラリーマン）と `ol_`（OL）で始まる関数。コースとマップで同じ3Dモデルを使う。オプションに出るゴーストの印は `js/draw2d/figure.js` |
| 分かれ道（沼と骨ボード / ドリンクとハードル・穴） | `js/sim.js` の `fork`。`node tools/check.js` の「fork at」の行に、ルートごとの時間が出る |
| 自己ベスト、ゴースト | `js/game/record.js` |
| 駅ごと、区間ごとの自己ベストとの差 | 計算は `js/game/state.js` の `passStation` と `segmentGains`、表示は `js/draw2d/ui.js` |
| 制限時間 | `js/sim.js` の `STAGES` の `limit`（ステージごとの秒数） |
| ステージを選ぶマップ、時間切れの札 | 絵は `js/draw2d/map.js`（島の位置は `WIDE` `TALL`、エリアごとの色は `TONES`、エリアを移る矢印は `areaBox` `drawAreas`）。`STAGES` に足せば、エリアもマップに増える。選ぶ・出発する処理は `js/game/state.js` の `openMap` `pick` `depart`、次が開く場面の長さは `js/game/config.js` の `SHOW`、ゴールしてからマップへ移るまでの長さは `WIN_SHOW`、開いたステージの保存は `js/game/record.js` |
| 導入（オフィスで居眠り → 題名 → 目を開けると地獄） | 絵と題名は `js/draw2d/intro.js`、場面の長さは `js/game/config.js` の `INTRO`、進める処理は `js/game/state.js` の `openIntro` `nextIntro`。オフィスは初回だけで、見たかどうかの保存は `js/game/record.js` の `sawIntro` |
| 結末（最後のステージのゴール後。朝のオフィスで目を覚ます → 出ていく →「帰ろう」） | 絵と言葉は `js/draw2d/intro.js` の `drawEnding`（動きの時刻は `RISE`）、場面の長さは `js/game/config.js` の `ENDING`、進める処理は `js/game/state.js` の `openEnding` `nextEnding` `leaveGoal` |
| ドリンクのパワーアップ | 長さと速さは `js/sim.js` の `POWER_DUR` `POWER_RUN`、置き場所は `STAGES` の `o`、なぎ倒したハードルの飛び方は `js/draw3d/hurdles.js` の `fling`、残りの表示は `js/draw2d/ui.js` |
| 時間切れ（魂が抜ける場面） | 倒れるところは `js/game/update.js` の `stayDown`、昇る魂の動きは `js/draw2d/hero.js` の `soulLook`、体とつなぐ尾は `js/draw3d/hero.js` の `layCord`、残り何秒から数えるかは `js/game/state.js` の `lastSecs`、大きな数字は `js/draw2d/ui.js` の `bigCount`（スタートの 3, 2, 1 と共通） |
| ドリンクの缶の形と色 | 形は `tools/build_stage.py` の `drink`、置き方と後光は `js/draw3d/items.js`、残り時間の横に出る「魂」の缶は `js/draw2d/icons.js` の `drinkIcon` |
| 時間切れで抜ける魂の陰影 | `js/draw3d/materials.js` の `SOUL_LIGHT` |
| 残り時間、進み具合の線の表示 | `js/draw2d/ui.js`、オプションは `menu.js`、図記号は `icons.js` |
| 空と月、火花、オプションのゴーストの印 | `js/draw2d/` の `sky` `effects` `figure` |
| 材質、光り方 | `js/draw3d/materials.js` |
| 床、遠景の並べ方 | `js/draw3d/ground.js` |
| 障害物、小物、主人公の動き | `js/draw3d/` の `hurdles` `items` `hero` |
| 3Dモデルの形と色 | `tools/build_stage.py`（Blender で実行し、`models/` に書き出す）。死神のモデルも残っているが、いまは使わない |
| 遅い端末での自動の画質調整 | `js/draw3d/quality.js` |

## つながり方

- 1コマの流れは `js/game/main.js`。進める（`update`）→ 描く（`render`）の順
- ゲーム側は `window.RUN` でつながる。状態は `RUN.G`、画面の大きさは `RUN.V`
- 3D側は `window.STAGE3D` でつながる。ゲーム側から渡すのは `js/draw3d/scene.js` が作る「このコマの様子」だけ
- ファイルは HTML に書いた順に読まれる。先に読んだファイルの関数は冒頭でまとめて受け取り、後のファイルの関数は `RUN.名前()` で呼ぶ
- `SIM.course` は、いま走っているステージ。ステージを替えると中身が入れ替わるので、値を控えずにそのつど読む
- ファイルを足したら、`index.html` にも書く

## 確認

`node tools/check.js` … ステージごとに、完走できるか、そのタイムと残り時間を確認する（全9ステージで約6分）。配置や物理を変えたら実行する。`node tools/check.js 2` なら走りの計測はステージ2だけ

`vendor/three.js` を作り直す手順は `tools/three-entry.js` に書いてある
