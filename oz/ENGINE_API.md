# OZ Engine API

エンジンの資料の入口は `oz/README.md`。このドキュメントと分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）は公開 API の使い方を書き、README とこの3つでエンジンを使うゲーム（利用側）を実装できる。

## 1. 概要と使えるもの

利用側が `oz` から使えるのは次の7つだけである（3D の層の `Layer3D` は `oz/three` から使う。下の段落）。

```js
import { Engine, Scene, Assets, Sound, Storage, CanvasCache, Ui } from 'oz';
```

* `Engine` : 起動、開発モードの読み取り（3章）、シーンの操作、`timeScale` の読み書き、FPS の表示の出し入れと位置、FPS の値の読み取り（14章）、ボタンの登録、キーの状態の取得、バーチャルパッドの登録と状態の取得、今日の日付の読み取り（11章）
* `Scene` : シーンの基底クラス
* `Assets` : 画像と音声のロードと取得
* `Sound` : 音の再生と音量
* `Storage` : 設定の保存
* `CanvasCache` : 描く処理の焼き付け（25章）
* `Ui` : 窓と UI 部品（`oz/ENGINE_API_UI.md` 26章）

UI 部品（`Ui`）の26章は、分冊の `oz/ENGINE_API_UI.md` にある。章の番号は本書と分冊で通しで、このファイルは1〜25章と28章を持つ。UI 部品を使わない実装では、分冊を読まなくてよい。ピコピコ音のデータファイル（`.chip.json`）の形式は28章にあり、そのデータを書かない実装では読まなくてよい。

3D の層（`oz/three` の `Layer3D`）の27章は、分冊の `oz/ENGINE_API_THREE.md` にある。3D の層を使わないゲームでは読まなくてよい。

ブラウザの Canvas 2D と ES Modules で動く。3D の層（27章）を使うときは、WebGL 2（`oz/three/vendor/` に同梱の Three.js）も使う。ビルドは不要だが、実行には静的サーバが必要である（`file://` では ES Modules が動かない）。

## 2. `index.html` の書き方

```html
<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <title>Game</title>
  <!-- 3D の層を使うゲームは、JS で 'oz/three' を import する（oz/ENGINE_API_THREE.md 27章）。使わないなら何もしなくてよい。import しない限り three と oz/three のファイルは読み込まれない。import map は JSON なので、この中にコメントを書かない。 -->
  <script type="importmap">
    { "imports": { "oz": "./oz/index.js", "oz/three": "./oz/three/index.js", "three": "./oz/three/vendor/three.module.js", "assets/": "./assets/" } }
  </script>
  <style>
    html, body {
      margin: 0; height: 100%; background: #000; overflow: hidden;
      touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
    }
    body { display: flex; align-items: center; justify-content: center; }
    canvas { display: block; }
  </style>
</head>
<body>
  <canvas></canvas>
  <script type="module" src="./js/main.js"></script>
</body>
</html>
```

* import map の `oz/three`・`three` の行は 3D の層（27章）のためのもので、import しない限り読み込まれない。
* import map は JSON なのでコメントを書けない（書くと map 全体が無効になる）。説明は外の HTML のコメントに書く。
* canvas の表示サイズ（`style.width` / `style.height`）はエンジンが設定する。CSS で幅と高さを指定しないこと。
* canvas の画素数（`width`・`height` の属性）もエンジンが設定する（4章）。HTML で指定しても上書きされる。
* 中央寄せと黒い余白は、上の CSS で行う。
* `viewport` の `meta` は、スマートフォンでページが縮小表示されたり、2本の指で拡大されたりするのを止める。
* `html, body` の `touch-action: none` は、canvas の外の黒い余白でも、拡大とスクロールを止める。
* `user-select: none`（`-webkit-user-select: none` を含む）は、文字の選択を止める。`-webkit-touch-callout: none` は、長押しのメニューを止める。
* canvas の上では、エンジンが同じ種類のスタイルを設定する（16章）ので、`index.html` が違っても canvas の上では効く。

## 3. `Engine.start(config)`

エンジンを起動する。戻り値はない。2回呼ぶとエラーになる。設定が不正な場合も、項目名を含む `Error`（先頭に `[oz] Engine.start:`）を投げる。

| 項目 | 必須 | 既定値 | 内容 |
| --- | --- | --- | --- |
| `canvas` | 必須 | - | canvas 要素（`document.querySelector('canvas')` の結果が `null` ならエラー） |
| `width` | 必須 | - | 論理解像度の幅。正の有限数 |
| `height` | 必須 | - | 論理解像度の高さ。正の有限数 |
| `layers` | 必須 | - | レイヤー名の配列。空でない。奥から手前の順 |
| `scene` | 必須 | - | 最初のシーン。`Scene` のインスタンス（クラスそのものはエラー） |
| `tickRate` | 任意 | `60` | 1秒あたりの `update` のティック数。正の有限数 |
| `debug` | 任意 | `false` | 真なら開発モードで起動する（`Engine.debug` が `true` になる。下の「開発モード」）。真偽は `Boolean(...)` で解釈し、型の検証はしない |
| `virtualPad` | 任意 | `false` | 真ならバーチャルパッド（画面のスティックとボタン。24章）の仕組みを有効にする。真偽は `Boolean(...)` で解釈し、型の検証はしない |
| `integerScale` | 任意 | `false` | `true` なら表示を論理解像度の整数倍にする（2D と 3D の層の両方に効く。4章の「整数倍の表示」）。真偽以外はエラー |

最小の起動例:

```js
import { Engine, Scene } from 'oz';

Engine.start({
  canvas: document.querySelector('canvas'),
  width: 1280,
  height: 720,
  layers: ['main'],
  scene: new Scene(),
});
```

### 開発モード（`debug` と `Engine.debug`）

起動設定 `debug` は、開発モードで起動するかどうかを表す。ゲームは `Engine.debug` で読み、開発用の入口（開発用のキーやメニューの項目など）を出すかどうかを決める。

| API | 読み書き | 値 |
| --- | --- | --- |
| `Engine.debug` | 読み取りのみ | `true` / `false`（起動設定 `debug` の解釈と既定値は、上の起動設定の表を参照） |

* **読める時期:** `Engine.start` の後。最初のシーンの `init` の中でも読める。`Engine.start` の前に作るシーンの `constructor` では読めない（エラー）ので、`init` の中か、それより後に読む。
* **変わらない:** 値は `Engine.start` のときに決まり、その後は変わらない。変える方法は無い。
* **FPS の表示との関係:** 真なら FPS を表示した状態（左上）で、偽なら表示しない状態で始まる。起動した後の `Engine.fpsVisible`（14章）と `Engine.debug` は互いに影響しない。FPS の表示を消しても `Engine.debug` は変わらず、開発モードでなくても `Engine.fpsVisible` で FPS を表示できる。
* **ほかの動きは変わらない:** エンジンは、開発モードかどうかで、起動時の FPS の表示のほかの動き（FPS の計算、警告、`timeScale`、入力、描画など）を変えない。開発用の入口を隠すのはゲームである。
* **真にする条件:** エンジンは URL などを見ない。どういうときに `debug` を真にするかは、`Engine.start` を呼ぶ側が決めて渡す。

使い方の例（開発用のキーを、開発モードのときだけ受け付ける）:

```js
onKeyDown(code) {
  if (code === 'KeyF' && Engine.debug) Engine.fpsVisible = !Engine.fpsVisible;
}
```

エラー:

* **起動前に読む:** `Error`（`[oz] Engine.debug: Engine.start の前には使えません`）。
* **代入:** 起動の前後にかかわらず、strict モードのコード（ES Modules の中。ゲームのコードは常にこれ）では `TypeError` で、値は変わらない。strict でないコード（開発者ツールのコンソールなど）ではエラーにならず無視され、値は変わらない。
* フレーム処理の中でこれらのエラーを起こしたときは15章を参照。

## 4. 画面

* `width` / `height` が描画の座標（論理解像度）になる。原点は左上で、x は右、y は下へ増える。
* Canvas の画素数（`canvas.width`・`canvas.height`）は論理解像度と一致しない。エンジンが、既定では、表示の大きさ（CSS の画素数）に画面の画素密度（`devicePixelRatio`。上限 2）を掛けた大きさにし、ウィンドウの大きさが変わると追従させる。画素数そのものを起動設定で指定することはできない。`integerScale: true` のときは、論理解像度の整数倍の画素数になる（画素密度の上限 2 は当てない。下の「整数倍の表示」）。
* `draw` に渡す `ctx` には、論理座標で描けるように拡大の変換がエンジンによって設定されている。線と文字は画面の画素でくっきり描かれる。
* `ctx.canvas.width`・`ctx.canvas.height` を論理解像度として使わないこと。解像度は起動設定の `width`・`height` を使う（シーンに渡しておく）。
* `ctx.setTransform`・`ctx.resetTransform` で変換を初期化すると、論理座標が崩れる。変換を変えるときは、`save` と `restore` の中で `translate`・`rotate`・`scale` などを使うこと（13章、23章）。
* `getImageData`・`putImageData` のように画素を直接読み書きする操作は変換が効かず、画素数の座標になる。
* 表示は、既定では（`integerScale` を指定しないとき）ウィンドウに収まる最大の大きさに自動で合わせられる。縦横比は保たれ、ウィンドウの大きさを変えても追従する。`integerScale: true` のときは、下の「整数倍の表示」のとおり、収まる最大の整数倍の大きさになる。
* キャンバスは毎フレーム透明に消去される。シーンが描かない部分にはページの背景（上の CSS では黒）が見える。3D の層（27章）を使うときは 3D の層が見える。

### 整数倍の表示（`integerScale`）

ドット絵のゲームのために、起動設定 `integerScale: true` で、表示を論理解像度の整数倍にできる。2D の canvas にも、3D の層（27章）の canvas にも同じに効く。

* 倍率 n は、ウィンドウの大きさ × 画素密度（`devicePixelRatio`）が、論理解像度の何倍まで収まるかを切り捨てた整数。n が 1 以上なら、Canvas の画素数は論理解像度の n 倍（論理解像度が整数でないときは四捨五入）になり、表示の大きさは画素数 ÷ 画素密度（CSS の画素数。小数になることがある）になる。画素密度の上限 2 は当てない。画素密度が使えない値のときは 1 として扱う。
* ウィンドウに収まらない余りは、ページの背景になる。画像の拡大のなめらかさ（`imageSmoothingEnabled`）は変わらない。ドット絵をくっきり拡大する場合は、描く側で指定する。
* 1倍も収まらないとき（幅か高さの一方でも、ウィンドウの大きさ × 画素密度が論理解像度に足りないとき）は、既定の収め方（上）になる。判定に画素密度が入るので、画素密度 2 の画面（論理解像度 480 × 270）では、CSS の大きさで幅 240 未満か高さ 135 未満になるまで、n = 1 の整数倍のままである。

## 5. シーンの作り方

`Scene` を継承し、必要なメソッドだけを書く。書かなかったメソッドは何もしない。

| メソッド | 呼ばれるタイミング |
| --- | --- |
| `init()` | スタックに積まれた直後に1回 |
| `update(dt)` | 最前面のシーンだけ、ティックごとに（1フレームに0回以上） |
| `draw(ctx, layer, time)` | 毎フレーム、スタックの全シーンについてレイヤーごとに |
| `onPointer(pointer)` | ポインタ入力のとき、最前面のシーンだけ（16章） |
| `onWheel(wheel)` | canvas の上でマウスのホイールを回したとき、最前面のシーンだけ（16章「ホイール」） |
| `onKeyDown(code)` | キーを押した瞬間、最前面のシーンだけ（17章） |
| `destroy()` | スタックから外されたときに1回 |

* `new Scene()` は何も描かないシーンとして使える。
* シーンを積むたびに、新しいインスタンスを作ること（外したインスタンスを再利用しない）。

動くシーンの例:

```js
class MoveScene extends Scene {
  x = 0;

  update(dt) {
    this.x += dt * 0.1; // dt はミリ秒
  }

  draw(ctx, layer, time) {
    if (layer !== 'main') return;
    ctx.save();
    ctx.fillStyle = '#3498db';
    ctx.fillRect(this.x, 100, 200, 200);
    ctx.restore();
  }
}
```

## 6. シーンの操作

| API | 内容 |
| --- | --- |
| `Engine.changeScene(scene)` | スタックを全部外して、`scene` を1つ積む |
| `Engine.pushScene(scene)` | 最前面に `scene` を積む |
| `Engine.popScene()` | 最前面のシーンを外す |

* 引数が `Scene` のインスタンスでないとエラーになる（スタックは変更されない）。`Engine.start` の前に呼んでもエラーになる。
* 呼ばれる順序: `changeScene` は最前面から順に全シーンの `destroy()` を呼び、そのあと新しいシーンの `init()` を呼ぶ。`pushScene` は `init()` のみ、`popScene` は `destroy()` のみ呼ぶ。
* 積んだときの背面のシーンの `update`・`draw` は5章の表のとおり。戻すと背面のシーンの `update` が再開する。
* 積んだときの背面のシーンへの入力の届き方は5章の表、ボタンの反応は18章、バーチャルパッドの反応は24章を参照。戻すと再び届き、反応する。
* ポーズは専用APIではなく、ポーズ用のシーンを `pushScene` で積み、`popScene` で戻して作る。

## 7. 操作を呼んでよい場所

* 呼んでよい: `update`・`onPointer`・`onWheel`・`onKeyDown`・`onPress`（18章）の中と、フレーム処理の外（タイマー、`Assets.load` の完了など Promise の完了時）。
* 呼ばない: `draw`・`init`・`destroy` の中。実行時の検出はしないので、呼んだ場合の動作は保証されない。

## 8. 操作の直後の時間

シーンの操作があったフレームでは、残りのティックが回らない。次のフレームの経過時間も進まない。これにより、操作のあとに動きが飛ばない。フレーム処理の外で操作した場合は、次のフレームでティックが回らない。

入力の配信（`onPointer`・`onWheel`・`onKeyDown`・`onPress`）の中で操作した場合も同じで、そのフレームのティックは回らず、次のフレームの経過時間も進まない。そのフレームの残りの入力は、新しい最前面のシーンへ届く。

## 9. スタックが空のとき

* `popScene` などでスタックが空になってもエラーにならない。シーンのメソッドは何も呼ばれない。
* 空のスタックへの `popScene` は何もしない。
* 配る先のない入力は捨てられる。`Engine.isKeyDown` は使える。
* 画面の消去と、FPS の表示（14章）は続く。
* `pushScene` または `changeScene` で再開できる。

## 10. レイヤーの重なり方

`layers` の順に、奥から手前へ描かれる。各レイヤーについて、スタックの下のシーンから順に `draw` が呼ばれる。シーンの中で描く順序には左右されない。

`layers: ['bg', 'fg']`、スタックが `[A, B]`（B が最前面）の場合の `draw` の呼び出し順:

```text
A/bg → B/bg → A/fg → B/fg
```

3D の層（27章）を使うときは、すべてのレイヤーの奥に 3D の層が描かれ、2D が描かない部分から見える。

手前のシーン B の奥のレイヤー（`bg`）は、奥のシーン A の手前のレイヤー（`fg`）より先に描かれる。全体を覆いたいシーンは、手前のレイヤーに描くこと。

`draw` の呼び出しごとに `ctx.save()` / `ctx.restore()` で囲まれるので、`draw` の中で `ctx` の状態（`fillStyle` など）を変更しても、次の `draw` に影響しない。

## 11. 時間

* `update(dt)` の `dt` : 1ティックの長さ（ミリ秒、`1000 / tickRate`）。常に一定で、`timeScale` の影響を受けない。
* `draw` の `time` : 読み取り専用のオブジェクト。代入するとエラー（`TypeError`）になる。

| 項目 | 内容 |
| --- | --- |
| `time.realDelta` | 前フレームからの実時間の差（ミリ秒）。初回は `0` |
| `time.gameTime` | ゲーム内の累積時間（ミリ秒）。`timeScale` に応じて進む |
| `time.timeScale` | 現在の `timeScale` |

* 1フレームで進む時間の上限は5ティック分である。タブを裏に回してから戻しても、動きは飛ばない。`gameTime` も同じ上限に従う。`realDelta` は丸められず、実時間の差分がそのまま入る。

### 今日の日付（`Engine.today()`）

* `Engine.today()`（引数なし）は、端末の地域の時刻（地方時）での今日の日付を `{ year, month, day }` で返す。曜日・時・分は返さない。

| 項目 | 内容 |
| --- | --- |
| `year` | 西暦の年（整数） |
| `month` | 月（整数、1〜12） |
| `day` | 日（整数、1〜31） |

* 戻り値は毎回新しいオブジェクトで、読み取り専用である。代入するとエラー（`TypeError`）になる。
* 呼んだ時点の日付を返す（ためておかない）。ゲームを開いたまま日付が変わったら、呼び直すと新しい日付が返る。日付の変わりを知りたいゲームは、ときどき呼んで前の値と比べる。
* `Engine.start` の前でも後でも、`update`・`draw`・`init` などの中でも呼べ、エラーにならない（7章の「操作」には当たらない）。
* 地方時なので、端末の時計と時間帯の設定に従う。端末の時計を変えれば日付も変わる。
* 実の日付を知るための口である。動き・待ち時間・経過時間の計算には使わない（経過時間は `update(dt)` の `dt` と `draw` の `time` だけ）。`timeScale`・`gameTime` とは関係しない（`timeScale` を `0` にしても速めても、日付は変わらない）。
* 日付を差し替える口は無い。デイリーを別の日で試したいゲームは、ゲーム側で開発用の日付（例: `Engine.debug` のときだけ使う `{ year, month, day }`）を持ち、`Engine.today()` の代わりに使う。
* 日付の計算（何日後・曜日など）はゲーム側で行う（例: 引数のある `new Date(year, month - 1, day)` で作って計算する。引数のある `new Date(…)` は時間の取得に当たらない）。

使い方の例（今日の日付から種の整数を作る）:

```js
const { year, month, day } = Engine.today();
const seed = year * 10000 + month * 100 + day; // 2026年12月11日 → 20261211
```

## 12. `timeScale`

`Engine.timeScale` で読み書きする（`Engine.start` の後から使える）。

* 起動時の値は `1`（等速）である。小さくすると遅くなる。`0` なら `update` は呼ばれず、`draw` は続く。
* `0` のときの入力の届き方は19章を参照。再開には `onPointer`・`onWheel`・`onKeyDown`・`onPress` の中で値を戻せばよい。
* 入力の配信の中で変更した値は、次のフレームの時間から効く。変更したフレームは、蓄積済みの分の `update` が回ることがある。
* 負の値や数値以外を代入すると `RangeError` になる。
* 描画の補間はしない。小さくすると、動きはティック単位で段階的になる。
* 音は `timeScale` の影響を受けない（21章）。
* 3D の層（`oz/ENGINE_API_THREE.md` 27章）を使うときは、3D の層のカメラと不透明度の動きも `timeScale` に従う（27章「カメラ」の「動きの進み方」）。3D の層を使わないゲームには関係しない。

```js
Engine.timeScale = 0.5; // 半分の速さ
```

## 13. 動きの指針

* 動きは `update(dt)` で進める。`time.gameTime` は周期的な動き（`Math.sin` など）に使う。
* `update` の中で描画しない。`draw` の中でシーンの状態を変更しない。
* `draw` の中で `ctx` の状態を変更するときは、`ctx.save()` と `ctx.restore()` を対で使う。

## 14. FPS の表示

FPS（1秒あたりのフレーム数）を画面の四隅のどれかに表示でき、値をゲームから読める。表示は最前面（すべてのレイヤーとシーンの上）に出る。見た目（文字の大きさ・色・縁取り）は変えられない。

`Engine.start` の後から次の3つが使える。

| API | 読み書き | 値 | 既定 |
|---|---|---|---|
| `Engine.fpsVisible` | 読み書き | `true`（表示）/ `false`（非表示） | 起動時の `Engine.debug` と同じ値（3章「開発モード」） |
| `Engine.fps` | 読み取りのみ | 整数の FPS | `null` |
| `Engine.fpsPosition` | 読み書き | `'top-left'`・`'top-right'`・`'bottom-left'`・`'bottom-right'` | `'top-left'` |

* 起動時の表示と `Engine.debug` との関係は、3章「開発モード」を参照。位置は起動設定では指定できない（起動後に `Engine.fpsPosition` で変える）。

```js
// 毎フレームの draw で、FPS の値を読んで文字を描く（draw の中では読むだけ）
draw(ctx, layer, time) {
  if (layer !== 'main') return;
  const fps = Engine.fps; // 起動から約1秒は null
  ctx.fillText(fps === null ? 'FPS: --' : `FPS: ${fps}`, 20, 40);
}

// ボタンやキーの処理で、表示の出し入れと位置を変える
onKeyDown(code) {
  if (code === 'KeyF') Engine.fpsVisible = !Engine.fpsVisible;
  if (code === 'KeyG') Engine.fpsPosition = 'bottom-right';
}
```

### 値と表示

* **FPS の計算:** 約1秒ごとに、その間のフレーム数を経過時間で割り、四捨五入した整数にする。
* **値が変わる時期:** 約1秒に1回、各フレームの最後（`draw` の後）。1フレームの間（入力の配信・`update`・`draw`）は変わらないので、`draw` から読んでよい。
* **`null` の間:** 起動から最初の計算までの約1秒は `Engine.fps` が `null`。表示の `FPS: --` に当たる。
* **表示を消している間:** `Engine.fpsVisible` が `false` でも FPS の計算は続き、`Engine.fps` は更新される。
* **位置:** 四隅のどれか。隅からの距離はどの隅も同じ（論理座標で 8）で、右の隅は右寄せ、下の隅は下寄せで描くので、文字の長さが変わっても隅からの距離は変わらず、画面の外にはみ出さない。位置は論理解像度（`width`・`height`）に対して決まり、ウィンドウの大きさや画素の倍率が変わっても同じ隅に付く。

### 代入の効き方と場所

* `Engine.fpsVisible`・`Engine.fpsPosition` への代入は、次の表示から効く。入力の配信（`onPointer`・`onWheel`・`onKeyDown`・`onPress`）や `update` の中で代入した場合は、そのフレームの表示から効く。
* 代入してよい場所は、`update`・`onPointer`・`onWheel`・`onKeyDown`・`onPress` の中と、フレーム処理の外。`draw` の中では読むだけにする（13章）。

### エラー

* **起動前:** `Engine.fpsVisible`・`Engine.fps`・`Engine.fpsPosition` の読み書きは、3章「開発モード」の「エラー」と同じ `Error`（例: `[oz] Engine.fpsVisible: Engine.start の前には使えません`）。ただし `Engine.fps` への代入は、下の「`Engine.fps` への代入」を参照（読むと起動前は `Error`）。
* **`Engine.fpsVisible` に真偽値以外:** `RangeError`（例: `[oz] Engine.fpsVisible: true か false で指定してください: 1`）。値は変わらない。
* **`Engine.fpsPosition` に4つ以外:** `RangeError`（例: `[oz] Engine.fpsPosition: 'top-left'・'top-right'・'bottom-left'・'bottom-right' のどれかで指定してください: center`）。値は変わらない。
* **`Engine.fps` への代入:** 3章「開発モード」の「エラー」の「代入」と同じ。
* フレーム処理の中でこれらのエラーを起こしたときは15章を参照。

## 15. 例外

* フレーム処理の中（`update`・`draw`・`onPointer`・`onWheel`・`onKeyDown`・`onPress`、およびこれらから呼んだシーン操作による `init`・`destroy`）でシーンのメソッドまたはボタンの関数が例外を投げると、ループが止まり、コンソールにエラーが残る。
* フレーム処理の外（タイマー、Promise の完了時など）からのシーン操作で `init`・`destroy` が例外を投げた場合は、例外が呼び出し元へ伝わるだけで、ループは止まらない。そのときのスタックの状態:
  * `init` が失敗したシーンは、スタックに積まれたまま残る。次のフレームはティックが回らないので（8章）`update` は呼ばれず、`update` が呼ばれるのはその次のフレーム以降になる。ただし次のフレームでもティックの前に入力は配られるので、失敗したシーンが最前面なら、そのシーンの `onPointer`・`onWheel`・`onKeyDown`・ボタンの `onPress` は呼ばれることがある。`draw` も呼ばれる。
  * `destroy` が失敗したシーンは、`popScene`・`changeScene` のどちらでもスタックから外れている。
  * `changeScene` の途中で `destroy` が失敗すると、新しいシーンは積まれず、スタックは途中まで外れた状態で残る。
* `Engine.start` の中で最初のシーンの `init` が失敗した場合は、例外が `start` から投げられ、ループは始まらない。
* `Assets.image` のエラー（ロードされていない名前。20章）をフレーム処理の中で起こすと、シーンのメソッドの例外と同じくループが止まる。
* `Assets.load` は、ファイルの読み込みに失敗しても警告を出して続行する（20章）。
* `Sound.playSe`・`Sound.playBgm` のエラー（一覧にない名前など。21章）をフレーム処理の中で起こすと、シーンのメソッドの例外と同じくループが止まる。
* `Storage` のエラー（`open` の前の `get`・`set`、`defaults` にない名前、JSON にできない値など。22章）をフレーム処理の中で起こすと、シーンのメソッドの例外と同じくループが止まる。
* `CanvasCache` のエラー（引数の誤り、手放した焼き付けの使用など。25章）や、焼き付けの途中で描く処理が投げた例外をフレーム処理の中で起こすと、シーンのメソッドの例外と同じくループが止まる。

## 16. ポインタ入力

`onPointer(pointer)` の `pointer` は `{ type, x, y }` である。`type` は `'down'`・`'move'`・`'up'`、`x`・`y` は描画と同じ論理座標である。戻り値は使わない。

* 最前面のシーンだけに届く。
* マウス、タッチ、ペンを同じように扱う。主ボタンだけを扱い、右クリック、中クリックは扱わない。
* `onPointer` は単一ポインタである。バーチャルパッド（24章）が処理した指を除いて、パッドの外で押しているポインタが同時に2本以上あるときは、ほかに押しているポインタが無いときに押し始めた1本だけが、離すまで届く。そのあいだに押し始めたポインタは、離すまで届かない。
* バーチャルパッドを有効にした場合（`virtualPad`。3章）、タッチは指ごとに受け取る。パッドが処理した指の扱いは、24章「反応する条件と指の扱い」を参照。
* バーチャルパッドが反応する入力は、24章「反応する条件と指の扱い」を参照。
* 押さずにマウスを動かしても `'move'` が届く。連続した `'move'` は1フレームに1つにまとめられることがある。
* 押したまま canvas の外へ出ても `'up'` が届く。このとき `x`・`y` は論理解像度の範囲外の値になることがある。
* 押下の中断も `'up'` として届く。
* 入力は canvas の上でだけ受け取る。押さずに canvas の外（中央寄せで生じる余白を含む）を動かしたり、そこで押したりしても何も届かない。canvas の外で押してから canvas の上へ入ると、`'down'` のない `'move'` だけが届き、離しても `'up'` は届かない。
* タッチでページがスクロールや拡大をしないように、エンジンが canvas を設定する。あわせて、文字の選択が起きないようにする。
* タッチの長押しで出るメニューは、エンジンが止める。PC のマウスの右クリックのメニューは止めない。
* 座標がずれるので、canvas の CSS に `border`・`padding` を付けない。
* 押下を受けたシーンの操作で最前面のシーンが変わると、新しいシーンには `'down'` のない `'move'`・`'up'` が届くことがある。

```js
class DragScene extends Scene {
  x = 0;
  y = 0;
  dragging = false;

  onPointer({ type, x, y }) {
    if (type === 'down') this.dragging = true;
    if (type === 'up') this.dragging = false;
    if (this.dragging) {
      this.x = x;
      this.y = y;
    }
  }
}
```

### ホイール

`onWheel(wheel)` の `wheel` は `{ x, y, deltaY }` である。`x`・`y` はカーソルの位置（ポインタと同じ論理座標）、`deltaY` は回した量を論理座標の長さにしたもので、正なら下（中身の先の方）へ、負なら上へ回したことを表す。戻り値は使わない。

* 最前面のシーンだけに届く。`Scene` の `onWheel` は何もしないので、書かないシーンでは何も起きない。ホイールは `onPointer` には届かない（`type` は増えない）。
* 量の換算: ブラウザが渡す量の単位に合わせてエンジンが換算する。画素の単位なら、CSS 画素の長さを位置と同じ倍率で論理座標にする。行の単位なら1行を 40 CSS 画素として同じく換算する。ページの単位なら1ページを論理解像度の高さとする。1刻みの量はブラウザ・OS・マウスの設定で違う（土台の PC の表示で、1刻みがおよそ部品1つ分）。タッチパッドの細かい量は、そのまま換算して届く（間引き・ならし・慣性は無い）。
* 届かないもの: 横の量（`deltaX`）は扱わない。縦の量が 0 のホイールは届かない。Ctrl キーを押しながらのホイール（ブラウザの拡大、ノートPC のタッチパッドのピンチ）は届かず、ブラウザの拡大も止めない。
* それ以外のホイールは、canvas の上では、ブラウザの既定の動き（ページのスクロールなど）をエンジンが止める。シーンが `onWheel` を書いているかに関係なく止める。canvas の外（中央寄せで生じる余白を含む）のホイールは受け取らず、止めない。
* 同じフレームに続けて届いたホイールは、まとめずに、届いた数だけ `onWheel` が呼ばれる。
* ボタン（18章）とバーチャルパッド（24章）は、ホイールに反応しない。ポインタを押している最中（ボタンが消費した押下の最中を含む）も届く。
* ホイールは、音の最初の入力（21章）に数えない。
* UI 部品の窓のスクロールする領域をホイールで動かすときは、分冊 `oz/ENGINE_API_UI.md` 26章「ホイールでのスクロール」を参照。

```js
const MAX_SCROLL = 600; // 中身の高さ - 見える高さ

class ListScene extends Scene {
  scrollY = 0;

  onWheel({ deltaY }) {
    // 上端（0）・下端（MAX_SCROLL）で止める
    this.scrollY = Math.min(MAX_SCROLL, Math.max(0, this.scrollY + deltaY));
  }
}
```

## 17. キーボード入力

* キーは `KeyboardEvent.code` の文字列（`'Space'`、`'KeyA'`、`'Digit1'`、`'Escape'` など）で指定する。
* `onKeyDown(code)` は押した瞬間に、最前面のシーンだけに届く。キーリピートでは呼ばれない。
* `Engine.isKeyDown(code)` は押している間 `true` を返す。どのメソッドの中からでも呼べる（`Engine.start` の前はエラー）。値は入力を確定するときだけ変わり、1フレームの間は変わらない。
* 押してから離すまでが1フレームより短くても、`onKeyDown` は必ず呼ばれ、そのフレームの間は `isKeyDown` が `true` になり、次のフレームで `false` になる。
* `isKeyDown` は実時間のフレーム単位で変わるため、`timeScale` が小さいときは、ティックの間に押して離したキーが `update` から見えないことがある。取りこぼしたくない操作は `onKeyDown` を使う。
* バーチャルパッドを有効にしている場合のパッドのキーとの関係は、24章「キーとの関係」を参照。
* フォーカスが外れたときの扱いは、24章「キーとの関係」を参照。
* ブラウザの既定の動作（F5、F12 など）は止めない。

```js
class PlayerScene extends Scene {
  x = 0;
  jumps = 0;

  onKeyDown(code) {
    if (code === 'Space') this.jumps += 1;
  }

  update(dt) {
    if (Engine.isKeyDown('ArrowRight')) this.x += dt * 0.1;
  }
}
```

## 18. ボタン

`Engine.addButton(scene, { x, y, width, height, onPress })` でシーンにボタンを登録する。

| 項目 | 内容 |
| --- | --- |
| `x`, `y` | 矩形の左端と上端（論理座標）。有限の数値 |
| `width`, `height` | 矩形の幅と高さ。正の有限数 |
| `onPress` | 押されたときに引数なしで呼ばれる関数 |

* 不正な引数はエラーになる。`Engine.start` の前に呼んでもエラーになる。
* `init` の中で登録する。使える時期は、3章「開発モード（`debug` と `Engine.debug`）」の「読める時期」と同じ。
* バーチャルパッドが処理した指の扱いは、24章「反応する条件と指の扱い」を参照。
* ポインタの `'down'` の位置が矩形の内側なら `onPress()` が呼ばれる。その押下は、離すまでの `'move'`・`'up'` も含めて、シーンの `onPointer` に届かない。`onPress` の中でシーンが変わっても、新しいシーンにも届かない。
* 左端と上端を含み、右端と下端を含まない。重なっている場合は、後に登録したものだけが反応する。
* 反応するのは最前面のシーンのボタンだけである。背面になると反応せず、戻ると再び反応する。スタックから外れたシーンのボタンは反応しない。
* エンジンはボタンを描かない。利用側がシーンの `draw` で描く。
* 窓の中の部品のボタン（`addButton`）は、`oz/ENGINE_API_UI.md` 26章を参照。
* 削除、移動、有効無効の切り替えはできない。

```js
class MenuScene extends Scene {
  button = { x: 40, y: 600, width: 180, height: 80 };

  init() {
    Engine.addButton(this, {
      ...this.button,
      onPress: () => Engine.pushScene(new PauseScene()),
    });
  }

  draw(ctx, layer) {
    if (layer !== 'main') return;
    const { x, y, width, height } = this.button;
    ctx.save();
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(x, y, width, height);
    ctx.restore();
  }
}
```

## 19. 入力の届くタイミングと順序

* 入力は `timeScale` に関係なく毎フレーム1回、`update` の前に届く。`timeScale` が `0` の間も届き、スロー中も遅れない。
* `onPointer`・`onWheel`・`onKeyDown`・`onPress` は、`draw` の中やブラウザのイベントの中からは呼ばれない。
* 1フレームの順序: 時間を進める → 届いた順に入力を配る → `update` を0回以上 → `draw`。
* 入力を配る始めに、溜まったタッチの指を、そのときの最前面のシーンのバーチャルパッド（24章）へ振り分ける。パッドが処理した指の扱いは、24章「反応する条件と指の扱い」を参照。同じフレームの中でシーンが変わっても、振り分けは配る始めの最前面のシーンで行う。
* パッドのキー（`onKeyDown`・`isKeyDown` に現れるもの）は、その指のイベントがあった位置で、ほかの入力と届いた順を保って届く。
* ポインタはボタン → 最前面のシーンの順に、キーは最前面のシーンに届く。ホイールは最前面のシーンに届く（ボタン・パッドを通らない）。
* ホイールも、ほかの入力と届いた順を保って届く。ただし、ホイールをはさんだ連続した `'move'` は1つにまとめられ、まとめた `'move'` はホイールの後に届くことがある。

## 20. アセット

`Assets` で画像と音声をロードし、画像を名前で取り出す。`Assets` は `Engine.start` の前から使える（`Engine` の各操作と違い、前に呼んでもエラーにならない）。

| API | 内容 |
| --- | --- |
| `Assets.load({ images, sounds })` | 一覧の画像と音声をロードする。すべて終わると解決する Promise を返す（値は `undefined`） |
| `Assets.image(名前)` | ロード済みの画像を返す。`ctx.drawImage` に渡せる。`width`・`height` で元の画像の画素数を読める（縦横比を保った描画に使える） |
| `Assets.chipInfo(パスかデータ)` | ピコピコ音のデータの種類と誤りを調べる。`{ kind, error }` で解決する Promise を返す |

### `Assets.load`

* `images`・`sounds` は、名前をキーにしたオブジェクトである。どちらも省略できる（`{}` でもよい）。`images` の値はパス、`sounds` の値はパスかピコピコ音のデータ（次の「`sounds` の値」）。
* 何度呼んでもよい。同じ名前を再びロードすると、後に始めたロードの結果に置き換わる（先に終わった順ではない）。
  * ロード済みの名前の再ロード中は、完了するまで前のものを使う。
  * まだ完了していない名前の再ロード中は、未ロードとして扱う。先に始めたロードが先に終わっても同じである。
  * 再ロードが完了すると、新しいものを使う。再ロードが失敗すると、失敗の扱い（下記）に置き換わる。
  * 流れている BGM の名前を再ロードしても、流れている音はそのまま続く。
* `images` と `sounds` の名前は別々に管理する。同じ名前を両方に使ってよい。音声の名前は `Sound` で使う（21章）。
* パスはページ（`index.html`）からの相対パスで書く。import map の `assets/` は `import` にしか効かないので、ここでは使えない。
* スプライトJSは対象外である。`import` で読み込む（23章）。
* 進捗の通知はない。ロード中の表示はシーンで行う。

### `sounds` の値

音の書き方は3つあり、1つの一覧に混ぜて書ける。どれで読み込んでも、`Sound` では名前で鳴らす（21章）。ピコピコ音のデータには効果音と曲の2種類があり（28章の `kind`）、ファイルでもオブジェクトでも同じように書ける。

| 値 | 扱い |
| --- | --- |
| `.chip.json` で終わる文字列 | ピコピコ音のデータファイル（28章。効果音か曲）。読み込んで波形を計算する |
| そのほかの文字列 | 音声ファイル（mp3 など）のパス。読み込んでデコードする |
| オブジェクト | ピコピコ音のデータそのもの（28章と同じ形。効果音か曲）。波形を計算する |

* `.chip.json` かどうかは、文字列の末尾で見分ける。大文字小文字を区別し、`?v=1` などを後ろに付けたパスは当たらない（音声ファイルとして扱い、デコードに失敗する）。
* データファイルは、ブラウザのキャッシュを毎回サーバに確かめて読む（`fetch` の `cache: 'no-cache'`）。書き直したファイルは、読み込み直せば反映される。
* オブジェクトは、`Assets.load` を呼んだ時点の中身が使われる。呼んだ後にオブジェクトを書き換えても、その音は変わらない。変えた内容を鳴らすには、もう一度 `Assets.load` する。

```js
await Assets.load({
  sounds: {
    bgm: './assets/sounds/bgm.mp3',
    jump: './assets/sounds/jump.chip.json',
    beep: {
      format: 'oz-chip',
      formatVersion: 1,
      kind: 'se',
      parts: [{ wave: 'square', length: 80, pitch: 880, volume: 0.8 }],
    },
  },
});
```

### 引数が不正なとき

次の場合は何も始めず、`Error`（先頭に `[oz] Assets.load:`）で reject する。同期的な例外にはならない。

* 引数がオブジェクトでない（`undefined`・`null`・配列・数値など）
* `images`・`sounds` 以外の項目がある（`image:` のような書き間違いを見つけるため）
* `images`・`sounds` が、省略でもオブジェクトでもない（`null`・配列を含む）
* 名前が空文字列
* `images` の値が、空でない文字列でない
* `sounds` の値が、空でない文字列でもオブジェクトでもない（数値・配列・`null`・空文字列など）

`sounds` のオブジェクトの中身（ピコピコ音のデータ）は、ここでは調べない。誤りは、次の「読み込みの失敗」になる。

### 読み込みの失敗

* ファイルが読めない、画像として不正、音声をデコードできない、データファイルが JSON として読めない、ピコピコ音のデータに誤りがある（28章。オブジェクトで渡したものも同じ）、AudioContext が使えない、などの場合でも、Promise は失敗せず、読めた分で続行する。
* 失敗した画像・音ごとに、`[oz] Assets.load:` で始まる警告をコンソールに出す（名前とパスを含む。オブジェクトで渡した音は、パスの代わりに `渡されたデータ`）。理由が分かるときは後ろに付く。例: `[oz] Assets.load: "jump" (./assets/sounds/jump.chip.json) を読み込めませんでした (parts[0].duty: …)`
* 失敗した画像は、`Assets.image` が透明な1×1の画像（`width`・`height` は `1`）を返す。ページには追加されない。
* 失敗した音の扱いは、21章「読み込みに失敗した名前」を参照。

### 取得

`Assets.image(名前)` は、一覧にない名前や、ロードの終わっていない名前でエラーになる。

### データを調べる（`Assets.chipInfo`）

ピコピコ音のデータ（28章）の種類と誤りを、ロードせずに調べる。データの誤りを画面に出したいときなどに使う。

* 引数は1つで、`.chip.json` で終わるパス（ページからの相対パス）か、ピコピコ音のデータのオブジェクトである。
* 戻り値は、`{ kind, error }` で解決する Promise である。

| 場合 | `kind` | `error` |
| --- | --- | --- |
| 正しいデータ（効果音） | `'se'` | `null` |
| 正しいデータ（曲） | `'song'` | `null` |
| 誤りがある・読めない | `null` | 理由の文（`parts[0].duty: …`、`JSON として読めません: …`、`HTTP 404` など。`Assets.load` の警告のかっこの中と同じ文） |

* reject しない。引数の誤りも `error` で返る（`.chip.json` で終わらない文字列は、読みに行かない）。
* 調べるだけで、音として使えるようにはならない。鳴らすには `Assets.load` が要る。ロードした音にも影響しない。
* コンソールに警告を出さない。
* ファイルは `Assets.load` と同じく、ブラウザのキャッシュを毎回サーバに確かめて読む。オブジェクトは、呼んだ時点の中身を調べる。

```js
const { error } = await Assets.chipInfo('./assets/sounds/jump.chip.json');
if (error === null) {
  await Assets.load({ sounds: { jump: './assets/sounds/jump.chip.json' } });
}
```

### ロードの流れの例

ロード用のシーンの `init` で `Assets.load` を呼び、完了したら `Engine.changeScene` で本編へ切り替える。ロード中の表示は `draw` で行う。

```js
import { Engine, Scene, Assets } from 'oz';

class LoadScene extends Scene {
  init() {
    Assets.load({
      images: { player: './assets/images/player.png' },
      sounds: { jump: './assets/sounds/jump.mp3' },
    }).then(() => Engine.changeScene(new GameScene()));
  }

  draw(ctx, layer) {
    if (layer !== 'main') return;
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.font = '32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ロード中', 640, 360);
    ctx.restore();
  }
}

class GameScene extends Scene {
  draw(ctx, layer) {
    if (layer !== 'main') return;
    ctx.drawImage(Assets.image('player'), 0, 0);
  }
}
```

## 21. サウンド

`Sound` で SE と BGM を鳴らし、音量を変える。音は `Assets.load` の `sounds` に書いた名前で指定する（音声ファイルもピコピコ音のデータも同じ。20章）。一覧では SE と BGM を区別しない。`Sound` は `Engine.start` の前から使える（20章の `Assets` と同じ）。

| API | 内容 |
| --- | --- |
| `Sound.playSe(名前, { rate })` | SE を1回鳴らす。`rate` は再生速度（既定値 `1`） |
| `Sound.stopSe()` | 鳴っている SE をすべて止める |
| `Sound.playBgm(名前, { fadeMs, beforeLoopEndMs })` | BGM をループで流す。`fadeMs` はフェードインの長さ（ミリ秒、既定値 `0`）。`beforeLoopEndMs` はループの終わりの手前から鳴らすときの長さ（ミリ秒。省くと曲の頭から） |
| `Sound.stopBgm({ fadeMs })` | BGM を止める。`fadeMs` はフェードアウトの長さ（ミリ秒、既定値 `0`） |
| `Sound.masterVolume` | 全体の音量（読み書き） |
| `Sound.bgmVolume` | BGM の音量（読み書き） |
| `Sound.seVolume` | SE の音量（読み書き） |

### ピコピコ音のデータ

ピコピコ音のデータ（形式は 28章）には、効果音（`kind` が `"se"`）と曲（`"song"`）がある。どちらも `Assets.load` でロードして名前で鳴らす。

| 種類 | 鳴らし方 |
| --- | --- |
| 効果音 | 音声ファイルの SE と同じく `Sound.playSe(名前, { rate })` |
| 曲 | 音声ファイルの BGM と同じく `Sound.playBgm(名前, { fadeMs, beforeLoopEndMs })`。止めるのは `Sound.stopBgm` |

* 効果音の `rate` は、データから計算した波形の全体に効く。どのパート（矩形波もノイズも）も、高さと時間（`start`・`length`、`pitch`・`volume` の点の時刻）が一緒に変わる。
* 効果音は `playBgm` で流すためのものではない。
* 曲を `playBgm` すると、前奏（`start` から `loopStart` の手前まで）が最初の1回だけ鳴り、その後はループする部分（`loopStart` から `loopEnd` の手前まで）が途切れずに繰り返される。ループの終わりに残った余韻は、次の回の頭に重なって鳴る。
* 曲にも、クロスフェード、同じ名前の扱い、`beforeLoopEndMs`、BGM の音量など、「BGM」の節の決まりがそのまま当てはまる。効果音とは重ねて鳴らせる。
* 曲を `playSe` に渡すと、前奏から1回だけ鳴り、最後にループの頭が少し付いて（余韻の分）終わる。`rate` は効果音のためのもので、曲を BGM として流すときには指定できない。

```js
await Assets.load({ sounds: { field: './assets/sounds/field.chip.json' } });
// 最初の入力の後で
Sound.playBgm('field', { fadeMs: 500 });
```

### 曲の長さとロードの時間・メモリの目安

曲は、`Assets.load` のときに全体の波形を組み立てる。曲が長いほど、パートが多いほど、時間とメモリが増える。組み立てる間は画面の更新と入力が止まる。

| 曲の長さ | ロードの時間（4パート） | ロードの時間（5パート） | 波形のメモリ |
| --- | --- | --- | --- |
| 30秒 | 約 0.2〜0.25 秒 | 約 0.2〜0.35 秒 | 約 6 MB |
| 3分（曲の長さの上限） | 約 0.8〜1.2 秒 | 約 1.0〜1.7 秒 | 約 35 MB |

* 時間は、PC（AMD Ryzen 5 3600、Windows 11、Chrome 159 のヘッドレス、48000 Hz、手元のサーバ）で、全部のパートが休まず鳴る曲（4パートはビブラート1つ、5パートはビブラート2つ）を `Assets.load` した値（各10回の幅。ブラウザを起動して最初のロードは 30秒の曲で約 0.9 秒かかった）。端末とブラウザで変わり、性能の低い端末では長くなる。スマートフォンでは測っていないので、使う端末で確かめる。
* メモリは、波形1点が4バイト（48000 Hz で1秒あたり約 0.2 MB。余韻の分が足される）。ロードの途中は、一時的にこの約2倍を使う。
* 曲が複数あるときは、時間もメモリも曲ごとの値の合計になる。

### `Engine.start` を呼ばないページ

`Assets` と `Sound` は、`Engine.start` を呼ばないページ（音を確かめるだけのページなど）でも、この2つだけで使える。canvas もシーンも要らない。`import` は、ほかと同じく `oz` から行う（import map の `oz` の行が要る。2章）。取り込むには、`oz/` を丸ごとコピーし、`oz/index.js` から `Assets` と `Sound` だけを import する。

```html
<script type="importmap">
  { "imports": { "oz": "./oz/index.js" } }
</script>
<button>鳴らす</button>
<script type="module">
  import { Assets, Sound } from 'oz';

  await Assets.load({
    sounds: {
      beep: {
        format: 'oz-chip',
        formatVersion: 1,
        kind: 'se',
        parts: [{ wave: 'square', length: 80, pitch: 880, volume: 0.8 }],
      },
    },
  });
  document.querySelector('button').addEventListener('click', () => Sound.playSe('beep'));
</script>
```

下の「最初の入力まで」の決まりは、このページにも当てはまる。`Sound` が入力に数えるのは `pointerdown`・`pointerup`・`keydown`（`Escape` 以外）だけなので、ファイルをページに落とす（ドロップする）操作だけでは音は鳴らない。一度クリックするかキーを押す必要がある。

### SE

* 呼ぶと最初から鳴る。同じ SE を重ねて鳴らせる。
* 一覧にない名前や、ロードの終わっていない名前はエラーになる。
* `rate` はその1回の再生速度で、音程と長さが一緒に変わる。`1` で元の高さ、`2` で1オクターブ上になり長さは半分、`0.5` で1オクターブ下になり長さは2倍。
* 第2引数を省いたときは `1`。
* `rate` は `0` より大きい有限数で、そうでなければ（`0` 以下、`NaN`、`Infinity`、数値以外）`RangeError` になり、音は鳴らない。
* 半音単位で上げ下げするときは `rate = 2 ** (半音の数 / 12)` で計算できる。
* 重ねて鳴らす SE のそれぞれに、別の `rate` を指定できる。
* `Sound.stopSe()` は、`playSe` で鳴らした音をすべて止める（音声ファイルもピコピコ音のデータも同じ）。BGM は止めない。
* `stopSe` はプツッと鳴らないように、ごく短く音量を下げてから止める。何も鳴っていなければ何もしない。止めた直後の `playSe` は、普通に新しく鳴る。
* 特定の1つの SE だけを止める方法はない。

```js
let step = 0;

// 鳴らすたびに半音ずつ高くする
function playNext() {
  Sound.playSe('se', { rate: 2 ** (step / 12) });
  step += 1;
}
```

### BGM

* `fadeMs` は `0` 以上の有限数で、そうでなければ `RangeError` になる（`playBgm`・`stopBgm` とも）。
* 流れている曲と同じ名前の `playBgm` は何もしない（フェードインの途中でも同じ）。そのため、シーンをまたいで流し続けられる。
* 別の曲を `playBgm` すると、前の曲がフェードアウトし、新しい曲がフェードインするクロスフェードになる（長さはどちらも新しい曲の `fadeMs`）。
* フェードアウト中の曲の名前を `playBgm` すると、その曲が頭から（`beforeLoopEndMs` を書けばその位置から）新しく流れ始める（フェードアウト中の音はそのまま消える）。
* フェードインの途中で `stopBgm` を呼んでも、音量は飛ばず、その時点の音量からフェードアウトする。
* BGM が流れていないときの `stopBgm` は何もしない。
* 一覧にない名前や、ロードの終わっていない名前の扱いは「SE」と同じ。

#### ループの終わりの手前から鳴らす（`beforeLoopEndMs`）

`playBgm` の `beforeLoopEndMs` を書くと、ループの終わりのそのミリ秒手前から鳴り始め、ループの終わりに来たら、いつもどおりループする。つなぎ目を確かめるときなどに使う。

```js
// ループの終わりの3秒手前から流す
Sound.playBgm('field', { beforeLoopEndMs: 3000 });
```

* ループの終わりは、ピコピコ音の曲ではループする部分の終わり（28章の `loopEnd` の手前まで。次の回の頭に重なる余韻の長さは含めない）、音声ファイル（と効果音）では音の終わりである。
* `0` 以上の有限数で、そうでなければ（負の数、`NaN`、`Infinity`、数値以外）`RangeError` になる。新しい曲は鳴らず、流れている曲はそのまま続く。
* ループする部分（音声ファイルと効果音では全体）より長い値を指定すると、曲の頭（前奏があれば前奏）から鳴る。
* `0` はループの終わりそのもので、続けてループの頭が聞こえる。
* 省いたときは、曲の頭から鳴る。
* 流れている曲と同じ名前の `playBgm` は、`beforeLoopEndMs` を書いても何もしない。流れている曲を別の位置から聞き直すには、`stopBgm` を呼んでから `playBgm` する。
* `fadeMs` と一緒に指定できる。

### 読み込みに失敗した名前

`Assets.load` で読み込みに失敗した名前の `playSe`・`playBgm` は、エラーにならず何もしない。流れている BGM があれば、そのまま続く。ただし、読み込みに失敗した名前でも、`rate`・`fadeMs`・`beforeLoopEndMs` の確認（「SE」「BGM」の節）は行う。

### 音量

* `0`〜`1` の数値で、既定値は `1`。範囲外と数値以外（`NaN`・文字列・`null` など）は `RangeError` になり、値は変わらない。
* 再生中の音にもすぐ効く。BGM のフェードとは掛け合わされる。
* ロードの前から設定できる。
* ミュートは `Sound.masterVolume = 0` で行う。

### AudioContext

AudioContext は、最初に音（音声ファイルかピコピコ音のデータ）を読み込むときに作られる。音を使わないゲームでは作られない。

### 時間

音は実時間で進む。`timeScale` やポーズ用のシーンの影響を受けず、`timeScale` が `0` でも BGM とフェードは進む。PC のブラウザでは、タブを裏に回しても止まらない。スマートフォンでは、電話の着信、他のアプリへの切り替え、画面のロックなどで、ブラウザが音を止めることがある。再開については次の「ブラウザが音を止めたとき」を参照。

### ブラウザが音を止めたとき

* 止まったあとの次の入力（画面に触れる、クリック、`Escape` 以外のキー。canvas の外でもよい）で再開する。ブラウザが自分で再開することもあり、そのときは入力なしに鳴り始める。エンジンは入力なしに再開を試みない。
* 流れていた BGM は、止まった位置から続きが鳴る。フェードも再開後に続きが進む。
* 止まっている間の `playSe` は捨てる（エラーにしない）。再開のための入力への反応の中で呼んだ分も、再開が終わる前なら捨てられることがある。
* 止まっている間の `stopSe` は受け付ける。再開後に、止めた SE の続きは鳴らない（再開の直後に、ごく短く残ることがある）。
* 止まっている間の `playBgm`・`stopBgm` は受け付け、再開後にその結果の状態で鳴る（例: 止まっている間に別の曲を `playBgm` すると、再開後にその曲が流れる）。
* 名前の確認と `fadeMs`・`beforeLoopEndMs`・`rate` の確認は、止まっている間も行う。
* 「最初の入力まで」（最初の入力より前の扱い）とは別の話である。

### 最初の入力まで

ブラウザの制限で、ユーザーの入力があるまで音は鳴らせない。

* 最初の入力より前の `playSe`・`playBgm` は、エラーにせず捨てる。入力のあとに鳴らし直すことはしない。
* 名前の確認（一覧にない名前のエラー）と `fadeMs`・`beforeLoopEndMs`・`rate` の確認は、入力の前でも行う。
* `Escape` キーは入力に数えない。
* マウスのホイールも入力に数えない（`onWheel` の中で鳴らしても、最初の入力の前は鳴らない）。
* 最初の入力そのものへの反応（`onPointer` の `'down'`、`onKeyDown`）の中で呼んだ分は鳴る。タッチの押下では、ブラウザによっては鳴り始めが指を離すときになる（「タッチの最初の押下」を参照）。
* canvas の外での入力でも、解除される。
* BGM を流したいゲームは、最初の入力への反応の中で `playBgm` を呼ぶ。同じ曲の `playBgm` の扱い（「BGM」の節）により、毎回呼んでよい。ボタンが消費した押下はシーンに届かない（18章）ので、必要ならボタンの `onPress` の中でも呼ぶ。`onPress` の中で呼んだ分も、最初の入力そのものへの反応として鳴る。
* 最初の入力を受けるだけの画面（土台の boot 画面のような、「TAP SCREEN」などを表示して、押す（離す）かキー（`Escape` 以外）を押すと次の画面へ進むだけの画面）を最初に置き、その画面を離れてから音を使う書き方もできる。この書き方なら、次の画面ではすぐ鳴らせる。次の画面の `init` で `playBgm` を呼んでよい。上の「最初の入力への反応の中で `playBgm` を呼ぶ」書き方と、どちらを選んでもよい。ロードが必要なゲームで、その画面自体で音を鳴らすなら、ロードを先に済ませる（読み込んでいない名前の音は鳴らせない）。その画面で音を鳴らす場合は「タッチの最初の押下」を参照。
* 入力の前に音声をロードすると、Chrome がコンソールに黄色の警告を出すことがある。エラーではなく、動作に影響しない。

```js
import { Engine, Scene, Sound } from 'oz';

class TitleScene extends Scene {
  onPointer({ type }) {
    if (type === 'down') Sound.playBgm('title', { fadeMs: 1000 });
  }

  onKeyDown(code) {
    Sound.playBgm('title', { fadeMs: 1000 });
    if (code === 'Space') Sound.playSe('decide');
  }
}

Sound.bgmVolume = 0.5; // ロードの前から設定できる
```

### タッチの最初の押下

タッチでは、指を離すまで音を出すことを認めないブラウザと、押した瞬間から認めるブラウザがある。Android の Chrome では指を離したときに鳴り、iPhone の Safari（iOS）では押した瞬間に鳴った。そのため、最初の入力がタッチの押下のときは、指を離すまで認めないブラウザで次のようになる。

* `onPointer` の `'down'` やボタンの `onPress` の中で呼んだ音は、捨てられずに鳴るが、指を離すまで認めないブラウザ（Android の Chrome、PC の Chrome のタッチの再現機能）では、鳴り始めは押した瞬間ではなく指を離したときになる。BGM も同じである（`onPress` と BGM は実機では確かめていない）。
* 押したままの間に `update` などから `playSe` を何度も呼ぶと、その分が指を離したときに重なって同時に鳴る。これは PC の Chrome のタッチの再現機能でだけ確かめた。実機では確かめていない。
* 2回目以降の押下では、呼んだときにすぐ鳴る。マウスでは、最初の押下でも呼んだときにすぐ鳴る。
* 実機で確かめたのは、最初に画面に触れた押下の `'down'` で呼んだ `playSe` が鳴る時期だけである。ほかの端末・ブラウザは確かめていない。

最初の入力を受けるだけの画面を最初に置き、その画面を離れてから音を使う書き方（「最初の入力まで」）にすれば、この節の影響（指を離すまで鳴らない、まとめて鳴る）を受けない。最初の入力を受ける画面で音を鳴らしてもよいが、鳴る時期はこの節のとおりブラウザによって遅れる。影響を受けないためには、その画面では音を鳴らさず、次の画面から鳴らす。

バーチャルパッド（24章）の指から生まれた `onKeyDown` が最初の入力になる場合も、パッドを最初の入力の画面に置かず、その画面を離れてからパッドのある画面へ進むことで避けられる。パッドの指が最初の入力になったときの鳴り方そのものは確かめていない。

### iPhone の消音スイッチ

iPhone では、本体の消音スイッチ（マナーモード）が入っていると、音が鳴らない。エンジンはこれに対応しない。消音スイッチが入っていても鳴らすための回避はしない。

## 22. セーブ

`Storage` で設定などの小さなデータを保存する。保存先はブラウザの `localStorage` である。`Storage` は `Engine.start` の前から使える（20章の `Assets` と同じ）。

| 操作 | 内容 |
| --- | --- |
| `Storage.open({ key, version, defaults })` | セーブを開く。保存データを読む |
| `Storage.get(名前)` | 値を取り出す |
| `Storage.set(名前, 値)` | 値を設定し、その場で保存する |

### `Storage.open`

* `key` : `localStorage` のキー。空でない文字列。
* `version` : 版番号。有限の数値。
* `defaults` : 名前から既定値へのオブジェクト。値の条件は「`Storage.get`・`Storage.set`」の節の `set` に渡せる値と同じ。空のオブジェクトも許す。`open` の時点でコピーを取るので、あとで元のオブジェクトを変更しても影響しない。
* 引数が不正なときと、2回目の呼び出しは `Error`（先頭に `[oz] Storage.open:`）になる。エラーのときは開いていない状態のまま残るので、直して呼び直せる。
* `open` は `localStorage` へ書き込まない。

### `Storage.get`・`Storage.set`

* `open` の前、`defaults` にない名前（`constructor` や `__proto__` を含む）は `Error` になる。
* `set` に渡せる値は JSON にできるものだけである。`null`、真偽値、文字列、有限の数値、配列、プレーンなオブジェクト（とその入れ子）が使える。`undefined`・関数・シンボル・BigInt・`NaN`・`Infinity`・`Date`・`Map`・循環参照（内側に含まれる場合も）は `Error` になり、値も保存も変わらない。
* `get` が返すのは値のコピーである。結果を書き換えても保存済みの値には影響しない。`set` に渡したオブジェクトを後から書き換えても影響しない。
* 保存は、1つのキーに単一の JSON として、全体が入る。

### 既定値で始める場合

次のとき、全部の名前が `defaults` の値で始まる。エラーにはならない。

* 保存データがない
* 保存データの版番号が `version` と違う
* 保存データが JSON として読めない
* 保存データの形が違う

移行処理はない。古いデータは最初の `set` まで消えず、`set` で新しい形に置き換わる。

版番号が同じなら保存値を使う。`defaults` に増えた名前は既定値になり、`defaults` にない保存値は捨てられる（次の `set` で保存からも消える）。

### `localStorage` が使えないとき

`localStorage` が使えない、または容量があふれたときは、例外を投げず、コンソールに警告（`[oz] Storage.open:` または `[oz] Storage.set:` で始まる）を出して、メモリの上で続ける。`get`・`set` は動くが、ページを閉じると失われる。保存に失敗した `set` のたびに警告が出て、次の `set` で再び保存を試す。

### 使い方の例

```js
import { Engine, Scene, Storage } from 'oz';

Storage.open({
  key: 'mygame',
  version: 1,
  defaults: { bgmVolume: 1, highScore: 0 },
});

class SettingsScene extends Scene {
  onKeyDown(code) {
    if (code === 'ArrowUp') Storage.set('bgmVolume', Math.min(1, Storage.get('bgmVolume') + 0.1));
  }
}
```

## 23. スプライトJS

スプライトJSは、`assets/sprites/` に置く、見た目を描くJSである。OZ Vector Editor が書き出す。エンジンは中身を解析せず、読み込みもしない（`Assets.load` の対象外。20章）。

### 使い方
利用側は `import` し、既定の export のオブジェクトの `draw(ctx)` を呼ぶだけである。import map の `assets/`（2章）を使って、次のように書く。

```js
import player from 'assets/sprites/player.js';
```

* エディタの書き出しの `bounds` は、キャンバスキャッシュ（25章）の範囲として読んでよい。それ以外のキー（`format`・`formatVersion`・`elements`・`source` など）は、エンジンも利用側も読まない。
* `draw(ctx)` は `ctx` の状態を元に戻して終わる。
* スプライトは見た目だけを持つ。位置・HP・`update()` などの動きは、利用側のクラスが持つ。

### 座標と配置
* 座標の単位は px である。基準点はワールド座標の原点 (0, 0) で、y 軸は下向きである。エディタの px は、そのままゲームの px になる。
* 配置（位置・回転・拡大縮小）は、呼ぶ側が `ctx` の変換（`translate`・`rotate`・`scale`）で行ってから `draw` を呼ぶ。変換は `ctx.save()` と `ctx.restore()` で囲む（13章）。
* 回転の基準となる前方の向きは、ゲームごとに決める。エディタでもその向きで描く（具体的な向きは、その向きで描く・動かすゲームのソースのコメントに書く）。

### 使い方の例
シーンの `draw` の中で、自機のスプライトを位置と角度を付けて描く。

```js
import { Scene } from 'oz';
import player from 'assets/sprites/player.js';

class PlayScene extends Scene {
  draw(ctx, layer) {
    if (layer !== 'main') return;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    player.draw(ctx);
    ctx.restore();
  }
}
```

多数のスプライトを毎フレーム描くときは、キャンバスキャッシュ（25章）で焼き付けておくと、毎フレームの描画を軽くできる。

エディタの不透明度（図形・フォルダをまとめて薄くする設定）を使ったスプライトの `draw(ctx)` は、重なりを含めて1枚の絵として薄くするために、描くたびに中で画面外のキャンバスを作って重ねる。そうしたスプライトを毎フレーム描くときは、直接描かずに、キャンバスキャッシュ（25章）で焼き付けて使う。

### つなぎのスプライト
エディタで描けない絵を手で書く場合も、既定の export で `draw(ctx)` を持つ形（`export default { draw }`）にする。`format` などのデータのキーは持たなくてよい。手で書いてよい条件は、プロジェクトの憲法に従う。

### 組み立て用のJS
名前の頭に `+` を付けたJS（例 `+hero.js`）は、パーツのスプライトJSを組み立てる。スプライトJSは外部依存のない1ファイルとするが、組み立て用のJSは例外として、同じ `assets/sprites/` にあるパーツのスプライトJSを相対パス（`./body.js` など）で `import` してよい。エンジン（`oz`）・`js/`・`assets/sprites/` の外のファイルは `import` しない。

* 既定の export で `draw(ctx)` を持つ点は同じである。配置は「座標と配置」を参照。
* OZ Vector Editor のキャラクターエディタが書き出す。エンジンに専用の読み込みは要らない。スプライトJSと同じく、利用側が `import` して `draw(ctx)` を呼ぶ。
* 利用側が読んでよいキーは、`draw(ctx)`・`bounds` と、`anchors` の中の各アンカーの `x`・`y`・`angle` だけである。アンカーの `parent`・`localX`・`localY`・`localAngle` と、`format`・`formatVersion`・`parts` は読まない。スプライトJS（パーツ単体のJS）には `anchors` が無く、スプライトJSの約束は変わらない。
* `anchors` は、アンカー（名前付きの位置と向き）を名前で引くオブジェクトである。`x`・`y` はキャラの原点からの px（y 軸は下向き）、`angle` は度（画面で時計回りが正、0度は右向き）。パーツの位置・角度・倍率・反転を当てた後の値なので、利用側で親を計算しない。
* アンカーが無いキャラクターの `anchors` は `{}` である。アンカーの機能より前に書き出したファイルには `anchors` のキー自体が無い。無い名前を引くと `undefined` になる。
* `draw(ctx)` はアンカーを描かず、`bounds` はアンカーを含まない。焼き付けた絵（25章）の外にアンカーがあることもある。
* `bounds` は、キャンバスキャッシュ（25章）の範囲としてそのまま渡せる。描くパーツが1つも無いときは `bounds` が `null` になる。
* 時間の引数（`draw(ctx, t)` など）を足すかどうかは、そのときに決める。

アンカーの `angle` は度、`ctx.rotate`・`Math.cos`・`Math.sin` の角度はラジアンなので、換算して使う。

キャラの `ctx` の変換の中で、アンカーの所に描く例。

```js
import { Scene } from 'oz';
import fighter from 'assets/sprites/+fighter.js';

class PlayScene extends Scene {
  draw(ctx, layer) {
    if (layer !== 'main') return;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle); // ラジアン
    fighter.draw(ctx);
    const burner = fighter.anchors?.burner;
    if (burner) {
      ctx.save();
      ctx.translate(burner.x, burner.y);
      ctx.rotate(burner.angle * Math.PI / 180); // 度 → ラジアン
      ctx.fillStyle = 'orange';
      ctx.fillRect(0, -3, 16, 6); // +x の向きがアンカーの向き
      ctx.restore();
    }
    ctx.restore();
  }
}
```

弾を発射する位置と向きを、式で求める例。この式は、キャラ全体を左右反転するときや、縦横で違う倍率を掛けるときには使えない。

```js
import { Scene } from 'oz';
import fighter from 'assets/sprites/+fighter.js';

class PlayScene extends Scene {
  // 更新の側から呼ぶ
  shoot() {
    // this.angle は回転（ラジアン）、this.scale は倍率（縦横同じ、正の数）
    const muzzle = fighter.anchors?.vulcan_l;
    if (muzzle) {
      const cos = Math.cos(this.angle);
      const sin = Math.sin(this.angle);
      const x = this.x + this.scale * (cos * muzzle.x - sin * muzzle.y);
      const y = this.y + this.scale * (sin * muzzle.x + cos * muzzle.y);
      const direction = this.angle + muzzle.angle * Math.PI / 180; // ラジアン
      this.fire(x, y, direction); // 弾を作る処理（利用側で書く）
    }
  }
}
```

### 形式の記載箇所
スプライトJSの形式は、OZ Vector Editor のリポジトリ（ローカル `D:\ozlab\ozvectoreditor`）のソースのコメントに書かれている。既定の export に入るデータのキー・描画要素の形・`bounds` の約束は `js/io/SpriteSerializer.js`、`draw` の中身と利用側の使い方の例は `js/io/CodeExporter.js` にある。キャラクターファイル（組み立て用のJS）の形式は、同じリポジトリの `js/io/CharacterModuleExporter.js` にある。本章は形式を書き写さず、エンジンを使う側の約束だけを書く。

## 24. バーチャルパッド

バーチャルパッドは、画面に出すスティックとボタン（スマートフォンなどのタッチ操作用）である。指の位置をキーの押下（`KeyboardEvent.code`）に変える。画面の `Engine.addButton`（18章）のボタンと区別するため、ここでは「パッドのスティック」「パッドのボタン」と呼ぶ。

* エンジンは当たり判定、押下状態、キーへの変換、つまみの位置を持つ。**画像の読み込みと描画はしない**。見た目は利用側が `Engine.virtualPadState` を読んで描く。

### 有効・無効

`Engine.start` の `virtualPad`（3章）で切り替える。既定は無効である。

| API | 内容 |
| --- | --- |
| `Engine.addVirtualPad(scene, layout)` | シーンにパッドを登録する。`init` の中で呼ぶ（`Engine.addButton` と同じ） |
| `Engine.virtualPadEnabled` | 読み取りのみ。起動設定で有効なら `true` |
| `Engine.virtualPadTouched` | 読み取りのみ。有効で、canvas の上を指で触れたことがあれば `true`。無効のときは常に `false` |
| `Engine.virtualPadState(scene)` | シーンのパッドの描画用の状態の写し（毎回新しいオブジェクト）。無効のとき、または登録していないシーンでは `null` |

* 無効のとき、`Engine.addVirtualPad` は引数の検証だけを行い、何も登録しない。無効のときの `onPointer` とキーの動作は、バーチャルパッドの無いときと同じである。

### `layout`（`Engine.addVirtualPad` の第2引数）

| 項目 | 必須 | 内容 |
| --- | --- | --- |
| `stick` | 任意 | スティック。`{ x, y, radius, deadZone, keys }` |
| `stick.x`・`stick.y` | 必須 | 中心の論理座標。有限の数値 |
| `stick.radius` | 必須 | 半径。正の有限数。当たり判定の円であり、つまみが動ける範囲でもある |
| `stick.deadZone` | 必須 | 遊びの大きさ。`radius` に対する割合で、`0` 以上 `1` 未満の有限の数値 |
| `stick.keys` | 必須 | `{ left, right, up, down }` のうち、使う方向だけを書いたオブジェクト（空でもよい）。値は空でない文字列（`KeyboardEvent.code`） |
| `buttons` | 任意 | ボタンの配列（空でもよい）。各要素は `{ x, y, radius, key }` |
| `buttons[i].x`・`y` | 必須 | 中心の論理座標。有限の数値 |
| `buttons[i].radius` | 必須 | 半径。正の有限数 |
| `buttons[i].key` | 必須 | 空でない文字列（`KeyboardEvent.code`） |

* `layout`・`stick`・`stick.keys`・`buttons` の各要素に、表にない項目があるとエラー（書き間違いを見つけるため。画像のファイル名などは別のオブジェクトに書く）。
* `stick` が無く、`buttons` も無いか空だとエラー。`stick` に `null` を書くとエラー（省略するときは項目ごと書かない）。
* エラーは `Error` で、先頭が `[oz] Engine.addVirtualPad:`、項目名を含む（例 `stick.radius は正の有限数で指定してください`、`buttons[0].key は空でない文字列で指定してください`、`stick.keys に使えない項目 Left があります`）。
* 値はコピーして持つ。登録後に元のオブジェクトを変えても影響しない。

### 反応する条件と指の扱い

パッドが反応するのは、次のすべてを満たすときである。

* 起動設定で有効である。
* 指で触れたことがある（`Engine.virtualPadTouched` が `true`。最初の指の押し始めを処理するときに立つので、その指からパッドが反応する）。
* 入力を配る始めの最前面のシーンに、パッドが登録されている（積んだシーンの背面や、登録していないシーンでは反応しない）。
* 指のタッチである。ペンとマウスはパッドに反応せず、`onPointer` に届く。
* 押し始めた位置が、パッドのスティックかボタンの円の内側（縁を含む）である。

指の扱い:

* パッドのボタンは、指を離すまで押したままである（指がボタンの円の外へ出ても押したまま）。同じボタンを複数の指で押したときは、全部の指を離すまで押したまま。ほかの場所で押し始めた指が上を通っても押さない。重なっているときにどれが反応するかは、18章のボタンと同じ。
* パッドのスティックは1本の指だけが操作する。すでに操作している指がある間に、スティックの円の内側で押し始めた2本目の指は、何も押さずに離すまで持たれる。
* パッドが処理した指は、離すまで `onPointer` にも画面のボタンにも届かない。パッドの外で押し始めた指は、パッドに反応せず、`onPointer` などに届く（16章）。
* 反応するパッドでなくなったとき（メニューのシーンを積んだときなど）は、次の節の扱いになる。

### スティックの方向の判定

スティックを操作している指の位置から中心を引いた `(dx, dy)` と、その長さ `dist` で判定する。指が円の外へ出ても、そのまま使う。

* `dist < deadZone * radius` のあいだは、どの方向も押さない（遊び）。
* それ以外は、8方向を45度ずつに分けて判定する。斜めでは2つの方向が同時に押される（左上なら `left` と `up` のキー）。
* `stick.keys` に割り当てのない方向は、何も押さない。

### キーとの関係

* パッドが押しているキーは、キーボードのキーと同じく `Engine.isKeyDown(code)` が `true` になり、押した瞬間に `onKeyDown(code)` が呼ばれる（17章）。
* キーボードとパッドで同じキーを押したときは、`onKeyDown` は先に押した側の1回だけ呼ばれる。片方を離しても、もう片方が押していれば押したままである。
* **最前面のシーンが変わったとき:** 反応するパッドでなくなると、次に入力を配る始めに、そのパッドが押していたキーは離した扱いになる。そのとき触れていた指は、離すまでどこにも届かず、何も押さない。メニューを閉じても、その指では押されない（指を離して押し直す）。キーボードのキーは影響を受けず、押したまま残る。
* **フォーカスが外れたとき:** ウィンドウからフォーカスが外れると、パッドのキーもキーボードのキーも解除され、触れていた指は離すまで何も押さない。
* ゲームのロジックの入力には、キー（`Engine.isKeyDown`・`onKeyDown`）を使うこと。倒し具合を読む API は無い。

### 表示の条件と状態の読み方

`Engine.virtualPadState(scene)` は、次の形のオブジェクトを返す。

```text
{
  visible: boolean,        // 表示してよいか（= Engine.virtualPadTouched）
  stick: {                 // layout に stick が無ければ null
    x, y, radius,          // 登録した値
    knobX, knobY,          // つまみの中心（論理座標）。指が無ければ (x, y)
    active: boolean,       // 指で操作しているか
  } | null,
  buttons: [               // layout.buttons と同じ順。無ければ空の配列
    { x, y, radius, key, pressed: boolean },
  ],
}
```

* `visible` が偽のあいだは何も描かない。真になる時期は「有効・無効」の表の `Engine.virtualPadTouched` を参照。マウスとキーボードだけの環境では偽のままである。
* 値は入力を確定するとき（毎フレームの配信の始め）にだけ変わる。`draw` から呼んでよい（読み取りのみ）。
* `knobX`・`knobY` は、指の位置が円の内側（`dist <= radius`）ならその位置、外なら中心から半径 `radius` の円の中へ縮めた位置である。描画のための値である（ゲームのロジックの入力は「キーとの関係」を参照）。
* つまみの絵の大きさはエンジンが知らない。絵が土台の円の外へ出ないように、利用側が `knobX`・`knobY` を、中心から半径 `radius - knobRadius`（`knobRadius` はつまみの絵の半径）の円の中に収めて描く。

### 描き方の例

画像は `Assets.load` で読み込み（20章）、シーンの `init` で登録し、`draw` で `Engine.virtualPadState` から描く。ファイル名と値は例である。押している間の見た目は、別の画像にして切り替えると、ファイルの差し替えだけで変えられる。

```js
const LAYOUT = {
  stick: { x: 200, y: 530, radius: 130, deadZone: 0.25, keys: { left: 'ArrowLeft', right: 'ArrowRight' } },
  buttons: [{ x: 1090, y: 550, radius: 100, key: 'Space' }],
};
const KNOB_RADIUS = 56;

// ロード用のシーンなどで。無効のときは読み込まなくてよい。
function loadPadImages() {
  if (!Engine.virtualPadEnabled) return Promise.resolve();
  return Assets.load({
    images: {
      'pad:base': './assets/images/pad/stick_base.svg',
      'pad:knob': './assets/images/pad/stick_knob.svg',
      'pad:button': './assets/images/pad/button.svg',
      'pad:button:pressed': './assets/images/pad/button_pressed.svg',
    },
  });
}

class PlayScene extends Scene {
  x = 0;

  init() {
    Engine.addVirtualPad(this, LAYOUT);
  }

  update(dt) {
    if (Engine.isKeyDown('ArrowLeft')) this.x -= dt * 0.1; // パッドの左もここに届く
  }

  draw(ctx, layer) {
    if (layer !== 'ui') return;
    const pad = Engine.virtualPadState(this);
    if (pad === null || !pad.visible) return;

    if (pad.stick) {
      const { x, y, radius, knobX, knobY } = pad.stick;
      ctx.drawImage(Assets.image('pad:base'), x - radius, y - radius, radius * 2, radius * 2);
      // つまみは、中心から radius - KNOB_RADIUS の円の中に収める
      const limit = radius - KNOB_RADIUS;
      let ox = knobX - x;
      let oy = knobY - y;
      const len = Math.hypot(ox, oy);
      if (limit <= 0) {
        ox = 0;
        oy = 0;
      } else if (len > limit) {
        ox *= limit / len;
        oy *= limit / len;
      }
      ctx.drawImage(Assets.image('pad:knob'), x + ox - KNOB_RADIUS, y + oy - KNOB_RADIUS, KNOB_RADIUS * 2, KNOB_RADIUS * 2);
    }
    for (const b of pad.buttons) {
      const image = Assets.image(b.pressed ? 'pad:button:pressed' : 'pad:button');
      ctx.drawImage(image, b.x - b.radius, b.y - b.radius, b.radius * 2, b.radius * 2);
    }
  }
}
```

* `drawImage` だけを使う場合は `ctx` の状態を変えないので `save` / `restore` は不要である。透明度や変形を変えるときは `save` / `restore` で囲む（13章）。

### エラー

* `Engine.start` の前に、4つの操作のどれかを使ったときのエラーは3章「開発モード」の「エラー」と同じ（`[oz] <API名>: Engine.start の前には使えません`）。
* `Engine.addVirtualPad` で、`scene` が `Scene` のインスタンスでない、`layout` が正しくない（エラーの文面は「`layout`（`Engine.addVirtualPad` の第2引数）」の節を参照）、有効なときに同じシーンへ2回登録した、場合はエラー。
* `Engine.virtualPadState` で、`scene` が `Scene` のインスタンスでないとエラー。

## 25. キャンバスキャッシュ

`CanvasCache` は、`draw(ctx)` で描けるもの（スプライトJS、図形、文字）を、前もってページに追加しない Canvas に焼き付けておき、毎フレームはその画像を貼るだけにする。多数のスプライトを同時に描くときの、毎フレームのベクターの描画の負荷を減らすためのものである。

焼き付けた結果（以下「焼き付け」）は、スプライトJSと同じ書き方で描ける（戻り値は「`CanvasCache.create(source, options)`」を参照）。エンジンは描く処理を呼ぶだけで、絵の中身を知らない。

```js
import { Scene, CanvasCache } from 'oz';
```

### `CanvasCache.create(source, options)`

| 引数 | 必須 | 既定値 | 内容 |
| --- | --- | --- | --- |
| `source` | 必須 | なし | 描く処理。関数なら `source(ctx)`、そうでなければ `source.draw(ctx)` として呼ぶ |
| `options.bounds` | 必須 | なし | 焼き付ける範囲 `{ minX, minY, maxX, maxY }`（有限の数値で、`maxX > minX`、`maxY > minY`） |
| `options.scale` | 任意 | `1` | 焼き付ける大きさの倍率（正の有限数） |

* `bounds` は `source` の座標（拡大前の px）での最小・最大である。OZ Vector Editor の書き出しの `bounds` と同じ形で、スプライトJSなら `sprite.bounds` をそのまま渡せる（線を含む外枠で、線の位置〔内側・中央・外側〕による広がり、とがった角〔`miter`〕の先、四角い線の端の角を含む。図形が0個のときは `null`）。`bounds` を持たない描く処理では、呼ぶ側が同じ形で書き、線の太さや影を含める。
* `bounds` と `scale` は `create` のときに決まり、後から変えられない（`bounds` は値を写して持つので、元のオブジェクトを書き換えても変わらない）。
* `options` のほかの項目は読まない。
* 戻り値は焼き付けで、`draw(ctx)`・`refresh()`・`dispose()` だけを持つ。

### 描く処理に渡される ctx
`source` に渡す `ctx` は、焼き付けのたびに初期状態で、焼き付け用の変換（`bounds`・`scale`・画素の細かさに合わせたもの）は設定済みである。`source` は変換を自分で設定しない。`source` が `ctx` の状態を戻さずに終わっても、例外を投げても、その状態は次の焼き付けに持ち越されない。

### 描かれる位置と大きさ
焼き付けの `draw(ctx)` は、「`ctx.save()` → `ctx.scale(scale, scale)` → `source` を描く → `ctx.restore()`」と同じ位置・大きさに描く。呼ぶ側は `scale` を掛けない。

* 呼ぶ側は `translate`・`rotate`・`scale` を掛けてから `draw(ctx)` を呼べる。`draw` の `ctx` の状態の約束は、23章「使い方」の `draw(ctx)` と同じである。
* 拡大・縮小・回転を掛けていないときは、画像の1画素を画面の1画素に合わせて描く（位置は画面の画素に丸められる）。
* 回転したときは、画像の補間で描かれる（`imageSmoothingEnabled` はエンジンが変えない）。
* `bounds` のすぐ外側は、線のにじみが欠けないように、エンジンがわずかな余白を取る。それより外は切れる。

### 使い方の例
スプライトJSの `bounds` を渡す例。

```js
import { Scene, CanvasCache } from 'oz';
import player from 'assets/sprites/player.js';

class PlayScene extends Scene {
  init() {
    this.playerImage = CanvasCache.create(player, { bounds: player.bounds });
  }
  draw(ctx, layer) {
    if (layer !== 'main') return;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    this.playerImage.draw(ctx);
    ctx.restore();
  }
  destroy() {
    this.playerImage.dispose();
  }
}
```

手で範囲を書く例（関数で円と文字を描く。線の太さを含めた範囲を渡す）。

```js
import { Scene, CanvasCache } from 'oz';

class BadgeScene extends Scene {
  init() {
    this.badge = CanvasCache.create((ctx) => {
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'white';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'white';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('A', 0, 0);
    }, { bounds: { minX: -21, minY: -21, maxX: 21, maxY: 21 }, scale: 2 });
  }
  draw(ctx, layer) {
    if (layer !== 'main') return;
    ctx.save();
    ctx.translate(100, 100);
    this.badge.draw(ctx);
    ctx.restore();
  }
  destroy() {
    this.badge.dispose();
  }
}
```

### 自動の焼き直し
焼き付ける画素数は、エンジンが `scale` と画面の画素の細かさから決める（呼ぶ側は画面の画素の倍率を知らなくてよく、知る方法もない）。ウィンドウの大きさや画面の向きなどが変わると、次にその焼き付けを描くときに、エンジンが焼き直す。同じオブジェクトをそのまま使える。その描画のときに描く処理が呼ばれる。

### `refresh()`
その時点の描く処理を呼び直して、焼き直す。色や演出を切り替えた後に呼ぶ。

### `dispose()`
焼き付けを手放す（画像を持たなくなり、焼き直しもされない）。2回目以降は何もしない。

### 作れる時期
`Engine.start` の後。シーンの `init` で作り、`destroy` で手放す。焼き付けは `create` の中ですぐ行われる。

* シーンの基底クラス（自分で作った `Scene` の派生クラス）の `init` で作って `destroy` で手放す場合、そのクラスをさらに継承したクラスで `init`・`destroy` を書くときは、先頭で `super.init()`・`super.destroy()` を呼ぶ。呼ばないと、焼き付けが作られないまま描こうとしてエラーになる、または手放されずに画像のメモリが残る。

### 注意
* `scale` と大きく違う倍率（呼ぶ側の `ctx.scale` など）で描くと、拡大ではぼやけ、縮小では細い線が淡くなる。大きさを変えて描くなら、その大きさの `scale` で別に焼き付ける。
* OZ Vector Editor の書き出し形式の版5以前のスプライトJSでは、`bounds` がとがった角（`miter`）の先を含まないため、その部分が切れることがある。エディタで書き出し直せば切れない。
* 時間で変わる絵（アニメーション）は対象にしない。焼き付けた時点の見た目のまま描かれる。
* 色違いが要るときは、色ごとに別の描く処理を渡して焼き付ける。
* 文字を焼き付けるときは、Web フォントの読み込みが済んでから `create`（または `refresh()`）する。
* 焼き付け1つにつき画像1枚分のメモリを使う。大きな範囲と大きな `scale` の組み合わせや、多数の焼き付けを持ち続けることは避け、使わなくなったら `dispose()` する（ブラウザ、特に iPhone の Safari には Canvas の大きさとメモリの上限がある）。

### エラー
* `Engine.start` の前に `create` を呼ぶとエラー（`[oz] CanvasCache.create: Engine.start の前には使えません`）。この判定は引数の検証より先に行う。
* `create` の引数が正しくないとエラー（`[oz] CanvasCache.create:` で始まる）。上から順に調べ、最初に当たったものを投げる。
  * `source` が関数でも、`draw` が関数のオブジェクトでもない（無い・`null` を含む）: `source (draw(ctx) を持つオブジェクト、または ctx を受け取る関数) が渡されていません`
  * `options` が `null` でないオブジェクトでない（無いを含む）: `options (設定オブジェクト) が渡されていません`
  * `bounds` が `null` でないオブジェクトでない（無い・`null` を含む）: `bounds (焼き付ける範囲 { minX, minY, maxX, maxY }) が渡されていません`
  * 4つの値のどれかが `options.bounds` の欄の「有限の数値」でない: `bounds の minX / minY / maxX / maxY は有限の数値で指定してください`
  * 範囲が `options.bounds` の欄の条件を満たさない: `bounds の範囲が空です（maxX は minX より、maxY は minY より大きくしてください）`
  * `scale` が `undefined` でなく、`options.scale` の欄の条件を満たさない: `scale は正の有限数で指定してください`
* 焼き付け用の Canvas を用意できないとエラー（`[oz] CanvasCache.create: 焼き付け用の Canvas を用意できません`）。
* 手放した後の `draw`・`refresh` はエラー（`[oz] 焼き付けの draw: dispose の後には使えません`、`[oz] 焼き付けの refresh: dispose の後には使えません`）。
* 描く処理が投げた例外は、包み直さずそのまま伝わる。`create` の中なら焼き付けは返らない。`refresh()` や自動の焼き直し（`draw` の中）で投げたときは、その呼び出しから例外が出て、その焼き付けは次に描くときにもう一度焼き直される。フレーム処理の中で起きればループが止まる（15章）。

## 28. ピコピコ音のデータ

矩形波とノイズで鳴らす効果音と曲を、JSON のデータで書く。ロードのときにデータから波形を計算し、音声ファイルと同じように、効果音は `Sound.playSe`、曲は `Sound.playBgm` で鳴らす（ロードは20章、再生は21章）。この章がデータの形式の正本である。

この章は、「共通」（両方に当てはまる決まり）、「効果音」、「曲」の順に書く。

### 共通

#### ファイル

* 拡張子は `.chip.json`。置き場は音声ファイルと同じ `assets/sounds/` とする（パスは利用側が指定するので、ほかの場所でもよい）。
* 1ファイルに1つの音か曲を書く。名前は `Assets.load` の一覧で付ける（データの中には書かない）。
* 中身は JSON なので、コメントは書けない。覚え書きは `memo` に書く。

#### 全体の項目

| 項目 | 必須 | 決まり |
| --- | --- | --- |
| `format` | 必須 | `"oz-chip"` |
| `formatVersion` | 必須 | 数値の `1` |
| `kind` | 必須 | `"se"`（効果音）か `"song"`（曲） |
| `memo` | 省略可 | 文字列。何の音かなどの覚え書き。エンジンは使わない |

ほかの項目は `kind` で決まる（「効果音」と「曲」）。どの表にもない項目を書くと誤りになる。省略できる項目に `null` は書けない（省くときは項目ごと書かない）。

#### 波形

| `wave` | 内容 |
| --- | --- |
| `"square"` | 矩形波。`duty`（1周期のうち上側にいる割合）を `0.5`（既定値。太くやわらかい）・`0.25`（明るい）・`0.125`（細く鋭い）から選べる |
| `"noise"` | ノイズ。`duty` は書けない |

#### 点の並び

効果音のパートの `pitch`・`volume` と、曲の打楽器の `pitch`・`volume` は、数値1つか、点 `[時刻, 値]` の並びで書く（打楽器の `volume` は並びだけ）。数値1つは、音の間ずっと同じ値である。時刻は、その音の始まりからのミリ秒である。

```js
"pitch": [[0, 220], [180, 660]]              // 180 ミリ秒かけて 220 Hz から 660 Hz へ上がる
"volume": [[0, 0.8], [100, 0.8], [300, 0]]   // 100 ミリ秒まで 0.8 のまま、その後 300 ミリ秒までに消える
"pitch": [[0, 440], [100, 440], [100, 880]]  // 100 ミリ秒の所で 440 Hz から 880 Hz へ一気に変わる
```

* `pitch` は 20〜20000（Hz）、`volume` は 0〜1。
* 点は1つ以上。最初の点の時刻は `0`。
* 時刻は、前の点より小さくしない。音の長さ（効果音はパートの `length`、打楽器は1音の長さ）より大きくしない。
* 同じ時刻の点は2点まで。ちょうどその時刻からは、後の点の値になる。
* 点と点の間は、`pitch` は等しい比で変わり（音程が一定の速さで上がり下がりして聞こえる）、`volume` は直線で変わる。
* 最後の点より後は、その値のまま続く。

#### 高さの目安

矩形波の `pitch` は、音の高さそのものである。音名との対応は次のとおり（Hz、整数に丸めた値）。曲の音符は音の名前で書く。

| 音域 | ド | レ | ミ | ファ | ソ | ラ | シ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 低い | 131 | 147 | 165 | 175 | 196 | 220 | 247 |
| 中くらい（中央のド） | 262 | 294 | 330 | 349 | 392 | 440 | 494 |
| 高い | 523 | 587 | 659 | 698 | 784 | 880 | 988 |
| さらに高い | 1047 | 1175 | 1319 | 1397 | 1568 | 1760 | 1976 |

値を2倍にすると1オクターブ上がり、半音上は約 1.059 倍（`2 ** (1 / 12)`）である。

ノイズの高さは音程ではなく、ノイズの並びを1秒に進める回数で、値で聞こえ方の高低が変わる。おおよその目安は次のとおり。

| 高さ（Hz） | 聞こえ方 |
| --- | --- |
| 数百以下 | ゴロゴロした低い音 |
| 数千 | ザッという音（爆発、打撃） |
| 1万以上 | シャーという高い音 |

ノイズは毎回同じ並びで、効果音のパートも曲の1音も、同じ所から始まる。同じデータからは同じ音が鳴る。

#### 誤りのあるとき

データに誤りがある音や曲は、読み込みの失敗になる（20章「読み込みの失敗」）。警告には、最初に見つかった誤り1つが `場所: 理由` の形で入る。データ全体がオブジェクトでないときの場所は `データ`。そのほかの場所の例は、「効果音」と「曲」に書く。

ロードせずに誤りの有無と理由を調べるには、`Assets.chipInfo` を使う（20章「データを調べる」）。

### 効果音

#### 項目

全体の項目のほかに、次を書く。

| 項目 | 必須 | 決まり |
| --- | --- | --- |
| `parts` | 必須 | パート（次の表）の配列。1つ以上で、数の上限はない |

音は、パートを時間の上に並べたり重ねたりして作る。

| パートの項目 | 必須 | 決まり |
| --- | --- | --- |
| `wave` | 必須 | 「波形」を参照 |
| `duty` | 省略可 | 「波形」を参照。`noise` には書けない |
| `start` | 省略可 | 鳴り始め（ミリ秒）。0 以上の数値。既定値 `0` |
| `length` | 必須 | 長さ（ミリ秒）。1 以上の数値。`start + length` は 10000 以下 |
| `pitch` | 必須 | 高さ（Hz）。数値1つか、点の並び |
| `volume` | 必須 | 大きさ。数値1つか、点の並び |
| `memo` | 省略可 | 文字列。エンジンは使わない |

音の全体の長さは、各パートの `start + length` のうち最も後ろまでである。どのパートも鳴っていない間は無音になる。

#### 大きさと重ね方

* パート1本の大きさは、`volume` が `1` のとき、出せる最大の 1/4 である。
* 同じ時間に鳴るパートは足し合わせる。最大を超えた分は切り落とす（音が割れる）。4本まで重ねても超えない。全体の大きさを自動でそろえることはしない。
* どのパートも、始まりの 2 ミリ秒で 0 から立ち上がり、終わりの 5 ミリ秒で 0 へ下がる（プツッという雑音を防ぐため）。7 ミリ秒より短いパートでは、2つを同じ割合で縮める。
* このため、続けて並べた2つのパートの境目は、ごく短く区切れる。区切らずに高さを変えるときは、1つのパートの点の並びで書く。
* 鳴らすときの音量は、音声ファイルと同じく `Sound` の音量に従う（21章）。

#### 誤りの場所

`parts[0].duty`、`parts[1].pitch[2]` などで、`start + length` が 10000 を超えるときの場所はそのパートの `length`。

#### 例

どれも、そのまま `.chip.json` のファイルにできる。

上がる音（ジャンプ）:

```json
{
  "format": "oz-chip",
  "formatVersion": 1,
  "kind": "se",
  "memo": "ジャンプ",
  "parts": [
    { "wave": "square", "duty": 0.25, "length": 180, "pitch": [[0, 220], [180, 660]], "volume": [[0, 0.8], [180, 0]] }
  ]
}
```

消える音（高さを保ったまま小さくなる）:

```json
{
  "format": "oz-chip",
  "formatVersion": 1,
  "kind": "se",
  "memo": "余韻を残して消える",
  "parts": [
    { "wave": "square", "length": 600, "pitch": 880, "volume": [[0, 0.8], [100, 0.5], [600, 0]] }
  ]
}
```

ノイズ（爆発）:

```json
{
  "format": "oz-chip",
  "formatVersion": 1,
  "kind": "se",
  "memo": "爆発",
  "parts": [
    { "wave": "noise", "length": 700, "pitch": [[0, 6000], [700, 300]], "volume": [[0, 1], [100, 0.8], [700, 0]] }
  ]
}
```

複数のパート（2つの音を続け、始まりに打撃を重ねる）:

```json
{
  "format": "oz-chip",
  "formatVersion": 1,
  "kind": "se",
  "memo": "アイテムを取った",
  "parts": [
    { "memo": "打撃", "wave": "noise", "length": 40, "pitch": 8000, "volume": [[0, 0.5], [40, 0]] },
    { "memo": "1音目", "wave": "square", "duty": 0.25, "length": 60, "pitch": 988, "volume": 0.8 },
    { "memo": "2音目", "wave": "square", "duty": 0.25, "start": 60, "length": 200, "pitch": 1319, "volume": [[0, 0.8], [200, 0]] }
  ]
}
```

### 曲

曲は、「楽器」で音色を決め、「パート」に楽器と音量を割り当て、「部品」にパートごとの音符を書き、部品を鳴らす順（`order`）に並べて作る。

#### 項目

全体の項目のほかに、次を書く。`memo` のほかはすべて必須である。

| 項目 | 決まり |
| --- | --- |
| `tempo` | 速さ。1分あたりの拍の数。20〜400 の数値（小数も可） |
| `stepsPerBeat` | 1拍を分ける「刻み」の数。1〜96 の整数。音符と部品の長さは刻みで数える |
| `instruments` | 楽器。名前をキーにしたオブジェクトで、1つ以上 |
| `parts` | パート。名前をキーにしたオブジェクトで、1つ以上。数の上限はない |
| `sections` | 部品。名前をキーにしたオブジェクトで、1つ以上 |
| `order` | 鳴らす順に部品の名前を並べた配列。1つ以上。同じ名前を何度書いてもよい |
| `start` | 曲を始める位置 |
| `loopStart` | 繰り返しの先頭の位置 |
| `loopEnd` | 繰り返しの終わりの位置（この位置の部品は含まない） |

* 1刻みの長さは `60000 / (tempo × stepsPerBeat)` ミリ秒。例えば `tempo` 150、`stepsPerBeat` 4 なら 100 ミリ秒で、長さ 4 の音符が1拍になる。
* `start`・`loopStart`・`loopEnd` は、`order` の先頭を `0` と数えた整数で、`0 ≤ start ≤ loopStart < loopEnd ≤ order の数` とする。`start` から `loopStart` の手前までが前奏（最初の1回だけ）、`loopStart` から `loopEnd` の手前までが繰り返す部分である。前奏が無いときは `start` と `loopStart` を同じにする。`start` より前と `loopEnd` 以降の部品は鳴らない（検証はする）。
* 曲の長さ（`start` から `loopEnd` の手前までの部品の長さの合計）は、180 秒以下とする。余韻は数えない。
* `instruments`・`parts`・`sections` の名前は、空文字列以外。この3つの直下の `memo` は覚え書きではなく名前として扱う（覚え書きは各項目の中に書く）。使わない楽器・パート・部品があってもよい。

#### 楽器（`instruments` の各項目）

楽器には、高さを音符で決める楽器と、打楽器の2つの書き方がある。`envelope` があれば前者、`pitch` か `volume` があれば打楽器で、両方あるのも、どちらも無いのも誤り。どちらの書き方でも、矩形波もノイズも使える。

| 項目 | 必須 | 決まり |
| --- | --- | --- |
| `wave` | 必須 | 「波形」を参照 |
| `duty` | 省略可 | 「波形」を参照。`noise` には書けない |
| `memo` | 省略可 | 文字列。エンジンは使わない |
| `envelope` | 音符で高さを決める楽器 | 音の大きさの変わり方（次の表） |
| `vibrato` | 省略可（音符で高さを決める楽器だけ） | 音の高さの揺れ（次の表） |
| `pitch` | 打楽器 | 高さ（Hz）。数値1つか点の並び |
| `volume` | 打楽器 | 大きさの点の並び（数値1つは誤り）。最後の点の時刻が1音の長さになる |

`envelope` は4つとも必須。

| 項目 | 決まり |
| --- | --- |
| `attack` | 0 から最大（1）まで上がる時間。0〜10000（ミリ秒） |
| `decay` | 最大から `sustain` まで下がる時間。0〜10000（ミリ秒） |
| `sustain` | 音符の終わりまで保つ大きさ。0〜1 |
| `release` | 音符の終わりから 0 まで消える時間（余韻）。0〜10000（ミリ秒） |

どの変化も直線である。音符が短く、`attack` や `decay` の途中で終わるときは、その時点の大きさから `release` に入る。

`vibrato` は、書くなら3つとも必須。

| 項目 | 決まり |
| --- | --- |
| `delay` | 音の始まりから揺れ始めるまでの時間。0〜10000（ミリ秒） |
| `rate` | 1秒に揺れる回数。0.1〜30 |
| `depth` | 中心から上下それぞれの揺れ幅（半音）。0〜12 |

打楽器の1音の長さは、`volume` の最後の点の時刻（1〜10000 ミリ秒）である。`length` は書けない。`pitch` の点の時刻は1音の長さ以下にする。打楽器は、音符の長さや後ろの休みに関係なく最後まで鳴る（同じパートの次の音が来たら終わる）。

#### パート（`parts` の各項目）

| 項目 | 必須 | 決まり |
| --- | --- | --- |
| `instrument` | 必須 | `instruments` にある楽器の名前 |
| `volume` | 必須 | パートの音量。0〜1 |
| `memo` | 省略可 | 文字列。エンジンは使わない |

#### 部品（`sections` の各項目）

| 項目 | 必須 | 決まり |
| --- | --- | --- |
| `length` | 必須 | 部品の長さ（刻み）。1 以上の整数 |
| `notes` | 必須 | パートの名前から音符の文字列への対応。`{}` でもよい。書かないパートは、その部品の間は休み |
| `memo` | 省略可 | 文字列。エンジンは使わない |

#### 音符の書き方

音符の文字列は、空白（1つ以上）で区切った語を順に読む。語は `音:長さ` か `音:長さ:強さ` である。

```js
"G4:8 A4:4 C5:4:0.5 | -:8 F#4:4 Bb3:4"
```

| 書くもの | 決まり |
| --- | --- |
| 音 | 大文字の `A`〜`G`、続けて `#` か `b`（省略可）、オクターブの数字。`C4` が中央のド、`A4` が 440 Hz。`Cb4` は `B3`、`B#4` は `C5` と同じ。使える高さは `E0`〜`D#10`（20〜20000 Hz） |
| 打楽器の音 | `x`。打楽器のパートには `x` と `-` だけを書ける（音の名前は誤り）。ほかのパートに `x` は書けない |
| 休み | `-` |
| 長さ | 1 以上の整数（刻み） |
| 強さ | 0〜1 の小数（`0.5`・`.5`・`1` など）。省略は 1。休みには書けない |
| 区切り | `\|` は小節の目印で、読み飛ばす。前後を空白で区切る（`G4:8\|` は誤り） |

* 1つのパートの語の長さの合計は、部品の `length` と同じにする。
* 音符は部品の境をまたげない。
* 1つのパートで鳴るのは一度に1音だけである。次の音が来ると、前の音の余韻はそこで終わる（部品の境や、ループのつなぎ目でも同じ）。和音や、余韻を次の音に重ねたいときは、パートを分けて書く。
* パートに `-` を続けて書いても、前の音の余韻（`release`、打楽器の残り）は消えずに鳴る。
* ループの終わり（`loopEnd` の手前）で残っている余韻は、消えずに次の周の頭（`loopStart` の部品）に重なって鳴る。最初の1回の頭には、同じように前奏の余韻が重なる。同じパートが頭で次の音を鳴らすと余韻はそこで終わるので、残したいときは、頭でそのパートを余韻の長さ以上休む。

#### 大きさと重ね方

* 1音の大きさは、パートの `volume` × 音符の強さ × 楽器の大きさ（`envelope` か打楽器の `volume`）で、すべて 1 のとき、出せる最大の 1/4 である。
* パートは足し合わせる。同じパートの音は、余韻もループのつなぎ目も重ならないので、曲の大きさは、出せる最大を 1 として「全パートの `volume` の合計 ÷ 4」を超えない。合計が 4 以下なら、パートがいくつでも曲だけでは割れない（4パートまでは必ず 4 以下になる）。最大を超えた分は切り落とす（音が割れる）。全体の大きさを自動でそろえることはしない。
* 効果音は曲に足して鳴るので、合わせて最大を超えると割れることがある。効果音を重ねる余りを残すには、曲の合計を 4 より小さくする。例えば合計 3.0 なら曲は 0.75 以下で、残りの 0.25 は、`volume` が 1 のパート1本分の大きさである。
* どの音も、効果音のパートと同じく、始まりの 2 ミリ秒と終わりの 5 ミリ秒を 0 につなぐ。

#### 誤りの場所

`tempo`、`instruments.lead.envelope.attack`、`parts.melody.instrument`、`order[1]`、`loopStart` のように、項目をたどって書く。曲の長さの超過は `order`。音符の誤りは `sections.a.notes.melody` で、理由の頭に何番目の語かとその語が付く（`|` は数えない）。例: `sections.a.notes.melody: 3番目の "H4:4" は、知らない音です（…）`。

#### 例

そのまま `.chip.json` のファイルにできる。前奏つき・4パートで、1刻みは 100 ミリ秒、1つの部品は 1.6 秒。前奏 `intro` を1回鳴らした後、`a` と `b` を繰り返す。

```json
{
  "format": "oz-chip",
  "formatVersion": 1,
  "kind": "song",
  "memo": "前奏つきの4パートの曲",
  "tempo": 150,
  "stepsPerBeat": 4,
  "instruments": {
    "lead": {
      "wave": "square", "duty": 0.25,
      "envelope": { "attack": 5, "decay": 80, "sustain": 0.6, "release": 120 },
      "vibrato": { "delay": 200, "rate": 6, "depth": 0.3 }
    },
    "chord": {
      "wave": "square", "duty": 0.125,
      "envelope": { "attack": 0, "decay": 150, "sustain": 0.3, "release": 40 }
    },
    "bass": {
      "wave": "square",
      "envelope": { "attack": 0, "decay": 0, "sustain": 1, "release": 20 }
    },
    "snare": { "wave": "noise", "pitch": [[0, 6000], [90, 2000]], "volume": [[0, 1], [90, 0]] }
  },
  "parts": {
    "melody": { "instrument": "lead", "volume": 0.8 },
    "backing": { "instrument": "chord", "volume": 0.5 },
    "low": { "instrument": "bass", "volume": 0.6 },
    "drum": { "instrument": "snare", "volume": 0.5 }
  },
  "sections": {
    "intro": {
      "length": 16,
      "notes": {
        "low": "C3:4 -:4 G2:4 -:4",
        "drum": "-:8 x:2 -:2 x:2 x:2"
      }
    },
    "a": {
      "length": 16,
      "notes": {
        "melody": "E5:4 G5:4 C6:6 -:2",
        "backing": "-:2 E4:2 -:2 G4:2 -:2 E4:2 -:2 G4:2",
        "low": "C3:4 G2:4 C3:4 G2:4",
        "drum": "-:4 x:4 -:4 x:4"
      }
    },
    "b": {
      "length": 16,
      "notes": {
        "melody": "A5:4 G5:2 F5:2 | D5:4 G5:4:0.7",
        "backing": "-:2 F4:2 -:2 A4:2 -:2 D4:2 -:2 G4:2",
        "low": "F2:4 C3:4 G2:4 D3:4",
        "drum": "-:4 x:4 -:4 x:2 x:2:0.6"
      }
    }
  },
  "order": ["intro", "a", "b"],
  "start": 0,
  "loopStart": 1,
  "loopEnd": 3
}
```
