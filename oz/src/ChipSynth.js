/**
 * @fileoverview 責務: 検証済みのピコピコ音のデータからの波形の計算だけ。
 * 検証・読み込み・再生・保持はしない。
 */

/** @typedef {import('./ChipFormat.js').ChipData} ChipData */
/** @typedef {import('./ChipFormat.js').ChipPart} ChipPart */
/** @typedef {import('./ChipCheck.js').ChipPoint} ChipPoint */

/** 各パートに掛ける大きさ（4本を重ねても 1 を超えない）。 */
const PART_GAIN = 1 / 4;

/** パートの始まりを 0 からつなぐ長さ（ミリ秒）。 */
const FADE_IN_MS = 2;

/** パートの終わりを 0 へつなぐ長さ（ミリ秒）。 */
const FADE_OUT_MS = 5;

/** 高さと大きさをまとめて書き出す点の数（1点ごとに関数を呼ばないため）。 */
const BLOCK = 256;

/** `addVoice` が使い回す、今の区間の高さ（Hz）。 */
const pitchBlock = new Float64Array(BLOCK);

/** `addVoice` が使い回す、今の区間の大きさ。 */
const volumeBlock = new Float64Array(BLOCK);

/**
 * ノイズの 17 ビットの並びの初期値。`1` にすると、はじめの 16 回が同じ値になり、
 * 低い音では鳴り始めが無音に聞こえるので使わない。
 */
const NOISE_SEED = 0x0d2f5;

/**
 * ±1 の値を出す波の状態。進み具合の単位は、矩形波は周期、ノイズは並びを進める回数で、
 * どちらも1点ごとに `pitch / sampleRate` だけ進む。位相を剰余で持つと丸めの誤差で切り替わりが
 * 二重に出ることがあるので、次の切り替わりまでの残りを持つ。
 * @typedef {Object} ChipSource
 * @property {number} value 今の値（+1 か -1）
 * @property {number} remaining 次に切り替わる（ノイズは次に進める）までの残り
 * @property {() => void} advance 残りが尽きたときに呼ぶ。`value` を次の値にし、`remaining` に次の区間の長さを足す
 */

/**
 * 音の中の点 `from` から `count` 点分の値を、`values` の先頭から書き出す関数。
 * `addVoice` は、前から順に、区間を飛ばしも戻りもせずに呼ぶ。`values` は呼ぶたびに使い回される。
 * @callback ChipFill
 * @param {Float64Array} values 書き出す先
 * @param {number} from 音の頭から数えた始まりの点
 * @param {number} count 書き出す点の数（`values` の長さ以下）
 * @param {number} sampleRate 1秒の点の数
 * @returns {void}
 */

/**
 * 点の並びを前へ進みながら書き出す関数を作る。点 n の時刻は `n * 1000 / sampleRate` ミリ秒。
 * ちょうど点の時刻では後の点の値、最後の点の後はその値のまま。
 * 作った関数は読む位置を持つので、音1つごとに作り直す。
 * @param {ReadonlyArray<ChipPoint>} points 点の並び（最初の時刻は 0。変えない）
 * @param {'pitch' | 'volume'} kind 2点の間の変わり方。`pitch`（高さ）は等しい比、`volume`（大きさ）は直線
 * @returns {ChipFill} 書き出す関数
 */
export function makePointFill(points, kind) {
  const isPitch = kind === 'pitch';
  const last = points.length - 1;
  let i = 0;
  return (values, from, count, sampleRate) => {
    let k = 0;
    while (k < count) {
      // 点の値は区間ごとに取り出す。1点ごとに配列を分解すると、ロードの時間の大半を占める
      const t0 = points[i][0];
      const v0 = points[i][1];
      if (i === last) {
        values.fill(v0, k, count);
        return;
      }
      const t1 = points[i + 1][0];
      const v1 = points[i + 1][1];
      const span = t1 - t0;
      const ratio = v1 / v0;
      const diff = v1 - v0;
      for (; k < count; k++) {
        const time = ((from + k) * 1000) / sampleRate;
        if (t1 <= time) break;
        const u = (time - t0) / span;
        values[k] = isPitch ? v0 * ratio ** u : v0 + diff * u;
      }
      if (k < count) i++;
    }
  };
}

/**
 * 矩形波の状態を作る。周期の頭は +1 で、`duty` の分が過ぎると -1 になる。
 * @param {number} duty 1周期のうち +1 の割合
 * @returns {ChipSource} 波の状態
 */
function makeSquare(duty) {
  return {
    value: 1,
    remaining: duty,
    advance() {
      this.value = -this.value;
      this.remaining += this.value > 0 ? duty : 1 - duty;
    },
  };
}

/**
 * ノイズの状態を作る（PSG と同じ 17 ビットの並び）。値が変わらない回もある。
 * @returns {ChipSource} 波の状態
 */
function makeNoise() {
  let register = NOISE_SEED;
  return {
    value: register & 1 ? 1 : -1,
    remaining: 1,
    advance() {
      const bit = (register ^ (register >> 3)) & 1;
      register = (register >> 1) | (bit << 16);
      this.value = register & 1 ? 1 : -1;
      this.remaining += 1;
    },
  };
}

/**
 * 段差の角をならす補正（PolyBLEP）のうち、段差の手前の点に足す値。
 * 段差を幅2点の三角形の重みでならした形との差で、点 n と n+1 の間の位置 `f`（0〜1）に
 * 高さ `h` の段差があるとき、点 n には `+h × (1 − f)² / 2`、点 n+1 には `−h × f² / 2`
 * （`correctionAfter`）を足す。
 * @param {number} h 段差（後の値 − 前の値）
 * @param {number} f 段差の位置
 * @returns {number} 手前の点に足す値
 */
function correctionBefore(h, f) {
  return (h * (1 - f) ** 2) / 2;
}

/**
 * 段差の角をならす補正（PolyBLEP）のうち、段差の次の点に足す値（式は `correctionBefore` を参照）。
 * @param {number} h 段差（後の値 − 前の値）
 * @param {number} f 段差の位置
 * @returns {number} 次の点に足す値
 */
function correctionAfter(h, f) {
  return (-h * f ** 2) / 2;
}

/**
 * 始まりと終わりをつなぐ、0 から 1 へのなめらかな曲線。
 * @param {number} x 0〜1（1 以上は 1）
 * @returns {number} 掛ける大きさ
 */
function fade(x) {
  return x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x);
}

/**
 * `addVoice` で計算する音1つ。
 * @typedef {Object} ChipVoice
 * @property {'square' | 'noise'} wave 波形の種類
 * @property {number} [duty] 矩形波の1周期のうち +1 の割合（ノイズでは使わない）
 * @property {ChipFill} fillPitch 高さ（Hz）を書き出す関数
 * @property {ChipFill} fillVolume 大きさを書き出す関数
 * @property {number} length 音の長さの点の数（始まりと終わりのつなぎはこの長さに当てる）
 * @property {number} count 実際に計算する点の数（`length` 以下。全体の終わりで打ち切るときに短くする）
 */

/**
 * 音1つを計算して、出力に足し込む。大きさには、書き出した値のほかに `PART_GAIN` を掛ける。
 * 効果音のパートも曲の音も、ここで計算する。
 * @param {ChipVoice} voice 音
 * @param {number} sampleRate 1秒の点の数
 * @param {Float32Array} out 足し込む先
 * @param {number} offset この音の始まりの点
 * @returns {void}
 */
export function addVoice({ wave, duty, fillPitch, fillVolume, length, count }, sampleRate, out, offset) {
  const source = wave === 'noise' ? makeNoise() : makeSquare(duty);

  let fadeIn = (FADE_IN_MS * sampleRate) / 1000;
  let fadeOut = (FADE_OUT_MS * sampleRate) / 1000;
  if (length < fadeIn + fadeOut) {
    const ratio = length / (fadeIn + fadeOut);
    fadeIn *= ratio;
    fadeOut *= ratio;
  }

  // 前の点との間の段差の補正のうち、今の点に足す分
  let carry = 0;
  for (let from = 0; from < count; from += BLOCK) {
    const size = Math.min(BLOCK, count - from);
    fillPitch(pitchBlock, from, size, sampleRate);
    fillVolume(volumeBlock, from, size, sampleRate);

    for (let k = 0; k < size; k++) {
      const n = from + k;
      const step = pitchBlock[k] / sampleRate;
      let sample = source.value + carry;
      carry = 0;

      // この点から次の点までに切り替わる分を進める（1点の間に何度あってもよい）
      let left = step;
      while (source.remaining <= left) {
        left -= source.remaining;
        source.remaining = 0;
        const before = source.value;
        source.advance();
        if (source.value !== before) {
          const h = source.value - before;
          const f = 1 - left / step;
          sample += correctionBefore(h, f);
          carry += correctionAfter(h, f);
        }
      }
      source.remaining -= left;

      const envelope = fade(n / fadeIn) * fade((length - 1 - n) / fadeOut);
      out[offset + n] += sample * volumeBlock[k] * envelope * PART_GAIN;
    }
  }
}

/**
 * 検証済みのデータから、1チャンネルの波形を計算する。全パートを重ねて -1〜1 で切る（音量はそろえない）。
 * @param {ChipData} chip `parseChip` が返したデータ（変えない）
 * @param {number} sampleRate 1秒の点の数
 * @returns {Float32Array} 波形。長さは、各パートの「始まりの点＋点の数」の最大
 */
export function renderChip(chip, sampleRate) {
  const spans = chip.parts.map((part) => ({
    part,
    offset: Math.round((part.start * sampleRate) / 1000),
    count: Math.max(1, Math.round((part.length * sampleRate) / 1000)),
  }));
  const out = new Float32Array(Math.max(...spans.map((span) => span.offset + span.count)));
  for (const { part, offset, count } of spans) {
    const voice = {
      wave: part.wave,
      duty: part.duty,
      fillPitch: makePointFill(part.pitch, 'pitch'),
      fillVolume: makePointFill(part.volume, 'volume'),
      length: count,
      count,
    };
    addVoice(voice, sampleRate, out, offset);
  }
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.max(-1, Math.min(1, out[i]));
  }
  return out;
}
