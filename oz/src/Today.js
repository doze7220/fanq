/**
 * @fileoverview 責務: 端末の地域の時刻（地方時）での今日の日付（年・月・日）の読み取りと、日時から年・月・日の組への変換。
 * 経過時間・日付の計算（何日後・曜日など）・日付の差し替えは持たず、他のエンジンモジュールを import しない。
 */

/**
 * 地方時の日付（年・月・日）。
 * @typedef {Object} LocalDate
 * @property {number} year 西暦の年（getFullYear()）。整数
 * @property {number} month 月（1〜12）。整数
 * @property {number} day 日（1〜31）。整数
 */

/**
 * 日時を地方時の年・月・日の組に変換する（getUTC* は使わない）。
 * 引数の検証はしない。`date` は有効な日時の Date であること。
 * @param {Date} date 有効な日時の Date
 * @returns {LocalDate} 毎回新しい凍結したオブジェクト（month は 1〜12）
 */
export function dateParts(date) {
  return Object.freeze({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  });
}

/**
 * 呼んだ時点の端末の今日の日付（地方時）を読む。値はためておかない。
 * エンジンの中でゲーム用に端末の日付を読むのはこの関数だけで、ほかのエンジンモジュールは読まない。
 * 値を動き・待ち時間・経過時間の計算に使わない（経過時間は update の dt と draw の time で受け取る）。
 * @returns {LocalDate} 毎回新しい凍結したオブジェクト（month は 1〜12）
 */
export function readToday() {
  return dateParts(new Date());
}
