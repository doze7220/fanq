/**
 * 責務: 街の上の NPC 同士のファイト：受けた NPC 同士のオファーからファイトを始め（画面の外はその場で決着、画面の中は進行中のファイトを作る）、
 * 進行中のファイトを街の時間で進め、決着を受け取り（settleFight）に渡す。描くための読み出しも持つ。
 */
import { OFFER_PHASES, beginFight } from './coinExchange.js';
import { createAutoBattle, advanceAutoBattle, runAutoBattle } from './battleAuto.js';
import { settleFight } from './fightSettlement.js';
import { nextSeed } from './rng.js';
import { stageFromTown, townFacingAt } from './townStage.js';

/**
 * 画面に映る範囲（街のドット。画面の左上と大きさ）。ルールはカメラを知らず、シーンが作って stepTown に渡す。
 * @typedef {object} ViewRect
 * @property {number} x 左上の x
 * @property {number} y 左上の y
 * @property {number} w 幅
 * @property {number} h 高さ
 */

/**
 * 進行中の画面の中のファイト（town.streetFights の要素）。
 * @typedef {object} StreetFight
 * @property {import('./coinExchange.js').Offer} offer fighting のオファー
 * @property {import('./town.js').TownPerson[]} people 戦っている二人（添字 0 が offer.from、1 が offer.to。auto の戦う人と同じ順）
 * @property {number} seed 戦闘の乱数の種（同じ材料で描画なしの戦闘を作り直せるように持つ）
 * @property {import('./battleStage.js').BattleStage} stage 戦闘の舞台（街の地図と二人の街の位置から作ったもの。同じ材料で作り直せるように持つ）
 * @property {import('./battleAuto.js').AutoBattle} auto 少しずつ進める戦闘
 */

/**
 * 人が画面に映っているか。足元の点が x ≤ px < x + w・y ≤ py < y + h に入るとき真。view が null（画面が無いもの）なら偽。
 * @param {ViewRect|null} view 画面に映る範囲
 * @param {{ x: number, y: number }} person 足元の位置を持つ人
 * @returns {boolean} 映っていれば真
 */
function isInView(view, person) {
  if (view === null) return false;
  return person.x >= view.x && person.x < view.x + view.w
    && person.y >= view.y && person.y < view.y + view.h;
}

/**
 * 受けた NPC 同士のオファー（accepted で、プレイヤーが from にも to にもいないもの）からファイトを始める。
 * プレイヤーのいるオファーは扱わない（シーンが beginPlayerFight で取り出す）。オファーは先に集めてから1つずつ処理する
 * （処理の途中でオファーの配列が変わっても飛ばさない）。1つごとに beginFight で fighting にし、種を nextSeed(town.rng) で1つ引く。
 * 舞台は二人の街の位置と地図から stageFromTown で作り（見せた側が first。同じ x なら見せた側が左）、街の位置は動かさない
 * （並び直しも書き戻しもしない）。舞台を作るのに乱数は使わない。
 * 二人とも view に映っていれば、向きを舞台の向き（townFacingAt）にし、town.streetFights に進行中のファイトを足す。
 * そうでなければ（view が null＝画面が無いものを含む）runAutoBattle でその場で決着させ、settleFight に渡す。
 * @param {import('./town.js').Town} town 街の状態（書き換える）
 * @param {ViewRect|null} view 画面に映る範囲。null は画面が無いもの（早回し・テスト）
 * @returns {void}
 */
export function startStreetFights(town, view) {
  const ex = town.exchange;
  const offers = ex.offers.filter(
    (o) => o.phase === OFFER_PHASES.accepted && o.from !== town.player && o.to !== town.player,
  );
  for (const offer of offers) {
    beginFight(ex, offer);
    const people = [offer.from, offer.to];
    const fighters = people.map((p) => ({ stats: p.stats, style: p.style, hp: p.hp }));
    const seed = nextSeed(town.rng);
    const stage = stageFromTown(town.map, people[0], people[1]);
    if (isInView(view, people[0]) && isInView(view, people[1])) {
      people[0].facing = townFacingAt(stage, 0);
      people[1].facing = townFacingAt(stage, 1);
      town.streetFights.push({ offer, people, seed, stage, auto: createAutoBattle({ fighters, seed, stage }) });
    } else {
      settleFight(town, offer, people, runAutoBattle({ fighters, seed, stage }));
    }
  }
}

/**
 * 進行中のファイトを dt ミリ秒ぶん進める。決着したものを先に集めて town.streetFights から外し、1つずつ settleFight に渡す。
 * いったん始まったファイトは、二人が画面の外に出ても続く（view を見ない）。早回しの間も続きが進む。
 * @param {import('./town.js').Town} town 街の状態（書き換える）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function stepStreetFights(town, dt) {
  const finished = [];
  for (const fight of town.streetFights) {
    const outcome = advanceAutoBattle(fight.auto, dt);
    if (outcome !== null) finished.push({ fight, outcome });
  }
  if (finished.length === 0) return;
  town.streetFights = town.streetFights.filter((f) => !finished.some((d) => d.fight === f));
  for (const { fight, outcome } of finished) {
    settleFight(town, fight.offer, fight.people, outcome);
  }
}

/**
 * 描くための読み出し。進行中のファイトの二人ずつを返す（読むだけ。書き換えない）。
 * @param {import('./town.js').Town} town 街の状態
 * @returns {{ person: import('./town.js').TownPerson, fighter: import('./fighter.js').Fighter, nowMs: number }[]} 戦っている人・試合の中の戦う人の状態・試合の経過時間（ミリ秒）
 */
export function streetFighters(town) {
  const result = [];
  for (const fight of town.streetFights) {
    const { battle } = fight.auto;
    fight.people.forEach((person, i) => {
      result.push({ person, fighter: battle.fighters[i], nowMs: battle.elapsedMs });
    });
  }
  return result;
}

/**
 * 進行中の NPC 同士のファイトの二人の組を返す（読むだけ。書き換えない。毎回新しい配列）。
 * 進行中の NPC 同士のファイトの二人の組を読むのはここだけ（シーン・描画で town.streetFights を数え直さない。
 * ファイトの持ち方が変わってもここを直せば済む）。決着して stepStreetFights が town.streetFights から外したファイトは読めない。
 * 画面の外で始まったファイトはその場で決着するので現れない。
 * @param {import('./town.js').Town} town 街の状態（読むだけ）
 * @returns {Array<[number, number]>} 組ごとの、戦っている二人の人の番号（添字 0 が見せた側）。並びは town.streetFights の並び（始まった順）
 */
export function streetFightPairs(town) {
  return town.streetFights.map((fight) => [fight.people[0].id, fight.people[1].id]);
}
