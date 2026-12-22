/**
 * @fileoverview 責務: ピコピコ音のデータの種類（`kind`）の振り分けと、効果音のデータの検証・省略値を補った形への変換だけ。
 * 曲の検証は ChipSongFormat.js に任せる。波形の計算・読み込み・再生・保持はしない。
 */
/*
 * 【書き足す手順】効果音のデータの項目や、波形の種類を足すときは、次の3か所を直す。
 *  - 表と検証。効果音の項目はこのファイル（知らない項目を調べる CHIP_KEYS・PART_KEYS）、
 *    波形の種類と高さ・大きさの範囲は oz/src/ChipCheck.js（WAVES などの定数）。
 *  - oz/src/ChipSynth.js の波形の計算。
 *  - oz/ENGINE_API.md の 28章（データファイルの形式の正本）。
 * 曲のデータの項目を足すときは oz/src/ChipSongFormat.js の先頭のコメント。
 *
 * 【エラーの文】形は oz/src/ChipCheck.js の先頭のコメント。
 */

import {
  PITCH_RANGE,
  VOLUME_RANGE,
  checkMemo,
  describe,
  fail,
  parseDuty,
  parsePoints,
  parseWave,
  rejectUnknownKeys,
  requireObject,
} from './ChipCheck.js';
import { parseSong } from './ChipSongFormat.js';

/** @typedef {import('./ChipCheck.js').ChipPoint} ChipPoint */
/** @typedef {import('./ChipSongFormat.js').ChipSong} ChipSong */

/** `format` に書く値。 */
const FORMAT = 'oz-chip';

/** `formatVersion` に書く値。 */
const FORMAT_VERSION = 1;

/** `kind` に書く値（効果音）。 */
const KIND_SE = 'se';

/** `kind` に書く値（曲）。 */
const KIND_SONG = 'song';

/** 効果音のデータの先頭に書ける項目。 */
const CHIP_KEYS = Object.freeze(['format', 'formatVersion', 'kind', 'memo', 'parts']);

/** パートに書ける項目。 */
const PART_KEYS = Object.freeze(['wave', 'duty', 'start', 'length', 'pitch', 'volume', 'memo']);

/** パートの長さの下限（ミリ秒）。 */
const MIN_LENGTH_MS = 1;

/** パートの終わり（`start + length`）の上限（ミリ秒）。秒とミリ秒の取り違えなどで大きなメモリを使わないための限度。 */
const MAX_END_MS = 10000;

/**
 * 検証して省略値を補ったパート。
 * @typedef {Object} ChipPart
 * @property {'square' | 'noise'} wave 波形
 * @property {number | null} duty 矩形波の `+1` の割合。ノイズは null
 * @property {number} start 鳴り始め（ミリ秒）
 * @property {number} length 長さ（ミリ秒）
 * @property {ChipPoint[]} pitch 高さ（Hz）の点の並び。最初の時刻は 0
 * @property {ChipPoint[]} volume 大きさ（0〜1）の点の並び。最初の時刻は 0
 */

/**
 * 検証して省略値を補ったデータ。
 * @typedef {Object} ChipData
 * @property {'se'} kind 種類
 * @property {ChipPart[]} parts パート（1つ以上）
 */

/**
 * パート1つを検証して、省略値を補った形にする。
 * @param {*} part パートのデータ
 * @param {string} where パートの場所（`parts[0]` など）
 * @returns {ChipPart} 新しいパート
 * @throws {Error} 誤りがある場合
 */
function parsePart(part, where) {
  requireObject(part, where);
  const { wave, memo, start = 0, length } = part;
  parseWave(wave, where);
  rejectUnknownKeys(part, PART_KEYS, `${where}.`);
  checkMemo(memo, `${where}.memo`);

  const duty = parseDuty(wave, part.duty, where);

  if (!Number.isFinite(start) || start < 0) {
    fail(`${where}.start`, `0 以上の数値（ミリ秒）で指定してください（渡された値: ${describe(start)}）`);
  }
  if (!Number.isFinite(length) || length < MIN_LENGTH_MS) {
    fail(`${where}.length`, `${MIN_LENGTH_MS} 以上の数値（ミリ秒）で指定してください（渡された値: ${describe(length)}）`);
  }
  if (start + length > MAX_END_MS) {
    fail(`${where}.length`, `start + length は ${MAX_END_MS}（ミリ秒）以下にしてください（渡された値: ${start} + ${length}）`);
  }

  return {
    wave,
    duty,
    start,
    length,
    pitch: parsePoints(part.pitch, PITCH_RANGE, length, 'length', `${where}.pitch`),
    volume: parsePoints(part.volume, VOLUME_RANGE, length, 'length', `${where}.volume`),
  };
}

/**
 * ピコピコ音のデータを検証し、種類ごとの読んだ形にして返す。渡されたオブジェクトは変えず、
 * 返す値は渡されたものと何も共有しない（呼んだ後に元を書き換えても変わらない）。
 * 調べる順は、全体 → `format` → `formatVersion` → `kind`。その後は、効果音なら知らない項目 → `memo` →
 * `parts`、曲なら `parseSong` の順（版や種類の違うデータに「知らない項目」と出さないため）。
 * 最初に当たった誤り1つを投げる。
 * @param {*} data 検証するデータ（JSON を読んだ値か、同じ形のオブジェクト）
 * @returns {ChipData | ChipSong} 新しいオブジェクト（`memo` は含まない）。`kind` で種類を見分ける
 * @throws {Error} 誤りがある場合（文は `場所: 理由`）
 */
export function parseChip(data) {
  requireObject(data, 'データ');
  const { format, formatVersion, kind, memo, parts } = data;
  if (format !== FORMAT) {
    fail('format', `"${FORMAT}" を指定してください（渡された値: ${describe(format)}）`);
  }
  if (formatVersion !== FORMAT_VERSION) {
    fail('formatVersion', `数値の ${FORMAT_VERSION} を指定してください（渡された値: ${describe(formatVersion)}）`);
  }
  if (kind !== KIND_SE && kind !== KIND_SONG) {
    fail('kind', `"${KIND_SE}" か "${KIND_SONG}" を指定してください（渡された値: ${describe(kind)}）`);
  }
  if (kind === KIND_SONG) return parseSong(data);
  rejectUnknownKeys(data, CHIP_KEYS, '');
  checkMemo(memo, 'memo');
  if (!Array.isArray(parts) || parts.length === 0) {
    const given = Array.isArray(parts) ? '空の配列' : describe(parts);
    fail('parts', `1つ以上のパートの配列で指定してください（渡された値: ${given}）`);
  }
  // map は穴のある配列の穴を飛ばすので、Array.from で穴も undefined として調べる。
  return { kind, parts: Array.from(parts, (part, i) => parsePart(part, `parts[${i}]`)) };
}
