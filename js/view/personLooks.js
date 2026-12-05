/**
 * 責務: 人の見た目の番号ごとの色の組み合わせ（髪・肌・上着・ズボン）と、全員に共通の色。
 * 表の鍵 h・s・j・p と共通の色の鍵 o・e・b・w は js/view/personArt.js の「色の役の文字の決まり」（PERSON_COLOR_ROLES）と同じ文字。
 */

/**
 * 全員に共通の色。輪郭 o・目 e・靴 b・白 w（js/view/personArt.js の色の役の文字と同じ鍵）。
 * @type {Readonly<Record<string, string>>}
 */
export const PERSON_COMMON_COLORS = Object.freeze({
  o: '#2b2124',
  e: '#0b0b14',
  b: '#4a3b34',
  w: '#ffffff'
});

/**
 * 見た目の番号ごとの色の組み合わせ（21組）。番号 0 がプレイヤー（上着が明るい黄色・ズボンが青。NPC には使わない目立つ色）。
 * 番号 1〜20 が NPC で、髪・上着・ズボンの組み合わせはどれも互いに違う。各組の鍵は h 髪・s 肌・j 上着・p ズボン
 * （js/view/personArt.js の色の役の文字と同じ）。組を足すときは、既存の組と同じ組み合わせにせず、上着の明るい黄色とズボンの青を使わない。
 * @type {ReadonlyArray<Readonly<{h: string, s: string, j: string, p: string}>>}
 */
export const PERSON_LOOKS = Object.freeze([
  Object.freeze({ h: '#3a2a1a', s: '#f1c9a0', j: '#ffe21f', p: '#1f4fd8' }),
  Object.freeze({ h: '#1c1618', s: '#f1c9a0', j: '#d23b3b', p: '#3c3f46' }),
  Object.freeze({ h: '#4a3020', s: '#e0ac7c', j: '#e8812a', p: '#25306b' }),
  Object.freeze({ h: '#d6b25a', s: '#ffdbb4', j: '#3fa34d', p: '#6b4a2e' }),
  Object.freeze({ h: '#8a3d22', s: '#c68642', j: '#2fa7a0', p: '#1e1e24' }),
  Object.freeze({ h: '#aaa8a8', s: '#e0ac7c', j: '#8b4fc7', p: '#b8a070' }),
  Object.freeze({ h: '#1c1618', s: '#8d5524', j: '#e86fa6', p: '#5b6b3a' }),
  Object.freeze({ h: '#d9622b', s: '#ffdbb4', j: '#8a8f98', p: '#5a2230' }),
  Object.freeze({ h: '#4a3020', s: '#c68642', j: '#8a5a35', p: '#7d838c' }),
  Object.freeze({ h: '#e6e0d0', s: '#f1c9a0', j: '#2d3f7a', p: '#b8a070' }),
  Object.freeze({ h: '#3a6fd0', s: '#e0ac7c', j: '#9acd3a', p: '#3c3f46' }),
  Object.freeze({ h: '#8a3d22', s: '#f1c9a0', j: '#7a1f2e', p: '#7d838c' }),
  Object.freeze({ h: '#d6b25a', s: '#c68642', j: '#5aaee0', p: '#1e1e24' }),
  Object.freeze({ h: '#1c1618', s: '#ffdbb4', j: '#7a7a2a', p: '#6b4a2e' }),
  Object.freeze({ h: '#aaa8a8', s: '#8d5524', j: '#d23b3b', p: '#5b6b3a' }),
  Object.freeze({ h: '#4a3020', s: '#f1c9a0', j: '#2fa7a0', p: '#5a2230' }),
  Object.freeze({ h: '#d9622b', s: '#e0ac7c', j: '#e86fa6', p: '#25306b' }),
  Object.freeze({ h: '#3a6fd0', s: '#8d5524', j: '#e8812a', p: '#7d838c' }),
  Object.freeze({ h: '#e6e0d0', s: '#c68642', j: '#8b4fc7', p: '#1e1e24' }),
  Object.freeze({ h: '#1c1618', s: '#e0ac7c', j: '#3fa34d', p: '#3c3f46' }),
  Object.freeze({ h: '#8a3d22', s: '#ffdbb4', j: '#8a8f98', p: '#b8a070' })
]);

/**
 * 見た目の番号から、焼き付けに渡すパレット（共通の色と、その番号の髪・肌・上着・ズボンを合わせたもの）を作る。
 * 番号 0 はプレイヤー専用で、いつも組 0。番号 1 以上は NPC の組（1〜20）の中で回して使う（NPC を21人以上にすると同じ色の人が出るが、プレイヤーと同じ色にはならない。足すときは PERSON_LOOKS に組を足す）。
 * @param {number} look 見た目の番号（0 以上の整数。0 はプレイヤー）
 * @returns {Record<string, string>} パレット（文字 → 色。h・s・j・p・o・e・b・w）
 */
export function lookPalette(look) {
  return { ...PERSON_COMMON_COLORS, ...PERSON_LOOKS[look === 0 ? 0 : 1 + ((look - 1) % (PERSON_LOOKS.length - 1))] };
}
