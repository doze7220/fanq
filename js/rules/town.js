/**
 * 責務: 街の状態（地図・乱数・人の配列・プレイヤー・コインのやり取り）の作成と1ティック分の進行、プレイヤーのコインの操作の受け付けと、戦闘の材料の取り出し・結果の受け取り。
 * 描画・入力・oz に依存せず、歩きは people.js、NPC のうろつきは npcWander.js、乱数は rng.js、コインのやり取りは coinExchange.js に任せる。
 */
import { COIN, NPC, PERSON } from '../tuning.js';
import { createRng, nextSeed } from './rng.js';
import { TOWN_MAP } from './townMap.js';
import { createPerson, walkPerson } from './people.js';
import { createWander, updateWander, stopWander, standCandidates } from './npcWander.js';
import { playerStats, rollNpcStats } from './fighterStats.js';
import { rollNpcStyle } from './npcFighting.js';
import {
  OFFER_PHASES,
  createCoinExchange,
  isEngaged,
  approachingTo,
  showCoin,
  askedBy,
  answerOffer,
  beginFight,
  endFight,
  considerChallenge,
  stepExchange,
} from './coinExchange.js';

/**
 * 街の人（プレイヤーか NPC）。Person に戦う人の項目を足したもの（coinExchange.js の Fighter の形を満たす）。
 * @typedef {import('./people.js').Person & {
 *   stats: import('./fighterStats.js').FighterStats,
 *   hp: number,
 *   stamina: number,
 *   coins: number,
 *   style?: import('./npcFighting.js').NpcStyle,
 *   wander?: import('./npcWander.js').Wander
 * }} TownPerson
 */

/**
 * 戦闘の材料（BattleScene に渡す形）と相手。プレイヤーが左（添字 0）、相手が右（添字 1）。
 * @typedef {object} TownFight
 * @property {TownPerson} opponent 戦う相手
 * @property {{ fighters: { stats: object, hp: number, stamina: number }[], looks: number[], npcStyle: object, seed: number }} setup 戦闘の材料
 */

/**
 * 街の状態。シーンはこれを読んで描き、stepTown に入力を渡して進める。
 * @typedef {object} Town
 * @property {object} map 街の地図（parseTownMap の結果）
 * @property {{ next: function(): number, int: function(number): number, range: function(number, number): number }} rng 街の乱数
 * @property {TownPerson[]} people 全員の配列（プレイヤーが先頭）
 * @property {TownPerson} player プレイヤー（people[0] と同じオブジェクト。id 0・look 0）
 * @property {{ x: number, y: number }[]} candidates NPC の行き先の候補（standCandidates の結果。作るときに1回だけ求める）
 * @property {import('./coinExchange.js').CoinExchange} exchange コインのやり取りの状態
 */

/**
 * 街の人に戦う人の項目（ステータス・いまの HP とスタミナ・所持コイン）を足す。
 * @param {object} person 足す先の人
 * @param {import('./fighterStats.js').FighterStats} stats ステータス
 * @returns {void}
 */
function equipFighter(person, stats) {
  person.stats = stats;
  person.hp = stats.maxHp;
  person.stamina = stats.maxStamina;
  person.coins = COIN.startCoins;
}

/**
 * 街の状態を作る。プレイヤーは map.playerStart に置き、NPC は candidates から rng で引いた位置に置く（look・id は 1〜npcCount）。
 * 位置を引くループを先に回し、その後に戦う人の項目（NPC は stats → style の順に引く）を足す（同じ種での NPC の位置を変えないため）。
 * @param {{ seed: number, npcCount?: number, map?: object }} init 乱数の種・NPC の人数（省略は NPC.count）・地図（省略は本番の地図）
 * @returns {Town} 作った街の状態
 */
export function createTown({ seed, npcCount = NPC.count, map = TOWN_MAP }) {
  const rng = createRng(seed);
  const candidates = standCandidates(map);
  const player = createPerson({ id: 0, x: map.playerStart.x, y: map.playerStart.y, look: 0 });
  const people = [player];
  for (let i = 1; i <= npcCount; i += 1) {
    const spot = candidates[rng.int(candidates.length)];
    const npc = createPerson({ id: i, x: spot.x, y: spot.y, look: i });
    npc.wander = createWander();
    people.push(npc);
  }
  for (const person of people) {
    if (person === player) {
      equipFighter(person, playerStats());
    } else {
      equipFighter(person, rollNpcStats(rng));
      person.style = rollNpcStyle(rng);
    }
  }
  return { map, rng, people, player, candidates, exchange: createCoinExchange() };
}

/**
 * 街を1ティック進める。順番は変えない（1 → 4）。
 * 1 プレイヤーを歩かせる（やり取りの途中でも歩ける）。
 * 2 NPC を進める（近づいている途中は何もしない＝3で歩く、やり取りの途中は stopWander、それ以外は updateWander）。
 * 3 stepExchange（しばらく見せない時間・近づき・待ち時間・自分で決める答え・断った印の時間）。
 * 4 NPC ごとに considerChallenge（プレイヤーに見せてくるか）。
 * 順番の理由：近づく NPC を 2 と 3 で2回歩かせない。4 を最後にして、そのティックに始まった近づきの歩きは次のティックから。
 * @param {Town} town 街の状態（書き換える）
 * @param {{ x: number, y: number }} input 歩く向き（各 -1・0・1。keymap.js の moveInput の結果）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function stepTown(town, input, dt) {
  const ex = town.exchange;
  walkPerson(town.map, town.player, input.x, input.y, PERSON.walkSpeed, dt);
  for (const person of town.people) {
    if (person === town.player) continue;
    if (approachingTo(ex, person) !== null) continue;
    if (isEngaged(ex, person)) {
      stopWander(town.map, person, dt);
    } else {
      updateWander(town.map, person, town.rng, dt, town.candidates);
    }
  }
  stepExchange(ex, town.map, dt);
  for (const person of town.people) {
    if (person === town.player) continue;
    considerChallenge(ex, person, town.player, town.rng, dt, { autoAnswer: false });
  }
}

/**
 * プレイヤーのコインの操作（Z・X・C）。見せられている間は受ける、そうでなければ向いている側の近くの人に見せる。
 * @param {Town} town 街の状態（書き換える）
 * @returns {void}
 */
export function playerPresentCoin(town) {
  if (askedBy(town.exchange, town.player) !== null) {
    answerOffer(town.exchange, town.player, true);
  } else {
    showCoin(town.exchange, town.people, town.player, { autoAnswer: true });
  }
}

/**
 * プレイヤーのコインの操作（V）。見せられているコインを断る。
 * @param {Town} town 街の状態（書き換える）
 * @returns {void}
 */
export function playerRefuseCoin(town) {
  answerOffer(town.exchange, town.player, false);
}

/**
 * 戦闘の材料を取り出す。accepted でプレイヤーのいるオファーを fighting にして一度だけ返す（二度目は null）。プレイヤーが添字 0（左）。
 * @param {Town} town 街の状態（書き換える）
 * @returns {TownFight|null} 戦闘の材料と相手。戦うオファーが無ければ null
 */
export function beginPlayerFight(town) {
  const ex = town.exchange;
  const offer = ex.offers.find(
    (o) => o.phase === OFFER_PHASES.accepted && (o.from === town.player || o.to === town.player),
  );
  if (!offer) return null;
  beginFight(ex, offer);
  const player = town.player;
  const opponent = offer.from === player ? offer.to : offer.from;
  return {
    opponent,
    setup: {
      fighters: [
        { stats: player.stats, hp: player.hp, stamina: player.stamina },
        { stats: opponent.stats, hp: opponent.hp, stamina: opponent.stamina },
      ],
      looks: [player.look, opponent.look],
      npcStyle: opponent.style,
      seed: nextSeed(town.rng),
    },
  };
}

/**
 * 戦闘の結果を街のルールに渡す。戦闘の結果を街のルールに渡すのはここだけ。
 * コインの受け渡しは endFight に任せる。残りの HP・スタミナを街の人に書き戻すなら、この関数に足す（ほかで書き戻さない）。
 * @param {Town} town 街の状態（書き換える）
 * @param {{ winner: 0|1|null, fighters: { hp: number, stamina: number }[] }} outcome 戦闘の結果（winner 0 がプレイヤー、1 が相手、null は引き分け）
 * @returns {void}
 */
export function endPlayerFight(town, outcome) {
  const ex = town.exchange;
  const offer = ex.offers.find(
    (o) => o.phase === OFFER_PHASES.fighting && (o.from === town.player || o.to === town.player),
  );
  if (!offer) return;
  const opponent = offer.from === town.player ? offer.to : offer.from;
  let winner = null;
  if (outcome.winner === 0) winner = town.player;
  else if (outcome.winner === 1) winner = opponent;
  endFight(ex, offer, winner);
}
