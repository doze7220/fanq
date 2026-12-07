/**
 * 責務: 戦闘中の一人の状態（HP・立ち位置と向き・いまの動きと経過時間・パンチの種類・後ろを押しているか・歩いた距離）の作成と、
 * 一人分の1ティックの進行（時間による動きの移り変わり・入力からのパンチの始まりと歩きたい量）、歩いた結果の動きへの反映。
 */
/*
 * 【動き（FIGHTER_ACTIONS）を1つ足すときの書き足す所】
 *  - js/rules/fighter.js の FIGHTER_ACTIONS、stepFighter（時間で終わるなら次の動きへの移り方、歩き・パンチを受け付けるか）、
 *    setAction（パンチの種類を残すか）、finishWalk（歩きで替わるか）。
 *  - js/rules/battleHit.js の resolveHit・isGuarding（受けたときにどうなるか）。
 *  - js/view/fighterView.js の動きから絵への表（と絵が新しければ FIGHTER_POSE_KEYS・js/view/personArt.js・js/scenes/poseGalleryScene.js）。
 *  - js/rules/npcSight.js の見た目（SEEN_LOOKS・seenLookOf、見間違いの表 MISREADS、したことの数え方 learnDeed）。
 *  - js/rules/npcFighting.js の反応（その動きを見たときに返すか）。
 *
 * 【パンチ（PUNCH_KINDS）を1つ足すときの書き足す所】
 *  - js/tuning.js の PUNCH（各項目と数値の関係）。
 *  - js/rules/fighter.js の PUNCH_KINDS。
 *  - js/keymap.js の BATTLE_KEYS・battlePunchKey。
 *  - js/rules/npcSight.js の見た目（出の見分け seenLookOf の extend）・届く帯（REACH_BANDS・reachBand）・したことの数え方（learnDeed）。
 *  - js/rules/npcFighting.js の手の選び方（choosePunch・帯の絞り・読みで返す手）と NpcStyle・NPC_STYLE の項目。
 *  - js/view/fighterView.js のパンチから絵への表・FIGHTER_POSE_KEYS、js/view/personArt.js の PERSON_POSES、js/scenes/poseGalleryScene.js の並び。
 */
import { BATTLE, PUNCH } from '../tuning.js';

/**
 * パンチの種類。値の文字列は js/tuning.js の PUNCH の鍵・js/keymap.js の battlePunchKey の戻り値・js/view/fighterView.js の表の鍵と同じ。
 * @type {{ jab: string, straight: string }}
 */
export const PUNCH_KINDS = Object.freeze({
  /** ジャブ（Z）。 */
  jab: 'jab',
  /** ストレート（X）。 */
  straight: 'straight',
});

/**
 * 動きの名前。値の文字列は js/view/fighterView.js の動きから絵への表の鍵と同じ。
 * @type {{ idle: string, walk: string, windup: string, extend: string, recovery: string, flinch: string, stagger: string, guard: string, down: string }}
 */
export const FIGHTER_ACTIONS = Object.freeze({
  /** 立っている（動ける）。 */
  idle: 'idle',
  /** 歩いている（前でも後ろでも。動ける）。 */
  walk: 'walk',
  /** 振りかぶり（ストレートだけ。この間に受けるとよろける）。 */
  windup: 'windup',
  /** パンチの出（終わった瞬間が当たる瞬間）。 */
  extend: 'extend',
  /** パンチの戻り（空振りでも同じ長さ）。 */
  recovery: 'recovery',
  /** のけぞり（ヒットされた硬直）。 */
  flinch: 'flinch',
  /** よろけ（ストレートの振りかぶり中にヒットされた硬直）。 */
  stagger: 'stagger',
  /** ガードの硬直。 */
  guard: 'guard',
  /** ダウン（HP 0）。 */
  down: 'down',
});

/**
 * そのティックの入力。プレイヤーはシーンが、NPC は js/rules/npcFighting.js の npcBattleInput が同じ形を作る。
 * 入力は前後で持つ（左右ではない）。どちらが左に立つかはここでは決め打ちしない（向きは Fighter.facing）。
 * @typedef {Object} BattleInput
 * @property {number} move 前後の歩き。1 前（相手のいる方）・-1 後ろ・0 止まる
 * @property {string|null} punch このティックに出そうとするパンチの種類（PUNCH_KINDS の値）か null
 */

/**
 * 戦闘中の一人の状態。
 * @typedef {Object} Fighter
 * @property {import('./fighterStats.js').FighterStats} stats ステータス
 * @property {number} hp 現在のHP（整数）
 * @property {number} x 足元の x（戦闘の画面のドット。小数）。書くのは js/rules/battleStage.js の moveFighters だけ
 * @property {number} facing 向き（1 右向き・-1 左向き）。作るときに決まり、変わらない
 * @property {string} action いまの動き（FIGHTER_ACTIONS の値）
 * @property {number} actionMs いまの動きに入ってからの経過時間（ミリ秒）
 * @property {number|null} actionLengthMs 時間で終わる動き（windup・extend・recovery・flinch・stagger・guard）の長さ（ミリ秒）。idle・walk・down は null
 * @property {string|null} punch 振りかぶり・出・戻りの間のパンチの種類（PUNCH_KINDS の値）。ほかは null
 * @property {boolean} holdingBack このティックに後ろを押していて、歩ける状態だったか（ガードの判定に js/rules/battleHit.js が読む）
 * @property {number} walked 歩いた距離の合計（ドット。歩きの絵のコマ用）
 * @property {{kind: string, atMs: number}|null} struck 最後に受けたパンチ（描画の当たりの印用。kind は 'hit'|'guard'、atMs は試合の経過時間）
 */

/**
 * 何も押していない入力（凍結）。
 * @type {Readonly<BattleInput>}
 */
export const NO_INPUT = Object.freeze({ move: 0, punch: null });

/**
 * 戦う人の状態を作る。
 * @param {{ stats: import('./fighterStats.js').FighterStats, hp?: number }} setup 省略した hp は最大
 * @param {number} x 始まりの足元の x（戦闘の画面のドット）
 * @param {number} facing 向き（1 右向き・-1 左向き）
 * @returns {Fighter} 立っている状態の人
 */
export function createFighter(setup, x, facing) {
  return {
    stats: setup.stats,
    hp: setup.hp ?? setup.stats.maxHp,
    x,
    facing,
    action: FIGHTER_ACTIONS.idle,
    actionMs: 0,
    actionLengthMs: null,
    punch: null,
    holdingBack: false,
    walked: 0,
    struck: null,
  };
}

/**
 * 動きを替える（経過時間は 0 に戻る）。新しい動きが windup・extend・recovery 以外なら punch を null に戻す（パンチの種類を消すのはここだけ）。
 * @param {Fighter} fighter 戦う人
 * @param {string} action 新しい動き（FIGHTER_ACTIONS の値）
 * @param {number|null} lengthMs 時間で終わる動きの長さ（ミリ秒）。それ以外は null
 * @returns {void}
 */
export function setAction(fighter, action, lengthMs) {
  fighter.action = action;
  fighter.actionMs = 0;
  fighter.actionLengthMs = lengthMs;
  if (
    action !== FIGHTER_ACTIONS.windup &&
    action !== FIGHTER_ACTIONS.extend &&
    action !== FIGHTER_ACTIONS.recovery
  ) {
    fighter.punch = null;
  }
}

/**
 * 画面の左右（-1 左・0・1 右）を、その人の前後（1 前・-1 後ろ）に直す。向きの意味はルールが持ち、シーンはこれを呼ぶだけ。
 * @param {Fighter} fighter 戦う人
 * @param {number} screenX 画面の左右（-1 左・0・1 右）
 * @returns {number} 前後（1 前・-1 後ろ・0 止まる）
 */
export function forwardFromScreen(fighter, screenX) {
  return screenX * fighter.facing || 0;
}

/**
 * 一人分の1ティックを進める。戻り値の landed は、このティックに当たる瞬間（出が終わったティック）に来たパンチの種類（なければ null。
 * 解決は js/rules/battle.js が battleHit.js に頼む）、step は歩きたい画面の x の量（ドット。符号付き。止めるのは js/rules/battleStage.js の moveFighters）。
 * 順番は次のとおり（入れ替えない）：
 *  1. 時間：actionLengthMs が null でなければ経過時間を進め、長さに達したら移る。windup は extend（長さ extendMs）、
 *     extend は当たる瞬間（landed に punch を覚える）を経て recovery（長さ recoveryMs）、recovery・flinch・stagger・guard は idle。超えた分は持ち越さない。
 *  2. holdingBack を false、step を 0 にする。
 *  3. 入力：動きが idle・walk のときだけ受け付ける。ほかの動き（振りかぶり・出・戻り・のけぞり・よろけ・ガードの硬直・ダウン）の間の
 *     input.punch は捨てる（予約にしない）ので、戻りが終わったティックの入力ではパンチを始められるが、戻りの間に押した分は出ない。歩きもしない。
 *     input.punch があればパンチを始める（windupMs が正なら windup、そうでなければ extend から）。そのティックは歩かず、後ろも押していないとみなす
 *     （パンチを出している間はガードできない）。なければ input.move が 0 でないとき step を求め、後ろ（move < 0）なら holdingBack を true にする。
 *     動き（idle・walk）はここでは替えない（finishWalk が実際に動いたかで決める）。
 *  4. { landed, step } を返す。
 * @param {Fighter} fighter 戦う人
 * @param {BattleInput} input そのティックの入力
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {{ landed: string|null, step: number }} 当たる瞬間に来たパンチの種類と、歩きたい量
 */
export function stepFighter(fighter, input, dt) {
  let landed = null;

  // 1. 時間
  if (fighter.actionLengthMs !== null) {
    fighter.actionMs += dt;
    if (fighter.actionMs >= fighter.actionLengthMs) {
      switch (fighter.action) {
        case FIGHTER_ACTIONS.windup:
          setAction(fighter, FIGHTER_ACTIONS.extend, PUNCH[fighter.punch].extendMs);
          break;
        case FIGHTER_ACTIONS.extend: {
          landed = fighter.punch;
          setAction(fighter, FIGHTER_ACTIONS.recovery, PUNCH[landed].recoveryMs);
          break;
        }
        default:
          // recovery・flinch・stagger・guard
          setAction(fighter, FIGHTER_ACTIONS.idle, null);
          break;
      }
    }
  }

  // 2. 初期化
  fighter.holdingBack = false;
  let step = 0;

  // 3. 入力（idle・walk のときだけ）
  if (fighter.action === FIGHTER_ACTIONS.idle || fighter.action === FIGHTER_ACTIONS.walk) {
    if (input.punch !== null) {
      const kind = input.punch;
      const table = PUNCH[kind];
      fighter.punch = kind;
      if (table.windupMs > 0) {
        setAction(fighter, FIGHTER_ACTIONS.windup, table.windupMs);
      } else {
        setAction(fighter, FIGHTER_ACTIONS.extend, table.extendMs);
      }
      // setAction は punch を残す動きなので、種類は消えない
    } else if (input.move !== 0) {
      const speed = input.move > 0 ? BATTLE.walkForwardSpeed : BATTLE.walkBackSpeed;
      step = (input.move * fighter.facing * speed * dt) / 1000;
      fighter.holdingBack = input.move < 0;
    }
  }

  // 4. 戻り値
  return { landed, step };
}

/**
 * moveFighters が返した実際に動いた量を、動きに映す。動きが idle・walk のときだけ、動いたら walk（walk でなければ替える）にして walked を増やし、
 * 動かなかったら idle（walk なら替える）にする。舞台の端で後ろを押し続けている人は idle（立ち姿）で、holdingBack は真のまま（ガードになる）。
 * @param {Fighter} fighter 戦う人
 * @param {number} moved 実際に動いた量（画面の x の符号付きのドット）
 * @returns {void}
 */
export function finishWalk(fighter, moved) {
  if (fighter.action !== FIGHTER_ACTIONS.idle && fighter.action !== FIGHTER_ACTIONS.walk) return;
  if (moved !== 0) {
    if (fighter.action !== FIGHTER_ACTIONS.walk) setAction(fighter, FIGHTER_ACTIONS.walk, null);
    fighter.walked += Math.abs(moved);
  } else if (fighter.action === FIGHTER_ACTIONS.walk) {
    setAction(fighter, FIGHTER_ACTIONS.idle, null);
  }
}
