/**
 * 責務: ファイトの決着の受け取り（プレイヤーの戦闘・NPC 同士の画面の外・画面の中のどれも）を1か所で行う。
 * コインの受け渡しとオファーの片付け → HP・スタミナの書き戻し → HP 0 の暗転 → 順位と勝ち数・負け数、をこの順に行う。
 */
import { endFight } from './coinExchange.js';
import { knockOut } from './living.js';
import { recordFight } from './ranking.js';

/**
 * ファイトの決着を受け取る。決着の受け取りはここだけ（プレイヤーの戦闘は town.js の endPlayerFight、
 * NPC 同士は js/rules/streetFight.js が呼ぶ）。順番は変えない：
 * 1 endFight（コインの受け渡し・オファーを取り除く・組にしばらく見せない時間）。
 * 2 二人の hp・stamina を outcome の値に書き戻す（書き戻しはここだけ）。
 * 3 hp が0以下の人に knockOut（暗転）。1 でオファーを先に取り除くので、cancelOffersOf が戦闘中の人に呼ばれることはない。
 * 4 recordFight（順位と勝ち数・負け数。引き分けは動かない）。
 * people と outcome の添字は対応する：people[i] が outcome.fighters[i]、outcome.winner === i が people[i] の勝ち。
 * @param {import('./town.js').Town} town 街の状態（書き換える）
 * @param {import('./coinExchange.js').Offer} offer 決着したオファー（fighting）
 * @param {import('./town.js').TownPerson[]} people 戦った二人（outcome.fighters と同じ順）
 * @param {{ winner: 0|1|null, fighters: { hp: number, stamina: number }[] }} outcome 戦闘の結果（winner null は引き分け）
 * @returns {void}
 */
export function settleFight(town, offer, people, outcome) {
  const winner = outcome.winner === null ? null : people[outcome.winner];
  endFight(town.exchange, offer, winner);
  for (let i = 0; i < 2; i += 1) {
    people[i].hp = outcome.fighters[i].hp;
    people[i].stamina = outcome.fighters[i].stamina;
  }
  for (const person of people) {
    if (person.hp <= 0) knockOut(town, person);
  }
  recordFight(town.ranking, [people[0].id, people[1].id], outcome.winner);
}
