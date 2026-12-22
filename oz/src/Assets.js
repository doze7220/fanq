/**
 * @fileoverview 責務: 一覧に基づく画像と音声（音声ファイルとピコピコ音のデータ）のロード、名前での画像の取得、失敗時の代替（透明な画像、警告）、ピコピコ音のデータを調べる。
 * デコード・AudioBuffer 化・保持は Sound、データの検証は ChipFormat、波形の計算は ChipSynth（曲は ChipSongSynth）に任せ、音の再生とキャンバスキャッシュの生成はしない。
 */
import { parseChip } from './ChipFormat.js';
import { renderSong } from './ChipSongSynth.js';
import { renderChip } from './ChipSynth.js';
import { buildSong, buildSound, decodeSound, storeSound } from './Sound.js';

/**
 * ロードする一覧。どちらも省略できる。
 * @typedef {Object} AssetList
 * @property {Object<string, string>} [images] 名前からパスへの対応（画像）
 * @property {Object<string, string | Object>} [sounds] 名前から音声ファイルかデータファイル（`.chip.json`）のパス、
 *   またはピコピコ音のデータ（オブジェクト）への対応
 */

/**
 * 名前ごとに、最後に開始したロードの印を持つ。
 * @typedef {Map<string, Object>} LoadTokens
 */

/**
 * ピコピコ音のデータを調べた結果。`kind` と `error` は、どちらか一方だけが null。
 * @typedef {Object} ChipInfo
 * @property {string | null} kind データの種類（`'se'` か `'song'`）。誤りがあるか読めないときは null
 * @property {string | null} error 理由の文。正しいデータのときは null
 */

/** この文字列で終わるパスは、ピコピコ音のデータファイルとして読む（大文字小文字を区別する）。 */
const CHIP_SUFFIX = '.chip.json';

/** 完了した画像と、失敗の代わりの透明な画像。 @type {Map<string, HTMLImageElement | HTMLCanvasElement>} */
const images = new Map();

/** 画像の名前ごとの、最後に開始したロードの印。 @type {LoadTokens} */
const latestImageLoad = new Map();

/** 音声の名前ごとの、最後に開始したロードの印。 @type {LoadTokens} */
const latestSoundLoad = new Map();

/** 失敗の代わりに共有する透明な1x1の canvas。最初の失敗のときに作る。 @type {HTMLCanvasElement | null} */
let blankImage = null;

/**
 * 値が配列でも null でもないオブジェクトか調べる。
 * @param {*} value 調べる値
 * @returns {boolean} 該当すれば true
 */
function isPlainContainer(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 名前と値の対応を検証する。不正なら Error を投げる。
 * `sounds` の値にはオブジェクト（ピコピコ音のデータ）も書ける。中身はここでは調べない（誤りは読み込みの失敗にする）。
 * @param {*} map 検証する対応
 * @param {string} field 項目名（`images` または `sounds`）
 * @returns {void}
 * @throws {Error} 対応がオブジェクトでない、名前が空、値が空でない文字列でも（`sounds` では）オブジェクトでもない場合
 */
function validateMap(map, field) {
  if (map === undefined) return;
  if (!isPlainContainer(map)) {
    throw new Error(`[oz] Assets.load: ${field} はオブジェクトで指定してください`);
  }
  const allowsData = field === 'sounds';
  for (const [name, value] of Object.entries(map)) {
    if (name === '') {
      throw new Error(`[oz] Assets.load: ${field} の名前は空文字列にできません`);
    }
    if (allowsData && isPlainContainer(value)) continue;
    if (typeof value !== 'string' || value === '') {
      const expected = allowsData
        ? 'は空でない文字列（パス）かオブジェクト（ピコピコ音のデータ）で指定してください'
        : 'のパスは空でない文字列で指定してください';
      throw new Error(`[oz] Assets.load: ${field}["${name}"] ${expected}`);
    }
  }
}

/**
 * ロード一覧全体を検証する。不正なら Error を投げる。
 * @param {*} list 検証する一覧
 * @returns {void}
 * @throws {Error} 一覧が不正な場合
 */
function validateList(list) {
  if (!isPlainContainer(list)) {
    throw new Error('[oz] Assets.load: 引数はオブジェクトで指定してください');
  }
  for (const key of Object.keys(list)) {
    if (key !== 'images' && key !== 'sounds') {
      throw new Error(`[oz] Assets.load: 未知の項目 "${key}" があります（images と sounds だけ指定できます）`);
    }
  }
  validateMap(list.images, 'images');
  validateMap(list.sounds, 'sounds');
}

/**
 * 読み込みに失敗した画像・音の警告を出す。
 * @param {string} name 名前
 * @param {string} path パス。データをオブジェクトで渡された音は「渡されたデータ」
 * @param {*} [reason] 理由（分かれば）
 * @returns {void}
 */
function warnFailure(name, path, reason) {
  const detail = reason === undefined || reason === '' ? '' : ` (${reason instanceof Error ? reason.message : String(reason)})`;
  console.warn(`[oz] Assets.load: "${name}" (${path}) を読み込めませんでした${detail}`);
}

/**
 * 透明な1x1の canvas を返す。なければ1回だけ作る（ページには追加しない）。
 * @returns {HTMLCanvasElement} 共有の透明な画像
 */
function getBlankImage() {
  if (blankImage === null) {
    blankImage = document.createElement('canvas');
    blankImage.width = 1;
    blankImage.height = 1;
  }
  return blankImage;
}

/**
 * 画像を1つロードする。失敗しない Promise を返す。
 * @param {string} name 名前
 * @param {string} path パス
 * @param {Object} token このロードの印
 * @returns {Promise<void>} 成功でも失敗でも解決する Promise
 */
function loadImage(name, path, token) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      if (latestImageLoad.get(name) === token) images.set(name, image);
      resolve();
    };
    image.onerror = () => {
      warnFailure(name, path);
      if (latestImageLoad.get(name) === token) images.set(name, getBlankImage());
      resolve();
    };
    image.src = path;
  });
}

/**
 * ファイルを読み込む。HTTP の失敗は例外にする。
 * @param {string} path パス
 * @param {RequestInit} [init] fetch の指定
 * @returns {Promise<Response>} 成功した応答
 */
async function fetchFile(path, init) {
  const response = await fetch(path, init);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

/**
 * データファイルを読み込んで JSON として解釈する。書き直したデータがすぐ効くように、キャッシュは毎回確かめる（no-cache）。
 * @param {string} path パス
 * @returns {Promise<*>} 読んだ値（検証はしない）
 */
async function fetchChipData(path) {
  const response = await fetchFile(path, { cache: 'no-cache' });
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`JSON として読めません: ${error.message}`);
  }
}

/**
 * ピコピコ音のデータを検証して、種類（効果音か曲）に合った波形のバッファを作る。
 * @param {*} data ピコピコ音のデータ
 * @returns {AudioBuffer} 波形のバッファ
 */
function buildChipSound(data) {
  const chip = parseChip(data);
  if (chip.kind === 'song') return buildSong((sampleRate) => renderSong(chip, sampleRate));
  return buildSound((sampleRate) => renderChip(chip, sampleRate));
}

/**
 * `sounds` の値の種類を見分けて、バッファを作る。
 * オブジェクトは最初の await より前に読み終える（呼んだ後に書き換えても音が変わらないようにするため、この前に await を足さない）。
 * @param {string | Object} source パスか、ピコピコ音のデータ
 * @returns {Promise<AudioBuffer>} バッファ。読めなければ reject する
 */
async function readSound(source) {
  if (typeof source !== 'string') return buildChipSound(source);
  if (source.endsWith(CHIP_SUFFIX)) return buildChipSound(await fetchChipData(source));
  const response = await fetchFile(source);
  return decodeSound(await response.arrayBuffer());
}

/**
 * 音を1つ読み込んで Sound に預ける。失敗しない Promise を返す。
 * @param {string} name 名前
 * @param {string | Object} source パスか、ピコピコ音のデータ
 * @param {Object} token このロードの印
 * @returns {Promise<void>} 成功でも失敗でも解決する Promise
 */
async function loadSound(name, source, token) {
  try {
    const buffer = await readSound(source);
    if (latestSoundLoad.get(name) === token) storeSound(name, buffer);
  } catch (error) {
    warnFailure(name, typeof source === 'string' ? source : '渡されたデータ', error);
    if (latestSoundLoad.get(name) === token) storeSound(name, null);
  }
}

/**
 * アセット（画像と音声）のロードと、画像の取得、ピコピコ音のデータを調べることを担う。
 */
export const Assets = {
  /**
   * 一覧の画像と音声をロードする。失敗したファイルは警告を出して続行する。
   * @param {AssetList} list ロードする一覧
   * @returns {Promise<undefined>} すべての処理が終わると解決する Promise
   * @throws {Error} 一覧が不正な場合（Promise の reject として）
   */
  async load(list) {
    validateList(list);
    const tasks = [];
    for (const [name, path] of Object.entries(list.images ?? {})) {
      const token = {};
      latestImageLoad.set(name, token);
      tasks.push(loadImage(name, path, token));
    }
    for (const [name, source] of Object.entries(list.sounds ?? {})) {
      const token = {};
      latestSoundLoad.set(name, token);
      tasks.push(loadSound(name, source, token));
    }
    await Promise.all(tasks);
  },

  /**
   * ピコピコ音のデータを調べる。波形を作らず、ロードした音に影響せず、警告も出さない。失敗しない Promise を返す。
   * 読み込みと検証は `load` と同じものを使う。オブジェクトは最初の await より前に調べ終える
   * （呼んだ後の書き換えが結果に効かないようにするため、オブジェクトの経路に await を足さない）。
   * @param {string | Object} source `.chip.json` で終わるパスか、ピコピコ音のデータ
   * @returns {Promise<ChipInfo>} 調べた結果。引数の誤りも `error` で返す
   */
  async chipInfo(source) {
    try {
      const isPath = typeof source === 'string';
      if (isPath && !source.endsWith(CHIP_SUFFIX)) {
        throw new Error(`${CHIP_SUFFIX} で終わるパスを指定してください`);
      }
      const chip = parseChip(isPath ? await fetchChipData(source) : source);
      return { kind: chip.kind, error: null };
    } catch (error) {
      return { kind: null, error: error instanceof Error ? error.message : String(error) };
    }
  },

  /**
   * ロード済みの画像を返す。
   * @param {string} name `Assets.load` の `images` に書いた名前
   * @returns {HTMLImageElement | HTMLCanvasElement} `ctx.drawImage` に渡せる画像
   * @throws {Error} ロードされていない名前の場合
   */
  image(name) {
    const image = images.get(name);
    if (image === undefined) {
      throw new Error(`[oz] Assets.image: "${name}" はロードされていません（一覧にない名前か、ロードが終わっていません）`);
    }
    return image;
  },
};
