# UNDERWORLD ESCAPE

- `index.html` … 3D版（正式版）。`index.html?fps` で1秒あたりの描画回数を表示。WebGL が使えない端末では自動で2D版の絵になる
- `2d.html` … 2D版

ビルドは不要。HTML を開けばそのまま動く。

## どこを直すか

| 直したいもの | ファイル |
|---|---|
| コースの配置、速さ、ジャンプなどの物理 | `js/sim.js` |
| 効果音、BGM | `js/audio.js` |
| 色、寸法 | `js/game/config.js` |
| キー、タッチ、ゲームパッド | `js/game/input.js` |
| 出来事ごとの音と演出（火花、揺れなど） | `js/game/update.js` |
| 主人公の姿勢（2D版と3D版で共通） | `js/game/pose.js` |
| 自己ベスト、ゴースト | `js/game/record.js` |
| 駅ごと、区間ごとの自己ベストとの差 | 計算は `js/game/state.js` の `passStation` と `segmentGains`、表示は `js/draw2d/ui.js` |
| 死神の速さ、段の数、区間ごとの速さの調整 | `js/sim.js` の `TIERS` `CHASE`、色は `js/game/config.js` の `COL.tiers`（数をそろえる）、次の死神への切り替わりは `js/game/state.js`、鎌の場面は `js/draw2d/tiers.js` |
| 死神に追いつかれたとき | 判定は `js/game/update.js` の `reaperLead`、鎌を振る場面は `js/game/state.js` の `strike` |
| 死神との差、地図、結果の表示 | `js/draw2d/ui.js`、オプションは `menu.js`、図記号は `icons.js` |
| 2D版の絵 | `js/draw2d/` の `sky` `reaper` `floor` `props` `figure` |
| 3D版の材質、光り方 | `js/draw3d/materials.js` |
| 3D版の床、遠景の並べ方 | `js/draw3d/ground.js` |
| 3D版の障害物、小物、死神、主人公の動き | `js/draw3d/` の `hurdles` `items` `reaper` `hero` |
| 3Dモデルの形と色 | `tools/build_stage.py`（Blender で実行し、`models/` に書き出す） |
| 遅い端末での自動の画質調整 | `js/draw3d/quality.js` |

## つながり方

- 1コマの流れは `js/game/main.js`。進める（`update`）→ 描く（`render`）の順
- ゲーム側は `window.RUN` でつながる。状態は `RUN.G`、画面の大きさは `RUN.V`
- 3D側は `window.STAGE3D` でつながる。ゲーム側から渡すのは `js/draw3d/scene.js` が作る「このコマの様子」だけ
- ファイルは HTML に書いた順に読まれる。先に読んだファイルの関数は冒頭でまとめて受け取り、後のファイルの関数は `RUN.名前()` で呼ぶ
- ファイルを足したら、`index.html` と `2d.html` の両方に書く（`js/draw3d/` は `index.html` だけ）

## 確認

`node tools/check.js` … コースを完走できるかと、そのタイムを確認する。コースや物理を変えたら実行する

`vendor/three.js` を作り直す手順は `tools/three-entry.js` に書いてある
