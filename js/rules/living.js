/**
 * 責務: 街の人の暮らし（食べる・寝る・目覚めの HP の回復、いない状態と戻る時刻・戻り方、建物の入口と使えるか（この時間帯にもう食べたか）の判定）。
 * HP の街での回復といない状態はここだけで扱う。時刻は clock.js、コインの取り消しと目覚めの1枚は coinExchange.js に任せる。
 */
import { LIVING } from '../tuning.js';
import { hoursToMs, periodStamp } from './clock.js';
import { cancelOffersOf, giveWakeCoin } from './coinExchange.js';
import { walkPerson } from './people.js';

/*
 * 【場所（建物）を足すときの書き足す所】
 *  - js/rules/living.js の PLACES・placeAt・placeStatus・usePlace
 *  - js/rules/townMap.js の entrances
 *  - js/view/townHud.js の PLACE_HINTS
 *  - js/rules/npcRoutine.js の routineGoal・stepRoutine の着いたあとの分岐
 * 【いない理由を足すときの書き足す所】
 *  - js/rules/living.js の AWAY_REASONS・awayHours・returnDuePeople の回復と目覚めの1枚
 *  - js/scenes/awayBlackout.js の AWAY_MESSAGES
 *
 * 街の引数 town は Town のうち map・clock・exchange・people だけを使う。
 */

/**
 * いない理由の値。
 * @type {{ eat: 'eat', sleep: 'sleep', knockout: 'knockout' }}
 */
export const AWAY_REASONS = Object.freeze({ eat: 'eat', sleep: 'sleep', knockout: 'knockout' });

/**
 * いない理由ごとの、いなくなるゲーム内の時間（時間）。
 * いなくなる長さはここだけから求める（戻る時刻 startEating・startSleeping・knockOut も、暗転の一言 js/scenes/awayBlackout.js の AWAY_MESSAGES も）。
 * @param {string} reason AWAY_REASONS の値
 * @returns {number} eat：LIVING.eatHours、sleep：LIVING.sleepHours、knockout：LIVING.knockoutHours
 * @throws {Error} 知らない理由のとき
 */
export function awayHours(reason) {
  if (reason === AWAY_REASONS.eat) return LIVING.eatHours;
  if (reason === AWAY_REASONS.sleep) return LIVING.sleepHours;
  if (reason === AWAY_REASONS.knockout) return LIVING.knockoutHours;
  throw new Error(`awayHours: 知らないいない理由です (${reason})`);
}

/**
 * 場所（建物）の値。map.entrances の鍵と同じ。
 * @type {{ diner: 'diner', motel: 'motel' }}
 */
export const PLACES = Object.freeze({ diner: 'diner', motel: 'motel' });

/**
 * 建物の状態の値（ダイナー：open・ate、モーテル：open だけ。どちらも時間帯で閉まらない）。
 * @type {{ open: 'open', ate: 'ate' }}
 */
export const PLACE_STATUS = Object.freeze({ open: 'open', ate: 'ate' });

/**
 * いない状態（食べている・寝ている・暗転している）。
 * @typedef {Object} AwayState
 * @property {string} reason AWAY_REASONS の値
 * @property {string} place PLACES の値（戻る建物）
 * @property {number} returnAt 戻る時刻（Clock の ms）
 * @property {number} x いなくなった位置のx（入口が無い地図で戻る位置に使う）
 * @property {number} y いなくなった位置のy
 */

/**
 * 暮らしの項目を人に足す。createTown が全員に呼ぶ。
 * @param {object} person 人（away・lastAteStamp を足す）
 * @returns {void}
 */
export function equipLiving(person) {
  person.away = null;
  person.lastAteStamp = null;
}

/**
 * いない人か。いないかの判定はここだけで行う。
 * @param {{ away: (AwayState|null) }} person 人
 * @returns {boolean} いない状態なら真
 */
export function isAway(person) {
  return person.away != null;
}

/**
 * HP を回復させる。HP を増やすのはここだけ（整数に保つ）。最大HPで止まる。
 * @param {{ hp: number, stats: { maxHp: number } }} person 人（書き換える）
 * @param {number} ratio 最大HPに対する回復の割合
 * @returns {void}
 */
function healHp(person, ratio) {
  const max = person.stats.maxHp;
  person.hp = Math.min(max, person.hp + Math.round(max * ratio));
}

/**
 * ダイナーの状態を返す。
 * @param {{ lastAteStamp: (number|null) }} person 人
 * @param {import('./clock.js').Clock} clock 時刻
 * @returns {string} PLACE_STATUS の値（この時間帯に食べていれば ate、そうでなければ open。時間帯では閉まらない）
 */
export function dinerStatus(person, clock) {
  if (person.lastAteStamp === periodStamp(clock)) return PLACE_STATUS.ate;
  return PLACE_STATUS.open;
}

/**
 * 人が立っている建物の入口を返す。足元の点との距離が LIVING.entranceDots 以内の入口（ダイナーを先に見る。入口が null の建物は見ない）。
 * @param {{ entrances: Object }} map 街の地図
 * @param {{ x: number, y: number }} person 人
 * @returns {(string|null)} PLACES の値、無ければ null
 */
export function placeAt(map, person) {
  for (const place of [PLACES.diner, PLACES.motel]) {
    const e = map.entrances[place];
    if (e && Math.hypot(person.x - e.x, person.y - e.y) <= LIVING.entranceDots) return place;
  }
  return null;
}

/**
 * 人が立っている入口の建物とその状態を返す。シーンの案内はこれだけを見る。
 * town は Town のうち map・clock だけを使う（Town は JSDoc の型として指すだけで、town.js を import しない）。
 * @param {import('./town.js').Town} town 街
 * @param {object} person 人
 * @returns {({ place: string, status: string }|null)} いない人・入口にいない人は null
 */
export function placeStatus(town, person) {
  if (isAway(person)) return null;
  const place = placeAt(town.map, person);
  if (place === PLACES.diner) return { place, status: dinerStatus(person, town.clock) };
  if (place === PLACES.motel) return { place, status: PLACE_STATUS.open };
  return null;
}

/**
 * 人をいない状態にする。やり取りの途中ならそのやり取りを取り消し（コインは動かさず、しばらく見せない時間も付けない）、
 * 歩きを止め、いなくなった位置を覚える。
 * @param {import('./town.js').Town} town 街（map・exchange を使う）
 * @param {object} person いなくなる人
 * @param {{ reason: string, place: string, returnAt: number }} spec いない理由・戻る建物・戻る時刻
 * @returns {void}
 */
function goAway(town, person, { reason, place, returnAt }) {
  cancelOffersOf(town.exchange, person);
  walkPerson(town.map, person, 0, 0, 0, 0);
  person.away = { reason, place, returnAt, x: person.x, y: person.y };
}

/**
 * ダイナーで食べる。いない人・この時間帯にもう食べた（ate）・ダイナーの入口が無いときは何もしない。
 * 食べると lastAteStamp を今の時間帯にし、LIVING.eatHours 時間いなくなる。HP は戻ったときに回復する（プレイヤーも NPC も同じ）。
 * @param {import('./town.js').Town} town 街（map・clock・exchange を使う）
 * @param {object} person 食べる人
 * @returns {boolean} 食べ始めたら真
 */
export function startEating(town, person) {
  if (isAway(person)) return false;
  if (dinerStatus(person, town.clock) !== PLACE_STATUS.open) return false;
  if (!town.map.entrances.diner) return false;
  person.lastAteStamp = periodStamp(town.clock);
  goAway(town, person, {
    reason: AWAY_REASONS.eat,
    place: PLACES.diner,
    returnAt: town.clock.ms + hoursToMs(awayHours(AWAY_REASONS.eat)),
  });
  return true;
}

/**
 * モーテルで寝る。いない人・モーテルの入口が無いときだけ何もしない（時間帯は問わず、何度でも寝られる）。
 * どの時間帯から寝てもちょうど LIVING.sleepHours 時間いなくなり、戻ったとき HP が LIVING.sleepHealRatio 回復する。
 * @param {import('./town.js').Town} town 街（map・clock・exchange を使う）
 * @param {object} person 寝る人
 * @returns {boolean} 寝始めたら真
 */
export function startSleeping(town, person) {
  if (isAway(person)) return false;
  if (!town.map.entrances.motel) return false;
  goAway(town, person, {
    reason: AWAY_REASONS.sleep,
    place: PLACES.motel,
    returnAt: town.clock.ms + hoursToMs(awayHours(AWAY_REASONS.sleep)),
  });
  return true;
}

/**
 * 人が立っている入口の建物を使う（ダイナーなら食べる、モーテルなら寝る）。
 * @param {import('./town.js').Town} town 街
 * @param {object} person 使う人
 * @returns {boolean} 食べ始めた・寝始めたら真（入口にいない・使えないときは偽）
 */
export function usePlace(town, person) {
  const place = placeAt(town.map, person);
  if (place === PLACES.diner) return startEating(town, person);
  if (place === PLACES.motel) return startSleeping(town, person);
  return false;
}

/**
 * HP が0になった人を暗転させる（LIVING.knockoutHours 時間後にモーテルの入口で目覚める）。
 * プレイヤーにも NPC にも同じ口で使う。呼ぶのはファイトの決着の受け取り（js/rules/fightSettlement.js の settleFight）。
 * モーテルの入口が無い地図でも呼べる（戻る場所は returnDuePeople が決める）。
 * @param {import('./town.js').Town} town 街（map・clock・exchange を使う）
 * @param {object} person 倒れた人
 * @returns {void}
 */
export function knockOut(town, person) {
  goAway(town, person, {
    reason: AWAY_REASONS.knockout,
    place: PLACES.motel,
    returnAt: town.clock.ms + hoursToMs(awayHours(AWAY_REASONS.knockout)),
  });
}

/**
 * 戻る時刻になったいない人を戻す。戻す順は 位置 → 回復 → 暗転から（knockout）なら giveWakeCoin → away を null。
 * 目覚めの1枚を呼ぶかの判断（いなくなった理由で分ける）はここだけで行う。宿で寝て目覚めた・食べて戻ったときは呼ばない。
 * 暮らしで位置を直接入れるのはここだけ（ほかに人の位置を直接入れるのは、プレイヤーの戦闘の決着の後の書き戻し js/rules/townStage.js の placeAfterFight だけ。
 * どちらも立てる所に入れる）。入れる位置は map.entrances[place] の点、無ければいなくなった位置（プレイヤーの戦闘の knockOut の後は書き戻した後の位置）。
 * 回復は eat：eatHealRatio、sleep：sleepHealRatio、knockout：wakeHpRatio。
 * 戻すかの判定は clock.ms >= away.returnAt。早回し（fastForward.js）は最後の刻みを戻る時刻ちょうどに合わせることでこれに頼る。
 * @param {import('./town.js').Town} town 街（map・clock・people を使う）
 * @returns {object[]} 戻った人の配列
 */
export function returnDuePeople(town) {
  const returned = [];
  for (const person of town.people) {
    const away = person.away;
    if (!away || town.clock.ms < away.returnAt) continue;
    const entrance = town.map.entrances[away.place];
    person.x = entrance ? entrance.x : away.x;
    person.y = entrance ? entrance.y : away.y;
    if (away.reason === AWAY_REASONS.eat) healHp(person, LIVING.eatHealRatio);
    else if (away.reason === AWAY_REASONS.sleep) healHp(person, LIVING.sleepHealRatio);
    else if (away.reason === AWAY_REASONS.knockout) healHp(person, LIVING.wakeHpRatio);
    if (away.reason === AWAY_REASONS.knockout) giveWakeCoin(person);
    person.away = null;
    returned.push(person);
  }
  return returned;
}

/**
 * 戻るまでの残り時間を返す。戻るまでの残り時間を求めるのはここだけ（早回しの fastForward.js はこれを呼び、away.returnAt を自分で引き算しない）。
 * town は Town のうち clock だけを使う。
 * @param {import('./town.js').Town} town 街
 * @param {{ away: (AwayState|null) }} person 人
 * @returns {(number|null)} いない人でなければ null、いれば away.returnAt − clock.ms（戻る時刻を過ぎていれば 0 以下）
 */
export function msUntilReturn(town, person) {
  if (!isAway(person)) return null;
  return person.away.returnAt - town.clock.ms;
}
