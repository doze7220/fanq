/**
 * 責務: 空の太陽と月のドット絵のデータとパレットを持つ。絵の形は js/view/pixelArt.js の PixelArt。
 * 使うのは js/view/skyView.js だけ。何も import しない。
 */

/**
 * 太陽と月のパレット。文字 → 色（`'#rrggbb'`）。
 * `O` は太陽の縁、`Y` は太陽の中、`M` は月の明るい部分、`m` は月の影の縁。
 * @type {Readonly<Record<string, string>>}
 */
export const SKY_PALETTE = Object.freeze({
  O: '#ffb038',
  Y: '#fff0a0',
  M: '#f4f0d8',
  m: '#c8c4a8',
});

/**
 * 太陽のドット絵（10×10。丸に明るい縁）。`anchor` は中心。
 * @type {import('./pixelArt.js').PixelArt}
 */
export const SUN_ART = Object.freeze({
  rows: Object.freeze([
    '...OOOO...',
    '..OYYYYO..',
    '.OYYYYYYO.',
    'OYYYYYYYYO',
    'OYYYYYYYYO',
    'OYYYYYYYYO',
    'OYYYYYYYYO',
    '.OYYYYYYO.',
    '..OYYYYO..',
    '...OOOO...',
  ]),
  anchor: Object.freeze({ x: 5, y: 5 }),
});

/**
 * 月のドット絵（10×10。右が欠けた三日月）。`anchor` は中心。
 * @type {import('./pixelArt.js').PixelArt}
 */
export const MOON_ART = Object.freeze({
  rows: Object.freeze([
    '...MMMM...',
    '..MMMm....',
    '.MMMm.....',
    '.MMMm.....',
    '.MMm......',
    '.MMm......',
    '.MMMm.....',
    '.MMMMm....',
    '..MMMMMm..',
    '...MMMM...',
  ]),
  anchor: Object.freeze({ x: 5, y: 5 }),
});
