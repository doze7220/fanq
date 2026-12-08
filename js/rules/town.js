/**
 * 責務: 街の状態（地図・乱数・時刻・人の配列・プレイヤー・コインのやり取り）の作成と1ティック分の進行、プレイヤーの操作（コイン・食べる・寝る）の受け付けと、戦闘の材料の取り出し・戦闘の間の時刻の進行・結果の受け取り。
 * 描画・入力・oz に依存せず、時刻は clock.js、暮らしは living.js、NPC の予定は npcRoutine.js、歩きは people.js、乱数は rng.js、コインのやり取りは coinExchange.js、
 * ランキングは ranking.js、縄張りは territory.js、NPC ごとの値と人の名前は roster.js、ファイトの決着の受け取りは fightSettlement.js、街の上の NPC 同士のファイトは streetFight.js、舞台と決着の後の街の位置は townStage.js に任せる。
 */
import { COIN, NPC, PERSON, TERRITORY } from '../tuning.js';
import { createRng, nextSeed } from './rng.js';
import { TOWN_MAP } from './townMap.js';
import { createPerson, walkPerson } from './people.js';
import { createWander, standCandidates } from './npcWander.js';
import { createTerritories, mayApproach } from './territory.js';
import { createClock, advanceClock, dayOf } from './clock.js';
import {
  equipLiving,
  isAway,
  usePlace,
  returnDuePeople,
} from './living.js';
import { equipRoutine, stepRoutine, holdRoutine, forgetPath, resetRoutine } from './npcRoutine.js';
import { playerStats } from './fighterStats.js';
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
  considerChallenge,
  considerChallengesAmong,
  stepExchange,
} from './coinExchange.js';
import { stepStreetFights, startStreetFights } from './streetFight.js';
import { PLAYER_ID, PLAYER_NAME, npcIds, npcProfile } from './roster.js';
import { createRanking } from './ranking.js';
import { settleFight } from './fightSettlement.js';
import { stageFromTown, placeAfterFight } from './townStage.js';

/**
 * 街の人（プレイヤーか NPC）。Person に戦う人の項目を足したもの（coinExchange.js の Fighter の形を満たす）。
 * name は、プレイヤーが PLAYER_NAME、NPC が NPC_NAMES（roster.js）。
 * @typedef {import('./people.js').Person & {
 *   stats: import('./fighterStats.js').FighterStats,
 *   hp: number,
 *   coins: number,
 *   style?: import('./npcFighting.js').NpcStyle,
 *   name: string,
 *   wander?: import('./npcWander.js').Wander,
 *   away: (import('./living.js').AwayState|null),
 *   lastAteStamp: (number|null),
 *   errand?: (import('./npcRoutine.js').Errand|null),
 *   territory?: { index: number, keeper: boolean }
 * }} TownPerson
 */

/**
 * 戦闘の材料（BattleScene に渡す形）と相手。プレイヤーが添字 0、相手が添字 1（どちらが左に立つかは setup.stage.startXs で決まる）。
 * @typedef {object} TownFight
 * @property {TownPerson} opponent 戦う相手
 * @property {{ fighters: { stats: object, hp: number }[], looks: number[], npcStyle: object, seed: number, stage: import('./battleStage.js').BattleStage }} setup 戦闘の材料（stage は街の地図から作った舞台。startXs の添字はプレイヤーが 0）
 */

/**
 * 街の状態。シーンはこれを読んで描き、stepTown に入力を渡して進める。
 * @typedef {object} Town
 * @property {object} map 街の地図（parseTownMap の結果）
 * @property {{ next: function(): number, int: function(number): number, range: function(number, number): number }} rng 街の乱数
 * @property {TownPerson[]} people 全員の配列（プレイヤーが先頭）
 * @property {TownPerson} player プレイヤー（people[0] と同じオブジェクト。id 0・look 0）
 * @property {{ x: number, y: number }[]} candidates NPC の行き先の候補（standCandidates の結果。作るときに1回だけ求める）
 * @property {import('./territory.js').Territory[]} territories 縄張り（TERRITORY.rects と同じ並び。作るときに createTerritories で1回だけ求める。判定・使い方は territory.js）
 * @property {import('./coinExchange.js').CoinExchange} exchange コインのやり取りの状態
 * @property {import('./clock.js').Clock} clock ゲーム内の時刻（進めるのは stepTown と advanceTownClockInFight だけ）
 * @property {import('./ranking.js').Ranking} ranking ランキング（変えるのは ranking.js の recordFight だけ。呼ぶのは settleFight だけ）
 * @property {import('./streetFight.js').StreetFight[]} streetFights 進行中の NPC 同士のファイト（進めるのは streetFight.js だけ）
 * @property {import('./battleStage.js').BattleStage|null} playerStage プレイヤーの戦闘の舞台（beginPlayerFight が作って入れ、endPlayerFight が書き戻しに使って null に戻す。戦闘が無い間は null）
 */

/**
 * 街の人に戦う人の項目（ステータス・いまの HP・所持コイン）を足す。
 * @param {object} person 足す先の人
 * @param {import('./fighterStats.js').FighterStats} stats ステータス
 * @returns {void}
 */
function equipFighter(person, stats) {
  person.stats = stats;
  person.hp = stats.maxHp;
  person.coins = COIN.startCoins;
}

/**
 * 街の状態を作る。プレイヤーは map.playerStart に置き（id は PLAYER_ID・名前は PLAYER_NAME。roster.js）、NPC は自分の縄張りの spots から rng で引いた位置に置く（look・id は 1〜npcCount。npcIds の並び）。
 * 位置を引くループを先に回し、その後に戦う人の項目を足す（同じ種での NPC の位置を変えないため）。
 * NPC ごとの値（名前・見た目の番号・ステータス・頭のよさ・縄張りの割り当て）は roster.js の npcProfile だけから引く。
 * 縄張りは candidates を求めた直後に territory.js の createTerritories で1回だけ求めて town.territories に持ち、NPC の始めの位置は自分の縄張りの spots から引く（npc.territory に割り当てを入れる。縄張りの番号が縄張りの数以上なら Error）。
 * 乱数は NPC ごとに位置1回（引く表が自分の縄張りの spots）と癖3回（rollNpcStyle）。
 * 最後に createRanking でランキングを作る。
 * @param {{ seed: number, npcCount?: number, map?: object, territoryRects?: readonly object[] }} init 乱数の種・NPC の人数（省略は NPC.count）・地図（省略は本番の地図）・
 *   縄張りの四角（省略は TERRITORY.rects。本番の地図以外の地図では、呼ぶ側が地図全体を覆う四角を5つ渡す）
 * @returns {Town} 作った街の状態
 */
export function createTown({ seed, npcCount = NPC.count, map = TOWN_MAP, territoryRects = TERRITORY.rects }) {
  const rng = createRng(seed);
  const candidates = standCandidates(map);
  const territories = createTerritories(map, candidates, territoryRects);
  const player = createPerson({ id: PLAYER_ID, x: map.playerStart.x, y: map.playerStart.y, look: 0 });
  const people = [player];
  for (const id of npcIds(npcCount)) {
    const profile = npcProfile(id);
    if (profile.territory.index >= territories.length) {
      throw new Error(`createTown: NPC ${id} の縄張りの番号 ${profile.territory.index} が縄張りの数 ${territories.length} 以上`);
    }
    const spots = territories[profile.territory.index].spots;
    const spot = spots[rng.int(spots.length)];
    const npc = createPerson({ id, x: spot.x, y: spot.y, look: profile.look });
    npc.territory = profile.territory;
    npc.wander = createWander();
    people.push(npc);
  }
  for (const person of people) {
    if (person === player) {
      equipFighter(person, playerStats());
      person.name = PLAYER_NAME;
    } else {
      const profile = npcProfile(person.id);
      equipFighter(person, profile.stats);
      person.style = rollNpcStyle(rng, profile.smarts);
      person.name = profile.name;
    }
    equipLiving(person);
    if (person !== player) equipRoutine(person);
  }
  const ranking = createRanking(people, player);
  return {
    map,
    rng,
    people,
    player,
    candidates,
    territories,
    exchange: createCoinExchange(),
    clock: createClock(),
    ranking,
    streetFights: [],
    playerStage: null,
  };
}

/**
 * 街を1ティック進める。順番は変えない（1 → 9）。
 * 1 advanceClock（時刻を進めるのは、ここと advanceTownClockInFight だけ）。
 * 2 returnDuePeople で戻る時刻になった人を戻し、戻った NPC に resetRoutine。
 * 3 プレイヤーを歩かせる（いなければ歩かせない。やり取りの途中でも歩ける）。
 * 4 NPC ごとに：いない人は飛ばす／近づいている途中は forgetPath だけ（歩きは 5 の近づき）／やり取りの途中は holdRoutine／それ以外は stepRoutine。
 * 5 stepExchange（しばらく見せない時間・近づき・待ち時間・自分で決める答え・断った印の時間）。答えを待つオファーが時間切れで断ったことになれば、その日の断られた覚えを付ける（日は 1 の後の時刻の dayOf）。
 * 6 stepStreetFights（進行中の NPC 同士のファイトを進め、決着したら受け取りに渡す。プレイヤーがいなくても回す）。
 * 7 startStreetFights（受けた NPC 同士のオファーからファイトを始める。すべて進行中のファイトにする。プレイヤーがいなくても回す）。
 * 8 プレイヤーがいれば、いない NPC を除いて NPC ごとに considerChallenge（プレイヤーに見せてくるか。その日にプレイヤーに断られた NPC は見せてこない。today を渡す。NPC 同士の 9 は渡さない）。
 * 9 いない人とプレイヤーを除いた NPC で considerChallengesAmong（NPC 同士の見せ合い。プレイヤーがいなくても回す）。
 * プレイヤーがいない条件をかけるのは、プレイヤーに関わる 3 と 8 だけ（6・7・9 は早回しの間も回る）。
 * 順番の理由：時刻を先に進めて、戻る時刻ちょうどのティックで戻す（早回しの最後の刻みが戻る時刻ちょうどに着く）。戻った人もそのティックからふだんどおり動く。
 * 近づく NPC を 4 と 5 で2回歩かせない。6 を 7 の前にして、そのティックに始まったファイトは次のティックから進める（近づきと同じ）。
 * 7 を 5 の後にして、そのティックに受けたオファーをすぐ始める（accepted のまま残さない）。
 * 8 を 9 の前にして、プレイヤーに見せてくる判断を NPC 同士の判断より先に回す（8 で近づき始めた NPC はやり取りの途中になり、9 の候補から外れる）。
 * 9 を最後にして、そのティックに始まった近づきの歩きは次のティックから。
 * 8・9 は縄張り持ちが縄張りの外の相手に見せに行かないよう、territory.js の mayApproach を渡す（偽の組は乱数を引かない）。
 * 乱数：4 の stepRoutine のうろつき（行き先を選ぶときのねぐらの割合・行き先・止まる時間。縄張りへの道のりを求めて歩く間は引かず、道のりが無い間の待ちのうろつきは引く）、7 の種、8 の判断（その日の断られた覚えが無く mayApproach が真の組だけ）・9 の判断（mayApproach が真の組だけ）が街の乱数を引く。プレイヤーのいる accepted のオファーは 7 では扱わない（シーンが beginPlayerFight で取り出す）。
 * @param {Town} town 街の状態（書き換える）
 * @param {{ x: number, y: number }} input 歩く向き（各 -1・0・1。keymap.js の moveInput の結果）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function stepTown(town, input, dt) {
  const ex = town.exchange;
  advanceClock(town.clock, dt);
  const today = dayOf(town.clock);
  for (const person of returnDuePeople(town)) {
    if (person !== town.player) resetRoutine(person);
  }
  if (!isAway(town.player)) {
    walkPerson(town.map, town.player, input.x, input.y, PERSON.walkSpeed, dt);
  }
  for (const person of town.people) {
    if (person === town.player || isAway(person)) continue;
    if (approachingTo(ex, person) !== null) {
      forgetPath(person);
    } else if (isEngaged(ex, person)) {
      holdRoutine(town.map, person, dt);
    } else {
      stepRoutine(town, person, dt);
    }
  }
  stepExchange(ex, town.map, dt, today);
  stepStreetFights(town, dt);
  startStreetFights(town);
  if (!isAway(town.player)) {
    for (const person of town.people) {
      if (person === town.player || isAway(person)) continue;
      considerChallenge(ex, person, town.player, town.rng, dt, {
        autoAnswer: false,
        today,
        mayApproach: (challenger, target) => mayApproach(town, challenger, target),
      });
    }
  }
  const npcs = town.people.filter((p) => p !== town.player && !isAway(p));
  considerChallengesAmong(ex, npcs, town.rng, dt, {
    perSec: COIN.npcChallengePerSec,
    mayApproach: (challenger, target) => mayApproach(town, challenger, target),
  });
}

/**
 * いない人を除いた人の配列（コインを見せる相手の候補）。
 * @param {Town} town 街の状態
 * @returns {TownPerson[]} いない人を除いた全員
 */
function presentPeople(town) {
  return town.people.filter((p) => !isAway(p));
}

/**
 * プレイヤーの Z の操作。プレイヤーがいなければ何もしない。
 * 見せられていれば受ける → 入口で食べる・寝るができればする → そうでなければコインを見せる。
 * @param {Town} town 街の状態（書き換える）
 * @returns {void}
 */
export function playerAct(town) {
  if (isAway(town.player)) return;
  if (askedBy(town.exchange, town.player) !== null) {
    answerOffer(town.exchange, town.player, true);
  } else if (!usePlace(town, town.player)) {
    showCoin(town.exchange, presentPeople(town), town.player, { autoAnswer: true });
  }
}

/**
 * プレイヤーのコインの操作（X・C）。見せられている間は受ける、そうでなければ向いている側の近くの人に見せる（入口でもコインを見せる）。
 * プレイヤーがいなければ何もしない。見せる相手からはいない人を除く。
 * @param {Town} town 街の状態（書き換える）
 * @returns {void}
 */
export function playerPresentCoin(town) {
  if (isAway(town.player)) return;
  if (askedBy(town.exchange, town.player) !== null) {
    answerOffer(town.exchange, town.player, true);
  } else {
    showCoin(town.exchange, presentPeople(town), town.player, { autoAnswer: true });
  }
}

/**
 * プレイヤーのコインの操作（V）。見せられているコインを断る。プレイヤーがいなければ何もしない。
 * 断った NPC は、その日のうちはプレイヤーに見せてこない（覚えは coinExchange.js の declineOffer が付ける）。
 * @param {Town} town 街の状態（書き換える）
 * @returns {void}
 */
export function playerRefuseCoin(town) {
  if (isAway(town.player)) return;
  answerOffer(town.exchange, town.player, false, dayOf(town.clock));
}

/**
 * 戦闘の材料を取り出す。accepted でプレイヤーのいるオファーを fighting にして一度だけ返す（二度目は null）。プレイヤーが添字 0。
 * 舞台は stageFromTown で二人の街の位置と地図から作り（プレイヤーが first）、town.playerStage に覚え、setup.stage に入れる。街の位置はここでは動かさない。
 * 乱数は戦闘の種 nextSeed を1回引くだけ（舞台を作るのに乱数を使わない）。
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
  const stage = stageFromTown(town.map, player, opponent);
  town.playerStage = stage;
  return {
    opponent,
    setup: {
      fighters: [
        { stats: player.stats, hp: player.hp },
        { stats: opponent.stats, hp: opponent.hp },
      ],
      looks: [player.look, opponent.look],
      npcStyle: opponent.style,
      seed: nextSeed(town.rng),
      stage,
    },
  };
}

/**
 * プレイヤーの戦闘の間に、街の時刻だけを dt（戦闘の経過時間）と等倍で進める（60秒の戦闘で街の時刻が 60秒分進む）。
 * 時刻を進めるのは stepTown とここだけ。呼ぶのは、戦闘のシーンが決着の前のティックごとに（街のシーンが渡す onTick を通して）だけ。
 * ズームのつなぎ（入る・戻る）の間と、決着を見せる間は戦闘のシーンの update が呼ばれないので、ここも呼ばれない。
 * 時刻だけを進める：人の位置・NPC の予定・いない人が戻ること（returnDuePeople）・コインのやり取り・NPC 同士のファイト・
 * プレイヤーに見せてくる判断は進めず、乱数も引かない。戻る時刻を過ぎたいない人は、街に戻った後の最初の stepTown の returnDuePeople で戻る。
 * 呼べるのは beginPlayerFight の後、endPlayerFight の前だけ（town.playerStage が null なら Error）。
 * @param {Town} town 街の状態（clock だけ書き換える）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function advanceTownClockInFight(town, dt) {
  if (town.playerStage === null) {
    throw new Error('advanceTownClockInFight: プレイヤーの戦闘の間でない（playerStage が null）');
  }
  advanceClock(town.clock, dt);
}

/**
 * プレイヤーの戦闘の結果を街のルールに渡す。プレイヤーの戦闘の結果を渡すのはここだけ。
 * プレイヤーのいる fighting のオファーと相手を探し、二人の街の位置を戦闘の終わりの位置へ書き戻し（townStage.js の placeAfterFight）、
 * 決着の受け取り（fightSettlement.js の settleFight）を呼ぶ（コイン・HP の書き戻し・暗転・順位と勝ち数・負け数は settleFight が行う）。
 * 書き戻しを settleFight より先にする理由：HP 0 の暗転（knockOut）が「いなくなった位置」を覚えるので、
 * 先に書き戻しておけば、暗転のときも書き戻した位置（立てる所）から戻る。
 * 呼ぶのは beginPlayerFight の後だけ（town.playerStage が null なら Error）。呼んだ後、town.playerStage は null に戻る。
 * @param {Town} town 街の状態（書き換える）
 * @param {{ winner: 0|1|null, fighters: { hp: number, x: number }[] }} outcome 戦闘の結果（winner 0 がプレイヤー、1 が相手、null は引き分け。
 *   fighters の添字 0 がプレイヤー、x は終わりの足元の x（戦闘の画面のドット））
 * @returns {void}
 */
export function endPlayerFight(town, outcome) {
  const ex = town.exchange;
  const offer = ex.offers.find(
    (o) => o.phase === OFFER_PHASES.fighting && (o.from === town.player || o.to === town.player),
  );
  if (!offer) return;
  if (town.playerStage === null) {
    throw new Error('endPlayerFight: beginPlayerFight を通っていない（playerStage が null）');
  }
  const opponent = offer.from === town.player ? offer.to : offer.from;
  const people = [town.player, opponent];
  placeAfterFight(town.map, people, town.playerStage, [outcome.fighters[0].x, outcome.fighters[1].x]);
  town.playerStage = null;
  settleFight(town, offer, people, outcome);
}
