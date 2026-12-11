# OZ Engine API（3D の層）

`oz/ENGINE_API.md` の分冊で、27章（3D の層）だけを持つ。1〜25章は `oz/ENGINE_API.md`、26章は `oz/ENGINE_API_UI.md` にある。2D だけのゲーム（`oz/three` を import しないゲーム）は、この分冊を読まなくてよい。

## 27. 3D の層

Three.js（r187。`oz/three/vendor/` に同梱）が描く canvas を1枚、2D の canvas の下に重ねられる。3D の層は1枚だけで、2D の API（シーンの `draw`・`layers` など）とは別である。UI と2D の絵は、今までどおり 2D の層に描く。3D の層は 2D のすべてのレイヤー（10章）の奥に描かれ、2D が描かない部分から見える。3D の層は WebGL 2 で描くので、WebGL 2 が使えない端末では `Engine.start` がエラーを投げ、ゲームは始まらない（「エラー」の節）。

```js
import { Layer3D } from 'oz/three';
```

| 操作 | 使える時期 | 内容 |
| --- | --- | --- |
| `Layer3D.attach(canvas)` | `Engine.start` の前に1回 | 3D の canvas（canvas 要素）を渡す |
| `Layer3D.setBackground(color)` | `Engine.start` の後（最初のシーンの `init` の中でもよい） | 背景色（地面の外に見える色）。呼ばないときは `'#000000'` |
| `Layer3D.addGround({ x, y, width, height, color })` | 同上 | 単色の地面を1枚足す。戻り値は地面の操作のための物（`ground`） |
| `Layer3D.addImageGround({ x, y, image })` | 同上 | 画像の地面を1枚足す。戻り値は地面の操作のための物（`ground`） |
| `Layer3D.addBillboard({ image, frame, x, y, flipped })` | 同上 | 立て看板を1枚足す。戻り値は立て看板の操作のための物（`billboard`） |
| `billboard.setFrame({ x, y, width, height })` | `addBillboard` の後 | コマを切り替える。戻り値はない |
| `billboard.setFlipped(flipped)` | 同上 | 左右を反転する（`true`）・元に戻す（`false`）。戻り値はない |
| `billboard.setPosition(x, y)` | 同上 | 足元の位置を変える（地図の座標）。戻り値はない |
| `ground.setOpacity(opacity)`・`billboard.setOpacity(opacity)` | `addGround`・`addImageGround`・`addBillboard` の後 | 不透明度をすぐ変える（0 以上 1 以下）。戻り値はない |
| `ground.fadeTo(opacity, duration)`・`billboard.fadeTo(opacity, duration)` | 同上 | 不透明度を `duration` ミリ秒かけて変える。戻り値はない |
| `ground.setVisible(visible)`・`billboard.setVisible(visible)` | 同上 | 隠す（`false`）・見せる（`true`）。戻り値はない |
| `ground.opacity`・`billboard.opacity` | 同上 | 今の不透明度（読み取り専用の値） |
| `ground.visible`・`billboard.visible` | 同上 | 見せているか（読み取り専用の値） |
| `Layer3D.resetCamera(options)` | `Engine.start` の後 | カメラを投影を選んで作り直し、見下ろしから始める。`options` は省略できる。戻り値はない |
| `Layer3D.moveCamera({ x, y, angle, zoom, duration })` | 同上 | カメラを倒して寄る（戻すのも同じ操作）。戻り値はない |
| `Layer3D.isCameraMoving()` | 同上 | カメラが動いている途中か（`true`／`false`） |
| `Layer3D.groundAt(x, y)` | 同上 | 論理座標の位置に映っている地面の地図の座標 `{ x, y }`。映っていなければ `null` |

`ground` は `addGround`・`addImageGround` の戻り値、`billboard` は `addBillboard` の戻り値で、「立て看板」「薄くする・隠す」の節に使い方を書く。カメラと `groundAt` は「カメラ」「ポインタの位置の地面の座標」の節に書く。

色は `'#rgb'` か `'#rrggbb'` の文字列で指定する。

### import で 3D の層が登録される

`oz/three` を import した時点で、3D の層がエンジンに登録され、`Engine.start` が 3D の canvas を求めるようになる。import しないゲームでは、Three.js も 3D の部分のファイルも読み込まれず、今までと同じに動く。`oz/three` は、静的な import（ファイルの先頭の `import ... from 'oz/three'`）で、`Engine.start` より前に読み込む。`Engine.start` の後に読み込む（動的 import など）とエラーになる。

### import map

3D の部分は Three.js を名前 `three` で import するので、ページの import map に `oz/three` と `three` の2行が要る。

```html
<script type="importmap">
  { "imports": { "oz": "./oz/index.js", "oz/three": "./oz/three/index.js", "three": "./oz/three/vendor/three.module.js", "assets/": "./assets/" } }
</script>
```

`three` の行が無いと、ブラウザが `three` を解決できないエラーを出す（黙って 2D だけにはならない）。利用側から `three` を直接 import してはならない（使うのは `oz/three` だけ）。

### ページの書き方

canvas を2枚置く。2枚を包む要素に `display: grid` を当て、2枚とも `grid-area: 1 / 1` にして重ねる。3D の canvas を先に書く（後に書いた 2D の canvas が上に重なる）。2章の例との差分は、`.stage` の CSS と、canvas が2枚になる点である。

```html
<style>
  html, body {
    margin: 0; height: 100%; background: #000; overflow: hidden;
    touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
  }
  body { display: flex; align-items: center; justify-content: center; }
  canvas { display: block; }
  .stage { display: grid; }
  .stage > canvas { grid-area: 1 / 1; }
</style>
...
<body>
  <div class="stage">
    <canvas id="canvas3d"></canvas>
    <canvas id="canvas2d"></canvas>
  </div>
  <script type="module" src="./js/main.js"></script>
</body>
```

* 2枚の canvas の表示の大きさ・画素数は、エンジンが同じ値を当てる。CSS で大きさを指定しない。
* 入力（ポインタ）は 2D の canvas だけで受ける（16章）。2D の canvas が 3D の canvas をちょうど覆うので、3D の canvas にポインタは届かない。

### 3D の canvas の渡し方と最小の起動例

`Layer3D.attach(canvas)` を `Engine.start` の前に1回呼ぶ。`Engine.start` に 3D の引数はない。最初のシーンの `init` の中でも `setBackground`・`addGround` を使える。

```js
import { Engine, Scene } from 'oz';
import { Layer3D } from 'oz/three';

class GameScene extends Scene {
  init() {
    Layer3D.setBackground('#1c2838');
    Layer3D.addGround({ x: 120, y: 65, width: 240, height: 140, color: '#3f7d4a' });
  }
}

Layer3D.attach(document.querySelector('#canvas3d'));
Engine.start({
  canvas: document.querySelector('#canvas2d'),
  width: 480,
  height: 270,
  layers: ['ui'],
  integerScale: true, // ドット絵のにじみ止め（「描画先と拡大（にじみ止め）」の節）
  scene: new GameScene(),
});
```

### 背景色

`Layer3D.setBackground(color)` は、地面に覆われない部分に見える色を決める。呼ばないときは `'#000000'`。何度呼んでもよく、最後に呼んだ色になる。

### 描画先と拡大（にじみ止め）

3D の層は、論理解像度ちょうどの大きさの描画先に描かれ、その結果が canvas の画素数いっぱいに、最も近い画素で拡大されて写る（なめらかに補間しないので、にじまない）。

* 描画先の 1 画素は、論理解像度の 1 単位（地図の 1 単位）に当たる。論理解像度が整数でないときは、描画先の大きさを四捨五入する（1 単位 = 描画先の 1 画素になるのは整数のとき）ので、論理解像度は整数にすることを勧める。
* ドット絵には `integerScale: true`（3章・4章）を勧める。1倍が収まる限り、canvas の画素数が論理解像度の整数倍になり、描画先の 1 画素が canvas の n × n 画素になる（1倍も収まらないときは、4章のとおり既定の収め方に戻る）。`integerScale` を指定しないときも同じ仕組みで描くが、倍率が整数でないと画素の大きさが不揃いになる。
* 描画先の大きさは論理解像度だけで決まり、ウィンドウの大きさには左右されない。

### 色

3D の層の色は、Canvas 2D と同じ値で描かれる。

* 色は `'#rgb'`・`'#rrggbb'` の形で指定し、その値のまま描かれる（2D の `fillStyle` に同じ文字列を指定したときと同じ値になる）。背景色（`setBackground`）と単色の地面（`addGround`）が対象である。
* 色の値は線形に直さず、そのまま混ぜる（Canvas 2D と同じ）。半透明の重なりは、Canvas 2D の通常の重ね方（source-over）と同じ式で混ぜる。
* 半透明の画素の重なりの結果は、ブラウザの丸めの違いで値が 1 ほどずれることがある。不透明の色の値は一致する。

### 単色の地面と地図の座標

`Layer3D.addGround({ x, y, width, height, color })` は、単色の長方形の地面を1枚足す。

* `x`・`y`：地面の左上（地図の座標。有限の数値）。`width`・`height`：大きさ（正の有限数）。
* 地図の座標は 2D の論理座標と同じ（x は右、y は下）。
* 光の当たらない単色である（陰影はつかない）。
* 地面は置いた順で重なり、後から置いた地面が上になる。重なった部分はちらつかない。
* 戻り値は地面の操作のための物 `ground`（薄くする・隠す操作を持つ。「薄くする・隠す」の節）。地面を取り除く・動かす操作はない。

### 画像の地面

`Layer3D.addImageGround({ x, y, image })` は、画像を貼った地面を1枚足す。

* `x`・`y`：画像の左上（地図の座標。有限の数値）。`image`：`Assets.image(名前)`（20章）が返す画像（`width`・`height` が 1 以上の整数のもの）。
* 画像の 1 画素 = 地図の 1 単位。地面は (x, y) から幅 `image.width`・高さ `image.height` の範囲を覆う。画像の一部の範囲や拡大縮小の指定はない。
* 画像は最も近い画素で貼られ（補間しない）、色の値は画像のまま使われる。色の情報（ICC プロファイル・gAMA など）を埋め込まない PNG を勧める（3D の層は画像の色の情報で変換しないが、Canvas 2D は変換するため、埋め込むと 2D と色がずれる）。
* 読み込みに失敗した画像（透明な 1 × 1）は、そのまま透明な 1 × 1 の地面になる（エラーにならない）。
* 同じ画像（`Assets.image` が返す同じもの）を何度置いても、画像は GPU に1回だけ送られる。
* 単色の地面と同じく、置いた順で重なる（後から置いた方が上。単色と画像が混ざっても同じ）。半透明・透明の部分では、後ろの地面が見える。
* 戻り値は地面の操作のための物 `ground`（「薄くする・隠す」の節）。取り除く・動かす操作はない。

### テクスチャの大きさの上限

画像の幅か高さが、端末の扱えるテクスチャの上限（端末で違う。多くは 4096 以上）を超えると、`addImageGround` と `addBillboard` はエラーを投げる（黙って縮めない）。大きな地図は、複数の画像に分けて並べて置く。

### 立て看板

`Layer3D.addBillboard({ image, frame, x, y, flipped })` は、画像のコマ1枚を立て看板として足し、操作のための物 `billboard` を返す。

* `image`：`Assets.image(名前)`（20章）が返す画像（`width`・`height` が 1 以上の整数のもの）。
* `frame`：画像の中のコマ `{ x, y, width, height }`（左上と大きさ。`x`・`y` は 0 以上の整数、`width`・`height` は 1 以上の整数）。渡したオブジェクトは写されるので、後から書き換えても影響しない。
* `x`・`y`：足元（地図の座標。有限の数値）。`flipped`：左右の反転（省略可。`true` か `false`。既定は `false`）。
* 画像の 1 画素 = 地図の 1 単位の大きさで立つ。足元の換算は次の式で、コマの左上は地図の (left, top)、大きさは `width` × `height` になる（足元はコマの下端の中央。幅が奇数のときは中央の画素の左下の角）。

```js
const left = x - Math.floor(width / 2);
const top = y - height;
```

* 立て看板は常にカメラのほうを向く（カメラの面に平行に立つ）。見下ろし（角度 90）では、コマは 2D で同じ位置に描いたときと同じ向きで見える。カメラを倒すと一緒に倒れて立って見える（「カメラ」の節）。
* 反転すると、コマが占める範囲は変わらず、中の絵だけが左右入れ替わる。
* コマのうち画像の外にはみ出した部分は描かれず、エラーにもならない（Canvas 2D の `drawImage` が元の範囲を画像に切り詰めるのと同じ）。描く部分がまったく無いコマは何も見えない。読み込みに失敗した画像（透明な 1 × 1）でもエラーにならない。コマの指定の書き間違い（画像より大きい範囲）はエラーで気づけないので、見えないときは `frame` を確かめる。
* 同じ画像（`Assets.image` が返す同じもの）の立て看板は、同じテクスチャを共有する（立て看板ごとに画像を送らない）。画像の色・補間・上限は「画像の地面」「テクスチャの大きさの上限」と同じ（`addBillboard` を呼んだその場で上限を確かめる）。
* `billboard` の操作は、どれも結果が次の描画から反映され、戻り値はない。引数が正しくなければ `Error` を投げる。
  * `billboard.setFrame({ x, y, width, height })`：コマを切り替える（同じ画像の別の範囲。`frame` と同じ条件）。
  * `billboard.setFlipped(flipped)`：`true` で反転、`false` で元に戻す。
  * `billboard.setPosition(x, y)`：足元の位置を変える（地図の座標。有限の数値）。
* 立て看板を取り除く操作はない。薄くする・隠す操作は「薄くする・隠す」の節にある。コマ送りの時間（いつ `setFrame` を呼ぶか）はゲームが決める。

```js
const person = Layer3D.addBillboard({
  image: Assets.image(IMAGE.person), frame: { x: 0, y: 0, width: 15, height: 24 }, x: 120, y: 120,
});
// 毎フレームの update の中で
person.setFrame({ x: 15 * frameIndex, y: 0, width: 15, height: 24 });
person.setFlipped(facingLeft);
person.setPosition(px, py);
```

### 薄くする・隠す

地面（`addGround`・`addImageGround` の戻り値 `ground`）と立て看板（`billboard`）は、同じ5つの操作を持つ。

| 操作 | 内容 |
| --- | --- |
| `setOpacity(opacity)` | 不透明度をすぐ変える（0 以上 1 以下の数値。1 が元のまま、0 で見えない）。だんだん変えている途中なら、その動きを取りやめる |
| `fadeTo(opacity, duration)` | 不透明度を、今の値から `opacity` へ、`duration` ミリ秒（0 以上の有限の数値。0 ならすぐ）かけて変える。途中で次の `fadeTo` を呼んだら、その時点の不透明度から動き始める |
| `setVisible(visible)` | 隠す（`false`）・見せる（`true`）。一瞬で切り替える |
| `opacity`（読み取り専用） | 今の不透明度。だんだん変えている途中なら、その時点の値 |
| `visible`（読み取り専用） | 見せているか（`setVisible` で決めた値。初めは `true`。不透明度とは別） |

* 戻り値はない。結果は次の描画から反映される。引数が正しくなければ `Error` を投げる（「エラー」の節）。`fadeTo` は `opacity`、`duration` の順に確かめる。
* `ground` と `billboard` は凍結した物で、`opacity`・`visible` は読むだけの値（代入すると `TypeError`）。`const o = ground.opacity` のように読むたびに今の値が返り、`{ ...ground }` のように展開して写すと、その時点の値が写されて動かなくなるので、展開しない。
* 隠しても不透明度の値は変わらず、だんだん変える動きも止まらない。見せると、その時点の不透明度で見える。
* だんだん変える速さは「早く始まり、ゆっくり止まる」形に固定されている。`p` = 経過時間 ÷ `duration`（0〜1）として、`動き始めの値 + (目標 − 動き始めの値) × (1 − (1 − p)³)`（動き始めの値は `fadeTo` を呼んだ時点の値）。終わったときの値は指定した値ちょうどになる。
* 動きはゲームの時間で進む。1ティックごとに、そのティックの更新（`update`）の前に進む（「カメラ」の節の「動きの進み方」と同じ）。`Engine.timeScale` を小さくすると遅くなり、`0` なら止まる。
* 薄くした物は、Canvas 2D で `globalAlpha` にその値を入れて描いたときと同じ式で重なる（色は 2D と同じ考え方で、画像の色に不透明度を掛けて重ねる）。不透明度が 1 のときと 0 のときは 2D に同じに描いたものと画素単位で一致し、途中の値では各色が 1 段階ほどずれることがある（丸めの違い）。
* 同じ画像（`Assets.image` が返す同じもの）を使う別の地面・立て看板には影響しない。1つの物の不透明度を変えても、同じ画像の他の物は変わらない（画像は GPU に1回だけ送られる）。
* 描く順は変わらない。薄くしても順の決まりに影響せず、隠した物は描かれないだけで、残りの物の順も変わらない（「描く順」の節）。

```js
const roof = Layer3D.addImageGround({ x: 300, y: 60, image: Assets.image(IMAGE.roof) });
const person = Layer3D.addBillboard({
  image: Assets.image(IMAGE.person), frame: { x: 0, y: 0, width: 15, height: 24 }, x: 120, y: 200,
});
roof.fadeTo(0, 800);       // 屋根を 0.8 秒かけて消す（下の地図が見える）
roof.fadeTo(1, 800);       // 屋根を戻す
person.setVisible(false);  // 人を隠す
person.setOpacity(0.5);    // 半透明にする
console.log(roof.opacity, person.visible);
```

### カメラ

カメラは、初めは正投影で、真上から地図を見下ろす（「座標の対応とカメラ」の節）。次の3つの操作で、投影を選び直し（`resetCamera`）、倒して寄り、元に戻し（`moveCamera`）、動いている途中かを確かめられる（`isCameraMoving`）。

#### `Layer3D.resetCamera(options)`

カメラを作り直し、見下ろし（寄る先の点 = 地図の中心 `(幅 / 2, 高さ / 2)`、角度 90、倍率 1）から始める。`Engine.start` の後（最初のシーンの `init` の中でもよい）に使え、何度呼んでもよい。呼ばないときは正投影の見下ろし。

* `options`：省略できる。`{ projection, fov }`。
  * `projection`：`'orthographic'`（正投影。省略時）か `'perspective'`（透視投影）。
  * `fov`：透視投影の縦の画角（度。0 より大きく 180 より小さい。省略時 45）。`projection` が `'perspective'` のときだけ指定できる（正投影で指定するとエラー。書き間違いに気づけるように）。
* カメラが動いている途中に呼んだときは、動きを取りやめて見下ろしから始める（エラーにならない）。不透明度の動きには影響しない。
* 透視投影の見下ろしは、地面も立て看板もカメラの面に平行で同じ距離にあり、地図の 1 単位が論理解像度の 1 画素になる距離に置かれるので、正投影とほぼ同じ範囲が写る。透視投影では、2D と画素単位で一致することは約束しない。

#### `Layer3D.moveCamera({ x, y, angle, zoom, duration })`

カメラを、寄る先の点・見下ろす角度・倍率へ、時間をかけて動かす。4つの値と時間のすべてを指定する（省略できない）。

* `x`・`y`：寄る先の点（地図の座標。有限の数値）。動き終わったとき、この点が画面の中心に映る。
* `angle`：見下ろす角度（地面からの角度、度。0 以上 90 以下）。90 が真上からの見下ろし、10〜15 が横寄りの視点、0 が真横。
* `zoom`：見下ろしと比べた拡大の倍率（正の有限数）。1 なら寄らない。正投影では写す範囲が `1 ÷ zoom` になる。透視投影では、寄る先の点のところで、カメラの面に平行な向き（地図の x の向き）の 1 単位が `zoom` 画素になる。地図の y の向きは、倒した分だけ縮んで見える（正投影も同じ）。
* `duration`：かかる時間（ミリ秒。0 以上の有限の数値）。0 なら呼んだその場でその状態になる。
* **倒れる向き**：カメラは常に地図の北（y の小さい向き）を向いたまま、南側（y の大きい側）へ倒れる。画面の左右は地図の x の向きのまま変わらない。倒すと、地図の y の大きい物がカメラの手前に来る（角度 0 の真横でも向きは定まる）。
* **速さの変化**：寄る先の点の x・y、角度、倍率の4つを、それぞれ「早く始まり、ゆっくり止まる」形で動かす。`p` = 経過時間 ÷ `duration`（0〜1）として、`動き始めの値 + (目標 − 動き始めの値) × (1 − (1 − p)³)`（動き始めの値は `moveCamera` を呼んだ時点の値。始めの速さは平均の 3 倍で、終わりで 0 になる。行き過ぎない）。角度は 0〜90 の数値のまま補うので、途中で跳ねたり裏返ったりしない。動き終えたときの値は指定した値ちょうどになる。
* **途中で次の動きを指定したとき**：その時点の4つの値から、新しい目標へ向かって動き始める（位置・向きは跳ばない。速さは変わる）。
* **元に戻す**：別の操作はなく、同じ `moveCamera` で見下ろしの状態（`{ x: 幅 / 2, y: 高さ / 2, angle: 90, zoom: 1, duration }`）を指定する。倒すときと同じ動き方で戻る。見下ろしの正投影に戻し終えれば、2D との画素単位の一致も戻る。
* 立て看板は、常にカメラのほうを向く（カメラの面に平行に立つ）ので、カメラを倒すと一緒に倒れ、横寄りの視点では立って見える。正投影では、立て看板は 1 単位 = `zoom` 画素で縦横とも同じ大きさに写る。

#### `Layer3D.isCameraMoving()`

カメラが動いている途中なら `true`、止まっていれば `false`（`duration: 0` の `moveCamera` の直後と `resetCamera` の直後は `false`）。`Engine.start` の後に使える。

#### 動きの進み方

* カメラ（と不透明度）の動きはゲームの時間で進む。固定ティック（11章）ごとに、そのティックの `update` の前に、1ティックの長さ（`update` に渡る `dt` と同じ値）だけ進む。`Engine.timeScale`（12章）を小さくするとティックの回る数が減って遅くなり、`0` ならティックが回らず止まる（描画は続くので、止まった絵が出続ける）。1フレームで進む時間の上限（5ティック分。11章）にも、ティックの数を通して従う。
* このため、`update` の中で読む `Layer3D.groundAt`・`Layer3D.isCameraMoving()`・不透明度は、そのティックの分まで進んだ値になる。`update` の中で `moveCamera`・`fadeTo` を呼んだときは、次のティックから進み始める（`duration` が 0 のときは、呼んだその場で変わる）。

#### 写る範囲と見え方の注意

* **写す奥行きの限界**：寄る先の点から、カメラの向きに沿って前後 100000 単位までの物が写る（正投影。角度・倍率によらない）。透視投影では、寄る先の点から奥へ 100000 単位まで写り、カメラのすぐ手前（寄る先の点までの距離の 1/100 より近い）の物は写らない。横寄りの視点で透視投影の地平線が画面に入ると、地面は奥へ続くが、限界より奥は写らず背景色になる。
* **透視投影で地平線が画面に入る条件**：透視投影では、見下ろす角度 `angle` が縦の画角 `fov` の半分より小さいと、画面の上の端が水平より上を向き、地平線が画面に入る（既定の画角 45 では `angle` が 22.5 より小さいとき。目安）。見せたくなければ、`resetCamera` で `fov` を小さくするか、`moveCamera` の `angle` を大きくする（倒し方を浅くする）。
* 倒していく途中も、描き方は「描画先と拡大（にじみ止め）」の節のとおり（論理解像度の描画先に最も近い画素で描いて拡大する）で、地面・立て看板のドット絵はにじまない。ただし、倒している間は地面の画素の取り方が毎フレーム変わるので、ドットの並びがざわざわ動いて見えることがある。
* 立て看板の描く順は、倒しても毎フレーム入れ替わらない（カメラからの近さは足元の地図の y だけで決まり、y が大きいほど手前。「描く順」の節）。

```js
// 屋根のあたりへ、横寄りの視点（角度 12）で 2 倍に寄る（1 秒）
Layer3D.moveCamera({ x: 348, y: 92, angle: 12, zoom: 2, duration: 1000 });
// 元に戻す（見下ろしの状態を指定する。論理解像度が 480 × 270 の例）
Layer3D.moveCamera({ x: 240, y: 135, angle: 90, zoom: 1, duration: 1000 });
// 透視投影（画角 45 度）で作り直し、見下ろしから始める
Layer3D.resetCamera({ projection: 'perspective' });
// 正投影の見下ろしに戻す
Layer3D.resetCamera();
// 動いている途中か
if (!Layer3D.isCameraMoving()) { /* 止まっている */ }
```

### ポインタの位置の地面の座標

`Layer3D.groundAt(x, y)` は、論理座標 `(x, y)` の位置に映っている地面（高さ 0 の平面）の地図の座標を返す。`Engine.start` の後に使える。

* `x`・`y`：論理座標（`onPointer`（16章）で届く `x`・`y` と同じ。有限の数値）。画面の外の論理座標（押したまま canvas の外へ出たときなど）も、同じ式で延ばして求める。
* 戻り値：映っている地面の地図の座標 `{ x, y }`（呼ぶたびに新しいオブジェクト。小数になることがある）。地面の平面が映っていなければ `null`。地面・立て看板を置いているかどうかは問わない（平面そのものを求める）。
* `null` になるとき：その位置が地平線より上（横寄りの視点で、地面より上の空）か水平のとき。カメラの写す奥行きの限界（「カメラ」の節）の外のとき。
* **どの時点のカメラで求めるか**：呼んだ時点のカメラで求める。`onPointer` の中では、いま画面に出ている絵（直前のフレームの描画）と同じカメラで求まる。`update` の中では、そのティックまで進めたカメラで求まる（そのフレームの最後のティックなら、このあと描かれる絵と同じ）。カメラが動いている途中でも合う。`moveCamera` の `duration` が 0 のときと `resetCamera` を呼んだときは、その場で変わる。
* 正投影の見下ろし（倍率 1、寄る先の点が地図の中心）では、論理座標と同じ値を返す（整数の論理座標なら値もちょうど同じ。小数では丸めの差が出ることがある）。

```js
onPointer(p) {
  const g = Layer3D.groundAt(p.x, p.y);
  if (g === null) {
    marker.setVisible(false);              // 地面が映っていない
  } else {
    marker.setPosition(Math.round(g.x), Math.round(g.y));
    marker.setVisible(true);
  }
}
```

### 描く順

3D の層の物は、深さではなく、次の決まった順だけで重なる（前の物の上に、後の物を描く）。

1. 地面（単色・画像）：置いた順（後から置いた方が上）。
2. 立て看板：地面のすべての後に、次の順で描く。
   * カメラから遠い方が先（近い方が手前）。
   * 近さが同じなら、足元の地図の y が小さい方が先（y が大きい方が手前）。真上からの見下ろしでは、どの立て看板も近さが同じなので、y の小さい順になる。
   * y も同じなら、置いた順で後の方が手前。

* 立て看板は地面の後に描くので、地面と同じ高さでも地面に隠れず、ちらつかない。
* 透明・半透明の部分の後ろにある物（地面・奥の立て看板）は見え、半透明どうしも描く順のとおりに重なる。
* カメラからの近さは 1/1000 単位に丸めて比べる。
* カメラを倒すと、近さは足元の地図の y だけで決まり、y が大きいほど手前になる（正投影でも透視投影でも同じ）。見下ろしでは、上のとおり y の小さい順になる。
* 隠した物は描かれないだけで、残りの順は変わらない。不透明度は順に影響しない（薄くした物も、同じ順で重なる）。

### 2D の層で同じ絵を描く

3D の層と同じ絵を 2D の層に描くには、`ctx.imageSmoothingEnabled = false` にして、3D の層に置いたのと同じ位置・同じ順で描く。

```js
ctx.save();
ctx.imageSmoothingEnabled = false;
// 画像の地面（addImageGround({ x, y, image }) と同じ位置）
ctx.drawImage(Assets.image(IMAGE.map), x, y);
// 立て看板（addBillboard({ image, frame, x: footX, y: footY, flipped }) と同じ位置。frame の (fx, fy, w, h)）
const left = footX - Math.floor(w / 2);
const top = footY - h;
const image = Assets.image(IMAGE.person);
if (!flipped) {
  ctx.drawImage(image, fx, fy, w, h, left, top, w, h);
} else {
  ctx.save();
  ctx.translate(left + w, top);
  ctx.scale(-1, 1);
  ctx.drawImage(image, fx, fy, w, h, 0, 0, w, h);
  ctx.restore();
}
ctx.restore();
```

* 描く順は「描く順」の節と同じにする。地面は置いた順に、その後に立て看板を y の小さい順（同じ y は置いた順）に描く（真上からの場合）。
* 薄くした物は `ctx.globalAlpha = ground.opacity`（立て看板は `billboard.opacity`）にして描き（描いた後に `1` に戻す。`ctx.save()`／`ctx.restore()` の中で行うとよい）、隠した物（`visible` が `false`）は描かない。「薄くする・隠す」の節のとおり、不透明度が 1 と 0 のときは一致し、途中の値では各色が 1 段階ほどずれることがある。
* 次の条件がすべて揃うとき、3D の層の絵は 2D に同じに描いたものと位置・色が画素単位で一致する（不透明の画素。半透明の画素は値が 1 ほどずれることがある）。
  * 正投影の見下ろし（`resetCamera` を呼ばないか正投影で作り直したまま、または `moveCamera` で地図の中心・角度 90・倍率 1 に動き終えた後）、論理解像度が整数。
  * `integerScale: true` で、1倍が収まる画面であること（1倍も収まらないときは既定の収め方に戻り、一致しない。「描画先と拡大」の節と 4章）。
  * 地面・立て看板の座標が整数（コマは整数で指定する）。
* 座標が整数でないとき、`integerScale` を指定しないとき、1倍も収まらない画面では、表示はされるが一致は約束しない。

### 座標の対応とカメラ

地図の座標 (x, y) は、3D の座標 (X, Y, Z) = (x, 0, y) に対応する。地面は高さ Y = 0 の平面にあり、3D の上向きは +Y である。

カメラは、初めは（`resetCamera` を呼ばないとき）正投影で、地図を真上から見て、論理解像度の全体をちょうど写す（正投影の見下ろし）。画面の右が地図の x の増える向き、画面の下が地図の y の増える向きである。このため、2D の (x, y) と地面の (x, y) は同じ位置に見える（2D の枠を地面にそろえて描ける）。投影を選び直す・倒す・寄る操作は「カメラ」の節にある。倒しても、画面の左右は地図の x の向きのままである。

### 表示の大きさ

2枚の canvas に同じ表示の大きさと画素数をエンジンが当て、ウィンドウの大きさに追従する（4章）。`integerScale`（3章・4章）は 2D と 3D の両方に効く。3D の描画のアンチエイリアスは使わない。

### 1フレームの中で描かれる順

入力の配信 → ティックごとに（3D の層の動き（カメラ・不透明度）を進める → 更新）→ 3D の層の描画 → 2D の各レイヤー（10章）→ FPS の表示。3D の層の描画で起きた例外は、シーンのメソッドの例外と同じくループを止める（15章）。

### エラー

| 起きる場所 | 文 |
| --- | --- |
| `Layer3D.attach` | `[oz] Layer3D.attach: canvas (canvas 要素) が渡されていません` |
| 同上 | `[oz] Layer3D.attach: すでに canvas を渡しています` |
| 同上 | `[oz] Layer3D.attach: Engine.start の後には使えません` |
| `setBackground`・`addGround`・`addImageGround`・`addBillboard`・`resetCamera`・`moveCamera`・`isCameraMoving`・`groundAt` を `Engine.start` の前に呼ぶ | `[oz] Layer3D.<操作名>: Engine.start の前には使えません` |
| 色が `'#rgb'`・`'#rrggbb'` の形でない | `[oz] Layer3D.<操作名>: color は '#rgb' か '#rrggbb' の形の文字列で指定してください` |
| `addGround` の引数 | `ground (地面の設定オブジェクト) が渡されていません`、`x / y は有限の数値で指定してください`、`width / height は正の有限数で指定してください`（文の頭は `[oz] Layer3D.addGround: `） |
| `addImageGround` の引数 | `ground (地面の設定オブジェクト) が渡されていません`、`x / y は有限の数値で指定してください`、`image は Assets.image(名前) が返す画像で指定してください`（文の頭は `[oz] Layer3D.addImageGround: `） |
| `addBillboard` の引数 | `billboard (立て看板の設定オブジェクト) が渡されていません`、`x / y は有限の数値で指定してください`、`image は Assets.image(名前) が返す画像で指定してください`、`frame は { x, y, width, height }（x・y は 0 以上の整数、width・height は 1 以上の整数）で指定してください`、`flipped は true か false で指定してください`（文の頭は `[oz] Layer3D.addBillboard: `。この順に確かめる。`flipped` は省略できる） |
| `billboard.setFrame` の引数 | `frame は { x, y, width, height }（x・y は 0 以上の整数、width・height は 1 以上の整数）で指定してください`（文の頭は `[oz] Layer3D.billboard.setFrame: `） |
| `billboard.setFlipped` の引数 | `flipped は true か false で指定してください`（文の頭は `[oz] Layer3D.billboard.setFlipped: `） |
| `billboard.setPosition` の引数 | `x / y は有限の数値で指定してください`（文の頭は `[oz] Layer3D.billboard.setPosition: `） |
| `resetCamera` の引数 | `options (カメラの設定オブジェクト) はオブジェクトで指定してください`、`projection は 'orthographic' か 'perspective' で指定してください`、`fov は projection が 'perspective' のときだけ指定できます`、`fov は 0 より大きく 180 より小さい数値（度）で指定してください`（文の頭は `[oz] Layer3D.resetCamera: `。この順に確かめる） |
| `moveCamera` の引数 | `move (カメラの動きの設定オブジェクト) が渡されていません`、`x / y は有限の数値で指定してください`、`angle は 0 以上 90 以下の数値（度）で指定してください`、`zoom は正の有限数で指定してください`、`duration は 0 以上の有限の数値（ミリ秒）で指定してください`（文の頭は `[oz] Layer3D.moveCamera: `。この順に確かめる） |
| `groundAt` の引数 | `x / y は有限の数値で指定してください`（文の頭は `[oz] Layer3D.groundAt: `） |
| `ground.setOpacity`・`ground.fadeTo`（`billboard.` も同じ）の `opacity` | `opacity は 0 以上 1 以下の数値で指定してください`（文の頭は `[oz] Layer3D.ground.<操作名>: ` か `[oz] Layer3D.billboard.<操作名>: `） |
| `ground.fadeTo`・`billboard.fadeTo` の `duration` | `duration は 0 以上の有限の数値（ミリ秒）で指定してください`（文の頭は上と同じ。`opacity`、`duration` の順に確かめる） |
| `ground.setVisible`・`billboard.setVisible` の引数 | `visible は true か false で指定してください`（文の頭は上と同じ） |
| 画像の幅か高さがテクスチャの上限を超える | `[oz] Layer3D.<addImageGround か addBillboard>: 画像の大きさ（<幅> × <高さ>）が、この端末で使えるテクスチャの上限（<上限>）を超えています（大きな画像は複数に分けて置いてください）` |
| `Engine.start`（`oz/three` を import したのに `attach` していない） | `[oz] Engine.start: 3D の層の canvas が渡されていません（…Layer3D.attach(canvas) を呼んでください）` |
| `Engine.start`（3D の canvas が 2D の canvas と同じ要素） | `[oz] Engine.start: 3D の層の canvas に 2D の canvas（canvas）と同じ要素は使えません` |
| `Engine.start`（WebGL 2 が使えない） | `[oz] Engine.start: WebGL が使えないため 3D の層を作れません（…）`。原因は `cause`。ループは始まらない |
| `oz/three` を `Engine.start` の後に読み込んだ | `[oz] registerLayer3D: Engine.start の後には登録できません（…）` |
| `oz/three` が別の URL で2回読み込まれた | `[oz] registerLayer3D: 3D の層はすでに登録されています（…）` |
