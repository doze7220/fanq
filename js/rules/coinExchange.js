/**
 * 責務: コインのやり取り（見せる人と見せられる人）の状態と1ティック分の進行、見せる相手の選び方、ファイトを受ける条件、NPC が見せてくる判断（NPC 同士の組を含む）と答えを待つ人に断られた覚え、コインの受け渡し、目覚めの1枚、やり取りの取り消し。
 * 所持コインを増減させるのは settleCoins（受け渡し）と giveWakeCoin（目覚めの1枚）だけ、受ける条件は canAcceptFight だけ、コインを出せるかは hasCoin だけで判定する（ほかで数え直さない）。
 */
import { COIN } from '../tuning.js';
import { faceToward } from './people.js';
import { stepApproach } from './npcApproach.js';

// このファイルはプレイヤーを知らない。見せられた人が自分で答えを決めるか（NPC）、答えを待つか（プレイヤー）は、
// オファーの autoAnswer で決まる。NPC 同士のやり取りにも同じ形で使える。

/**
 * オファーの段階。
 * approach: 見せる人が見せられる人の横へ近づいている途中（頭上のコインは出ない。見せる人だけがやり取りの途中）／
 * asking: コインを見せて、見せられた人の答えを待っている／accepted: 受けた（戦闘へ入る前）／
 * fighting: 戦闘の最中／declined: 断った（断った印を出している間）。
 * @type {Readonly<{approach: string, asking: string, accepted: string, fighting: string, declined: string}>}
 */
export const OFFER_PHASES = Object.freeze({
  approach: 'approach',
  asking: 'asking',
  accepted: 'accepted',
  fighting: 'fighting',
  declined: 'declined',
});

/**
 * 戦う人としての街の人（コインのやり取りが読む項目）。
 * @typedef {import('./people.js').Person & { stats: {maxHp: number}, hp: number, coins: number }} Fighter
 */

/**
 * オファー（コインを見せる1回分）。from が見せる人、to が見せられる人。
 * @typedef {object} Offer
 * @property {Fighter} from 見せる人
 * @property {Fighter} to 見せられる人
 * @property {string} phase OFFER_PHASES の値
 * @property {number} leftMs 段階の残り時間（ミリ秒。asking は答えを待つ残り、declined は印を出す残り）
 * @property {boolean} autoAnswer 真なら見せられた人が自分で決める（NPC）。偽なら答えを待つ（プレイヤー）
 * @property {number} approachMs approach の間に歩いた時間（ミリ秒）
 */

/**
 * しばらく見せない組。組の向きは見ない。
 * @typedef {object} Cooldown
 * @property {number} aId 一方の人の id
 * @property {number} bId もう一方の人の id
 * @property {number} leftMs 残り時間（ミリ秒）
 */

/**
 * 答えを待つ人（autoAnswer が偽のオファーの見せられた人）に断られた覚え。組の向きを見る。
 * 付けるのは declineOffer だけ、見るのは considerChallenge だけ。
 * @typedef {object} Refusal
 * @property {number} fromId 見せて断られた人の id
 * @property {number} toId 断った人の id
 * @property {number} day 断られた日（clock.js の dayOf の値）
 */

/**
 * コインのやり取りの状態。
 * @typedef {object} CoinExchange
 * @property {Offer[]} offers いまのオファー
 * @property {Cooldown[]} cooldowns しばらく見せない組
 * @property {Refusal[]} refusals 答えを待つ人に断られた覚え（同じ向きの組は1つ。古い日のものも残し、比べるときに日で見分ける）
 */

/**
 * コインのやり取りの状態を作る。
 * @returns {CoinExchange} 空の状態
 */
export function createCoinExchange() {
  return { offers: [], cooldowns: [], refusals: [] };
}

/**
 * コインを出せるか（所持コインが1枚以上）。コインを出せるかの判定はここだけで行う。
 * @param {{coins: number}} person 人
 * @returns {boolean} 出せるなら真
 */
export function hasCoin(person) {
  return person.coins >= 1;
}

/**
 * ファイトを受ける条件（HP が割合以上で、コインを出せる。ちょうど割合は受ける）。受ける条件の判定はここだけで行う。
 * @param {Fighter} person 人
 * @returns {boolean} 受けられるなら真
 */
export function canAcceptFight(person) {
  return person.hp >= person.stats.maxHp * COIN.acceptHpRatio
    && hasCoin(person);
}

/**
 * やり取りの途中か。見せる側として何かのオファーがある、または見せられる側で approach 以外のオファーがあれば真。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} person 人
 * @returns {boolean} 途中なら真
 */
export function isEngaged(ex, person) {
  return ex.offers.some((o) => o.from === person || (o.to === person && o.phase !== OFFER_PHASES.approach));
}

/**
 * person が近づいている途中の相手を返す。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} person 近づいている人
 * @returns {Fighter|null} 近づいている相手。近づいていなければ null
 */
export function approachingTo(ex, person) {
  const offer = ex.offers.find((o) => o.from === person && o.phase === OFFER_PHASES.approach);
  return offer ? offer.to : null;
}

/**
 * shower が向いている側で一番近い、見せられる人を選ぶ。向きは person.facing（dx === 0 はどちらでもない）。
 * 範囲は COIN.showRangeDots・showRangeYDots。やり取りの途中の人は選べない（shower に近づいてきている人は選べる）。
 * @param {CoinExchange} ex 状態
 * @param {Fighter[]} people 街の人
 * @param {Fighter} shower 見せる人
 * @returns {Fighter|null} 相手。いなければ null
 */
export function pickShowTarget(ex, people, shower) {
  let best = null;
  let bestDist = Infinity;
  for (const p of people) {
    if (p === shower) continue;
    const dx = p.x - shower.x;
    const dy = p.y - shower.y;
    const sideOk = shower.facing === 'right' ? dx > 0 : dx < 0;
    if (!sideOk) continue;
    if (Math.abs(dx) > COIN.showRangeDots || Math.abs(dy) > COIN.showRangeYDots) continue;
    if (isEngaged(ex, p) && approachingTo(ex, p) !== shower) continue;
    const dist = Math.hypot(dx, dy);
    if (dist < bestDist) {
      best = p;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * オファーを取り除く。
 * @param {CoinExchange} ex 状態
 * @param {Offer} offer 取り除くオファー
 * @returns {void}
 */
function removeOffer(ex, offer) {
  const i = ex.offers.indexOf(offer);
  if (i >= 0) ex.offers.splice(i, 1);
}

/**
 * 二人の組にしばらく見せない時間を付ける。同じ組（向きは見ない）が既にあれば、残りを置き換える（2つ持たない）。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} a 一方の人
 * @param {Fighter} b もう一方の人
 * @param {number} ms 長さ（ミリ秒）
 * @returns {void}
 */
function setCooldown(ex, a, b, ms) {
  const found = ex.cooldowns.find((c) => (c.aId === a.id && c.bId === b.id) || (c.aId === b.id && c.bId === a.id));
  if (found) {
    found.leftMs = ms;
    return;
  }
  ex.cooldowns.push({ aId: a.id, bId: b.id, leftMs: ms });
}

/**
 * 断られた覚えを付ける。同じ向きの組が既にあれば day を置き換える（2つ持たない）。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} from 見せて断られた人
 * @param {Fighter} to 断った人
 * @param {number} day 断られた日（clock.js の dayOf の値）
 * @returns {void}
 */
function rememberRefusal(ex, from, to, day) {
  const found = ex.refusals.find((r) => r.fromId === from.id && r.toId === to.id);
  if (found) {
    found.day = day;
    return;
  }
  ex.refusals.push({ fromId: from.id, toId: to.id, day });
}

/**
 * from が to にその日に断られた覚えがあるか（組の向きを見る）。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} from 見せる人
 * @param {Fighter} to 見せられる人
 * @param {number} day 日（clock.js の dayOf の値）
 * @returns {boolean} 覚えがあれば真
 */
function wasRefusedOn(ex, from, to, day) {
  return ex.refusals.some((r) => r.fromId === from.id && r.toId === to.id && r.day === day);
}

/**
 * 断る。断った印を出す時間を置き、二人の組にしばらく見せない時間（COIN.refuseCooldownMs）を付ける。
 * autoAnswer が偽のオファー（見せられた人が答えを待つ）を断ったときだけ、加えて断られた覚え（refusals）を付ける。
 * autoAnswer が真のときは today を見ない。
 * @param {CoinExchange} ex 状態
 * @param {Offer} offer 断るオファー
 * @param {number} [today] いまの日（clock.js の dayOf の値）。autoAnswer が偽のオファーを断るのに整数で無ければ Error
 * @returns {void}
 */
function declineOffer(ex, offer, today) {
  offer.phase = OFFER_PHASES.declined;
  offer.leftMs = COIN.refuseShowMs;
  setCooldown(ex, offer.from, offer.to, COIN.refuseCooldownMs);
  if (!offer.autoAnswer) {
    if (!Number.isInteger(today)) {
      throw new Error('declineOffer: 答えを待つオファーを断るのに today（clock.js の dayOf の値）が無い');
    }
    rememberRefusal(ex, offer.from, offer.to, today);
  }
}

/**
 * shower が向いている側の相手にコインを見せる。コインを出せない・やり取りの途中・相手がいないときは何も起きず null。
 * 見せたら、shower に近づいてきていた approach のオファーを取り除き、見せられた人を shower の側に向ける。
 * プレイヤーが見せるときは autoAnswer を真にする（相手の NPC が自分で決める）。
 * @param {CoinExchange} ex 状態
 * @param {Fighter[]} people 街の人
 * @param {Fighter} shower 見せる人
 * @param {{autoAnswer: boolean}} options autoAnswer: 見せられた人が自分で決めるか
 * @returns {Offer|null} 作ったオファー。何も起きなければ null
 */
export function showCoin(ex, people, shower, { autoAnswer }) {
  if (!hasCoin(shower) || isEngaged(ex, shower)) return null;
  const target = pickShowTarget(ex, people, shower);
  if (target === null) return null;
  ex.offers = ex.offers.filter((o) => !(o.to === shower && o.phase === OFFER_PHASES.approach));
  const offer = {
    from: shower,
    to: target,
    phase: OFFER_PHASES.asking,
    leftMs: autoAnswer ? COIN.decideMs : COIN.answerMs,
    autoAnswer,
    approachMs: 0,
  };
  ex.offers.push(offer);
  faceToward(target, shower.x);
  return offer;
}

/**
 * person が見せられて答えを待っているオファー（asking で to が person）を返す。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} person 見せられた人
 * @returns {Offer|null} オファー。無ければ null
 */
export function askedBy(ex, person) {
  return ex.offers.find((o) => o.phase === OFFER_PHASES.asking && o.to === person) ?? null;
}

/**
 * 見せられた人の答えを通す。受けるにはコインを出せること。断ると断った印としばらく見せない時間が付く。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} person 答える人
 * @param {boolean} accept 真なら受ける、偽なら断る
 * @param {number} [today] 断るときに使う日（clock.js の dayOf の値）。受けるときは省略してよい。答えを待つオファーを断るのに無ければ Error
 * @returns {boolean} 答えが通ったら真（見せられていない・コインが無くて受けられないときは偽）
 */
export function answerOffer(ex, person, accept, today) {
  const offer = askedBy(ex, person);
  if (offer === null) return false;
  if (accept) {
    if (!hasCoin(person)) return false;
    offer.phase = OFFER_PHASES.accepted;
    return true;
  }
  declineOffer(ex, offer, today);
  return true;
}

/**
 * 人の頭上に出す印の種類を返す。asking は from に 'coin'、accepted・fighting は from と to に 'coin'、
 * declined は to（断った人）に 'refuse'。approach と、やり取りの途中でない人は null。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} person 人
 * @returns {'coin'|'refuse'|null} 印の種類
 */
export function markOf(ex, person) {
  for (const o of ex.offers) {
    if (o.phase === OFFER_PHASES.asking && o.from === person) return 'coin';
    if ((o.phase === OFFER_PHASES.accepted || o.phase === OFFER_PHASES.fighting) && (o.from === person || o.to === person)) return 'coin';
    if (o.phase === OFFER_PHASES.declined && o.to === person) return 'refuse';
  }
  return null;
}

/**
 * コインの受け渡し。二人が1枚ずつ出したものを勝った側がもらう（勝った側 +1、負けた側 −1）。
 * 受け渡しで所持コインを増減させるのはここだけ（ほかは giveWakeCoin だけ）。呼ぶのは endFight だけ（引き分けは呼ばない）。
 * @param {Fighter} winner 勝った人
 * @param {Fighter} loser 負けた人
 * @returns {void}
 */
export function settleCoins(winner, loser) {
  winner.coins += 1;
  loser.coins -= 1;
}

/**
 * 目覚めの1枚。所持コインが0枚なら COIN.wakeCoins 枚もらう（1枚以上なら何もしない）。
 * 呼ぶのは js/rules/living.js の戻る処理（returnDuePeople）で、暗転から目覚めたとき（いなくなった理由が knockout）だけ。
 * @param {{coins: number}} person 目覚めた人
 * @returns {void}
 */
export function giveWakeCoin(person) {
  if (person.coins === 0) person.coins += COIN.wakeCoins;
}

/**
 * いなくなる人のやり取りを取り消す。from か to が person のオファーを、段階によらず（approach・asking・accepted・fighting を含め）すべて取り除く。
 * コインは動かさず、しばらく見せない時間も付けない。呼ぶのは js/rules/living.js（いなくなるとき）だけ。
 * 戦闘中の人に対して呼んではならない（戦闘中の人を取り除かない呼び順は、呼ぶ側が守る）。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} person いなくなる人
 * @returns {void}
 */
export function cancelOffersOf(ex, person) {
  ex.offers = ex.offers.filter((o) => o.from !== person && o.to !== person);
}

/**
 * 戦闘に入ったことにする（accepted を fighting にする。同じオファーを二度返さないため）。
 * @param {CoinExchange} ex 状態
 * @param {Offer} offer 戦うオファー
 * @returns {void}
 */
export function beginFight(ex, offer) {
  offer.phase = OFFER_PHASES.fighting;
}

/**
 * 戦闘の終わり。勝者がいれば settleCoins を呼び、オファーを取り除き、組に COIN.rematchCooldownMs のしばらく見せない時間を付ける。
 * 呼ぶのはファイトの決着の受け取り（js/rules/fightSettlement.js の settleFight）だけ。
 * @param {CoinExchange} ex 状態
 * @param {Offer} offer 終わったオファー
 * @param {Fighter|null} winner 勝った人（引き分けは null。コインは増減しない）
 * @returns {void}
 */
export function endFight(ex, offer, winner) {
  if (winner !== null) {
    settleCoins(winner, winner === offer.from ? offer.to : offer.from);
  }
  removeOffer(ex, offer);
  setCooldown(ex, offer.from, offer.to, COIN.rematchCooldownMs);
}

/**
 * challenger が target に近づき始める（approach のオファーを足す）。
 * approach の間は from（challenger）だけがやり取りの途中で、to（target）は途中にならない。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} challenger 見せてくる人（from）
 * @param {Fighter} target 見せられる人（to）
 * @param {{autoAnswer: boolean}} options autoAnswer: 見せられた人が自分で決めるか
 * @returns {Offer} 足したオファー
 */
export function startApproach(ex, challenger, target, { autoAnswer }) {
  const offer = {
    from: challenger,
    to: target,
    phase: OFFER_PHASES.approach,
    leftMs: 0,
    autoAnswer,
    approachMs: 0,
  };
  ex.offers.push(offer);
  return offer;
}

/**
 * challenger が target にコインを見せに行くかを判断する。次をすべて満たすときだけ乱数を1回引き
 * （rng.next() < perSec × dt / 1000。perSec の省略時は COIN.challengePerSec）、真なら startApproach を呼ぶ。満たさないときは乱数を引かない。
 * 条件: 別の人・どちらもやり取りの途中でない・target に近づいている人がいない・challenger が canAcceptFight・
 * target が hasCoin・距離が COIN.noticeDots 以内・二人の組にしばらく見せない時間が残っていない・
 * today を渡したときは challenger が target にその日に断られた覚えが無い・mayApproach(challenger, target) が真
 * （断られた覚えを見るのは、しばらく見せない時間の後・mayApproach の前。覚えのある組は mayApproach を呼ばず乱数も引かない。
 * mayApproach は上の条件をすべて満たした後、乱数を引く前に呼ぶ。偽なら乱数を引かない。縄張りは知らず、判定は渡された関数に任せる）。
 * @param {CoinExchange} ex 状態
 * @param {Fighter} challenger 見せてくる人
 * @param {Fighter} target 見せられる人
 * @param {{next: function(): number}} rng 乱数（rng.js の createRng の戻り値）
 * @param {number} dt 経過時間（ミリ秒）
 * @param {{autoAnswer: boolean, perSec?: number, today?: number, mayApproach?: function(Fighter, Fighter): boolean}} options autoAnswer: 見せられた人が自分で決めるか／perSec: 組ごとの1秒あたりの確率（省略時は COIN.challengePerSec）／today: いまの日（clock.js の dayOf の値。渡したときだけ断られた覚えを見る。答えを待つ人（autoAnswer が偽のオファー）に見せてくる判断だけが渡し、NPC 同士は渡さない）／mayApproach: 近づいてよい組か（省略時は常に真）
 * @returns {boolean} 近づき始めたら真
 */
export function considerChallenge(ex, challenger, target, rng, dt, { autoAnswer, perSec = COIN.challengePerSec, today, mayApproach = () => true }) {
  if (challenger === target) return false;
  if (isEngaged(ex, challenger) || isEngaged(ex, target)) return false;
  if (ex.offers.some((o) => o.phase === OFFER_PHASES.approach && o.to === target)) return false;
  if (!canAcceptFight(challenger) || !hasCoin(target)) return false;
  if (Math.hypot(target.x - challenger.x, target.y - challenger.y) > COIN.noticeDots) return false;
  const cooling = ex.cooldowns.some((c) => (c.aId === challenger.id && c.bId === target.id)
    || (c.aId === target.id && c.bId === challenger.id));
  if (cooling) return false;
  if (today !== undefined && wasRefusedOn(ex, challenger, target, today)) return false;
  if (!mayApproach(challenger, target)) return false;
  if (!(rng.next() < perSec * dt / 1000)) return false;
  startApproach(ex, challenger, target, { autoAnswer });
  return true;
}

/**
 * people の中の NPC 同士の組（見せる人 × 見せられる人）ごとに considerChallenge を回す（autoAnswer は真）。
 * 重くならないよう、乱数を引く前の安い条件で先に外す。順番: (1) ティックの始めに、見せる人の候補（isEngaged でなく canAcceptFight）と
 * 見せられる人の候補（isEngaged でなく hasCoin）を1回だけ絞る → (2) 組ごとに、同じ人でなく、距離の2乗が COIN.noticeDots の2乗以内のときだけ
 * considerChallenge を呼ぶ（中で全部の条件を見直すので、回している途中で状態が変わっても正しい）→ (3) 近づき始めた見せる人の残りの組は回さない。
 * 回す順は people の並び順（見せる人が外側、見せられる人が内側）なので、同じ並びなら乱数の引き方も同じになる。
 * 断られた覚えは見ない（considerChallenge に today を渡さない）。
 * people に誰を入れるか（いない人・プレイヤーを除く）は呼ぶ側が決める。このファイルはプレイヤーを知らない。
 * @param {CoinExchange} ex 状態
 * @param {Fighter[]} people 見せ合いに加わる人
 * @param {{next: function(): number}} rng 乱数（rng.js の createRng の戻り値）
 * @param {number} dt 経過時間（ミリ秒）
 * @param {{perSec: number, mayApproach?: function(Fighter, Fighter): boolean}} options perSec: 組ごとの1秒あたりの確率（COIN.npcChallengePerSec を渡す）／mayApproach: 近づいてよい組か（considerChallenge へそのまま渡す。省略時は常に真）
 * @returns {void}
 */
export function considerChallengesAmong(ex, people, rng, dt, { perSec, mayApproach }) {
  const challengers = people.filter((p) => !isEngaged(ex, p) && canAcceptFight(p));
  const targets = people.filter((p) => !isEngaged(ex, p) && hasCoin(p));
  const noticeSq = COIN.noticeDots * COIN.noticeDots;
  for (const challenger of challengers) {
    for (const target of targets) {
      if (challenger === target) continue;
      const dx = target.x - challenger.x;
      const dy = target.y - challenger.y;
      if (dx * dx + dy * dy > noticeSq) continue;
      if (considerChallenge(ex, challenger, target, rng, dt, { autoAnswer: true, perSec, mayApproach })) break;
    }
  }
}

/**
 * やり取りを1ティック分進める。順番: (1) しばらく見せない時間を dt ずつ減らし、0 以下を取り除く →
 * (2) オファーを順に進める（approach の近づき・asking の待ち時間と答え・declined の印の時間。accepted・fighting は進めない）。
 * 取り除くオファーは、配列を回した後にまとめて取り除く（回している途中で配列を詰めない）。
 * 近づきがあきらめられたとき・断られたとき（時間切れを含む）は組にしばらく見せない時間を付ける（declineOffer・setCooldown）。
 * 答えを待つオファー（autoAnswer が偽）が断られたときは、断られた覚えも付ける。近づきのあきらめは覚えを付けない。
 * そのティックに phase が変わったオファーは、同じティックでは続きを進めない。
 * @param {CoinExchange} ex 状態
 * @param {object} map 街の地図（stepApproach に渡す）
 * @param {number} dt 経過時間（ミリ秒）
 * @param {number} [today] いまの日（clock.js の dayOf の値）。答えを待つオファーが時間切れで断ったことになるときに使う（そのときに無ければ Error）
 * @returns {void}
 */
export function stepExchange(ex, map, dt, today) {
  for (const c of ex.cooldowns) c.leftMs -= dt;
  ex.cooldowns = ex.cooldowns.filter((c) => c.leftMs > 0);

  const removed = [];
  for (const offer of ex.offers) {
    if (offer.phase === OFFER_PHASES.approach) {
      offer.approachMs += dt;
      if (isEngaged(ex, offer.to) || !hasCoin(offer.to) || offer.approachMs > COIN.approachMaxMs) {
        removed.push(offer);
        setCooldown(ex, offer.from, offer.to, COIN.refuseCooldownMs);
      } else if (stepApproach(map, offer.from, offer.to, dt)) {
        faceToward(offer.from, offer.to.x);
        offer.phase = OFFER_PHASES.asking;
        offer.leftMs = offer.autoAnswer ? COIN.decideMs : COIN.answerMs;
      }
    } else if (offer.phase === OFFER_PHASES.asking) {
      offer.leftMs -= dt;
      if (offer.leftMs <= 0) {
        if (offer.autoAnswer && canAcceptFight(offer.to) && hasCoin(offer.from)) {
          offer.phase = OFFER_PHASES.accepted;
        } else {
          declineOffer(ex, offer, today);
        }
      }
    } else if (offer.phase === OFFER_PHASES.declined) {
      offer.leftMs -= dt;
      if (offer.leftMs <= 0) removed.push(offer);
    }
  }
  for (const offer of removed) removeOffer(ex, offer);
}
