/**
 * @fileoverview 責務: ピコピコ音のデータ（効果音と曲）で共通の、値の確かめと誤りの文だけ。
 * 種類ごとの項目の決まり・波形の計算・読み込み・再生はしない。
 */
/*
 * 【エラーの文】`場所: 理由` の形で投げる。場所は `format`・`parts[0].duty`・`parts[1].pitch[2]` など
 * （データ全体の誤りは `データ`）。先頭に `[oz]` は付けない（付けるのは読み込みの警告の側）。
 */

/** 波形の種類。 */
const WAVES = Object.freeze(['square', 'noise']);

/** 矩形波の `duty` に書ける値。 */
const DUTIES = Object.freeze([0.5, 0.25, 0.125]);

/** 矩形波の `duty` を省略したときの値。 */
const DEFAULT_DUTY = 0.5;

/** 高さ（`pitch`）の範囲（Hz）。 */
export const PITCH_RANGE = Object.freeze({ min: 20, max: 20000 });

/** 大きさ（`volume`）の範囲。 */
export const VOLUME_RANGE = Object.freeze({ min: 0, max: 1 });

/** 点の並びで、同じ時刻に置ける点の数の上限（値を一気に変えるための2点）。 */
const MAX_SAME_TIME = 2;

/**
 * 点。`[時刻（音の始まりからのミリ秒）, 値]`。
 * @typedef {[number, number]} ChipPoint
 */

/**
 * エラーの文に添える、渡された値の書き方を作る。
 * @param {*} value 渡された値
 * @returns {string} 値の表し方
 */
export function describe(value) {
  if (value === undefined) return 'なし';
  if (value === null) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '配列';
  if (typeof value === 'object') return 'オブジェクト';
  return String(value);
}

/**
 * 誤りの Error を投げる。
 * @param {string} where 誤りの場所
 * @param {string} reason 理由
 * @returns {never}
 * @throws {Error} 必ず投げる
 */
export function fail(where, reason) {
  throw new Error(`${where}: ${reason}`);
}

/**
 * 値が配列でも null でもないオブジェクトか確かめる。
 * @param {*} value 調べる値
 * @param {string} where 誤りの場所
 * @returns {void}
 * @throws {Error} オブジェクトでない場合
 */
export function requireObject(value, where) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(where, `オブジェクトで指定してください（渡された値: ${describe(value)}）`);
  }
}

/**
 * 知らない項目がないか確かめる。
 * @param {Object} object 調べるオブジェクト
 * @param {ReadonlyArray<string>} keys 書ける項目
 * @param {string} prefix 場所の前置き（先頭は空文字列、パートは `parts[0].`）
 * @returns {void}
 * @throws {Error} 知らない項目がある場合
 */
export function rejectUnknownKeys(object, keys, prefix) {
  for (const key of Object.keys(object)) {
    if (!keys.includes(key)) {
      fail(`${prefix}${key}`, `知らない項目です（書ける項目: ${keys.join('、')}）`);
    }
  }
}

/**
 * `memo` が省略されているか、文字列か確かめる。
 * @param {*} memo 調べる値
 * @param {string} where 誤りの場所
 * @returns {void}
 * @throws {Error} 文字列でない場合
 */
export function checkMemo(memo, where) {
  if (memo !== undefined && typeof memo !== 'string') {
    fail(where, `文字列で指定してください（渡された値: ${describe(memo)}）`);
  }
}

/**
 * 値が範囲の中の有限数か確かめる。
 * @param {*} value 調べる値
 * @param {{ min: number, max: number }} range 範囲（両端を含む）
 * @param {string} where 誤りの場所
 * @returns {number} 確かめた値
 * @throws {Error} 有限数でないか、範囲の外の場合
 */
export function requireInRange(value, range, where) {
  if (!Number.isFinite(value) || value < range.min || value > range.max) {
    fail(where, `${range.min}〜${range.max} の数値で指定してください（渡された値: ${describe(value)}）`);
  }
  return value;
}

/**
 * 高さ・大きさを、点の並びにそろえる。
 * @param {*} value 数値1つか点の並び
 * @param {{ min: number, max: number }} range 値の範囲
 * @param {number} limit 点の時刻の限度（ミリ秒）
 * @param {string} limitName 限度の呼び名（誤りの文に出す。データに書ける項目名か、その意味の言葉）
 * @param {string} where 誤りの場所
 * @returns {ChipPoint[]} 新しい点の並び（数値1つは `[[0, 値]]`）
 * @throws {Error} 数値でも正しい点の並びでもない場合
 */
export function parsePoints(value, range, limit, limitName, where) {
  if (typeof value === 'number') {
    return [[0, requireInRange(value, range, where)]];
  }
  if (!Array.isArray(value) || value.length === 0) {
    const given = Array.isArray(value) ? '空の配列' : describe(value);
    fail(where, `${range.min}〜${range.max} の数値か、[時刻, 値] を1つ以上並べた配列で指定してください（渡された値: ${given}）`);
  }
  const points = [];
  for (let i = 0; i < value.length; i++) {
    const at = `${where}[${i}]`;
    const point = value[i];
    if (!Array.isArray(point) || point.length !== 2) {
      const given = Array.isArray(point) ? `長さ ${point.length} の配列` : describe(point);
      fail(at, `[時刻, 値] の2つの数値の配列で指定してください（渡された値: ${given}）`);
    }
    const [time, level] = point;
    if (!Number.isFinite(time)) {
      fail(at, `時刻は数値で指定してください（渡された値: ${describe(time)}）`);
    }
    if (i === 0 && time !== 0) {
      fail(at, `最初の点の時刻は 0 にしてください（渡された値: ${time}）`);
    }
    if (i > 0 && time < points[i - 1][0]) {
      fail(at, `時刻は前の点（${points[i - 1][0]}）以上にしてください（渡された値: ${time}）`);
    }
    if (time > limit) {
      fail(at, `時刻は ${limitName}（${limit}）以下にしてください（渡された値: ${time}）`);
    }
    if (i >= MAX_SAME_TIME && points[i - MAX_SAME_TIME][0] === time) {
      fail(at, `同じ時刻の点は ${MAX_SAME_TIME} 点までです（渡された時刻: ${time}）`);
    }
    points.push([time, requireInRange(level, range, at)]);
  }
  return points;
}

/**
 * 波形の名前を確かめる。効果音のパートと曲の楽器で共通。
 * 呼ぶ側は、知らない項目を調べる前にこれを呼ぶ（波形の誤りを先に知らせるため）。
 * @param {*} wave 調べる値
 * @param {string} where 波形を持つオブジェクトの場所（`parts[0]` など。`.wave` はここで足す）
 * @returns {'square' | 'noise'} 確かめた値
 * @throws {Error} 知らない波形の場合
 */
export function parseWave(wave, where) {
  if (!WAVES.includes(wave)) {
    fail(`${where}.wave`, `知らない波形です（書ける値: ${WAVES.map((w) => `"${w}"`).join('、')}。渡された値: ${describe(wave)}）`);
  }
  return wave;
}

/**
 * `duty` を確かめて、省略値を補う。効果音のパートと曲の楽器で共通。
 * @param {'square' | 'noise'} wave 確かめた波形
 * @param {*} value 渡された `duty`（省略は undefined）
 * @param {string} where `duty` を持つオブジェクトの場所（`parts[0]` など。`.duty` はここで足す）
 * @returns {number | null} 矩形波は `+1` の割合、ノイズは null
 * @throws {Error} 矩形波で書けない値か、ノイズに書いた場合
 */
export function parseDuty(wave, value, where) {
  if (wave === 'square') {
    const duty = value === undefined ? DEFAULT_DUTY : value;
    if (!DUTIES.includes(duty)) {
      fail(`${where}.duty`, `書ける値は ${DUTIES.join('、')} です（渡された値: ${describe(duty)}）`);
    }
    return duty;
  }
  if (value !== undefined) {
    fail(`${where}.duty`, `noise には duty を書けません（渡された値: ${describe(value)}）`);
  }
  return null;
}
