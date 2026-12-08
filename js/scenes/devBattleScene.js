/**
 * 責務: 開発用の起動方法の戦闘。URL の頭文字で選んだ NPC（街と同じステータス・頭のよさ・見た目。癖は試合ごとに乱数）と戦う
 * 戦闘のシーンを始め、再戦のキーで同じ相手の新しい試合に替える。戦績の参照を持ち、決着を足して次の試合に渡し、描く。背景は決まった時刻の空。
 */
import { Engine } from 'oz';
import { DEBUG_KEYS } from '../keymap.js';
import { LAYERS } from '../names.js';
import { SKY } from '../tuning.js';
import { createClock } from '../rules/clock.js';
import { skyReading } from '../rules/daySky.js';
import { createRng, randomSeed } from '../rules/rng.js';
import { playerStats } from '../rules/fighterStats.js';
import { rollNpcStyle } from '../rules/npcFighting.js';
import { PLAYER_ID, PLAYER_NAME, npcIds, npcIdFromInitial, npcProfile } from '../rules/roster.js';
import { createRanking, rankOf } from '../rules/ranking.js';
import { createBattleRecord, addBattleResult, battleRecordSummary } from '../rules/battleRecord.js';
import { drawRetryHint } from '../view/battleHud.js';
import { drawBattleRecord } from '../view/battleRecordView.js';
import { drawBattleBackdrop } from '../view/battleBackdrop.js';
import { SkyPainter } from '../view/skyView.js';
import { BattleScene } from './battleScene.js';

/** 開発用の戦闘のシーン。プレイヤーと、URL の頭文字で選んだ NPC 1人の戦いで、決着の後に同じ相手と再戦できる。背景は決まった時刻（SKY.devBattleHour）の空を描く。 */
export class DevBattleScene extends BattleScene {
  /**
   * URL の頭文字で選んだ相手（街のその NPC と同じステータス・頭のよさ・見た目。癖は試合ごとに乱数）で戦闘のシーンを始める（`Engine` は使わない）。
   * 相手の ID は npcIdFromInitial、値は npcProfile から引く（ここで表を引き直さない）。
   * 札の順位は街の最初の順位（相手は ACE が1…、プレイヤーは NPC.count + 1）で、最初のランキングは createRanking で作り rankOf で読む。
   * 決着したティックに結果を戦績へ足す（戦績の数を変えるのは addBattleResult だけ）。
   * 背景は決まった時刻（SKY.devBattleHour）の空を、作る時に1回だけ求めた読みで描く（時刻は進まない）。
   * 背景の矢印関数の中の this.skyPainter は描くとき（init の後）に読むので、super の前に作ってよい。
   * @param {{ initial?: string | null, record?: import('../rules/battleRecord.js').BattleRecord }} [options]
   *   initial: 相手の頭文字（`?battle=A` の値。null・合わない値は最後の NPC）。record: 戦績の参照（省略は 0 から数える新しい戦績）
   */
  constructor({ initial = null, record = createBattleRecord() } = {}) {
    const rng = createRng(randomSeed());
    const sky = skyReading(createClock(SKY.devBattleHour));
    const id = npcIdFromInitial(initial);
    const profile = npcProfile(id);
    const player = { id: PLAYER_ID };
    const ranking = createRanking([player, ...npcIds().map((npcId) => ({ id: npcId }))], player);
    super({
      fighters: [{ stats: playerStats() }, { stats: profile.stats }],
      looks: [0, profile.look],
      nameplates: [
        { rank: rankOf(ranking, PLAYER_ID), name: PLAYER_NAME, isPlayer: true },
        { rank: rankOf(ranking, id), name: profile.name, isPlayer: false },
      ],
      npcStyle: rollNpcStyle(rng, profile.smarts),
      seed: randomSeed(),
      onResult: (outcome) => addBattleResult(record, outcome.winner),
      drawBackdrop: (ctx) => drawBattleBackdrop(ctx, (c, floorY) => this.skyPainter.draw(c, sky, { horizonY: floorY, untilY: floorY })),
    });
    /** @type {string | null} 相手を選んだ頭文字（再戦の次のシーンに同じ値を渡す） */
    this.initial = initial;
    /** @type {import('../rules/battleRecord.js').BattleRecord} 戦績（再戦の次のシーンに同じ参照を渡す） */
    this.record = record;
  }

  /**
   * 親の init の後に、空の描き方（焼き付けを持つ）を作る。親の init を先に呼ぶ（ENGINE_API の作れる時期の決まり）。
   * @returns {void}
   */
  init() {
    super.init();
    /** @type {SkyPainter} 空の描き方（init で作り destroy で手放す） */
    this.skyPainter = new SkyPainter();
  }

  /**
   * 親の destroy の後に、空の描き方の焼き付けを手放す。親の destroy を先に呼ぶ。
   * @returns {void}
   */
  destroy() {
    super.destroy();
    this.skyPainter.dispose();
  }

  /**
   * 決着の後に再戦のキーが押されたら、同じ相手・同じ戦績を渡して新しい試合の戦闘に替える。
   * 始めに親の onKeyDown を呼ぶ（呼ばないと戦闘中の Z・X の押した瞬間がパンチにならない）。
   * @param {string} code KeyboardEvent.code
   * @returns {void}
   */
  onKeyDown(code) {
    super.onKeyDown(code);
    if (this.battle.result !== null && code === DEBUG_KEYS.battleRetry) Engine.changeScene(new DevBattleScene({ initial: this.initial, record: this.record }));
  }

  /**
   * 戦闘を描き、戦績を左下に重ね、決着していれば再戦の案内も重ねる。状態は変えない。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @param {{ realDelta: number, gameTime: number, timeScale: number }} time エンジンの描画の時間（読み取り専用。ここでは使わない）
   * @returns {void}
   */
  draw(ctx, layer, time) {
    super.draw(ctx, layer, time);
    if (layer !== LAYERS.main) return;
    drawBattleRecord(ctx, battleRecordSummary(this.record));
    if (this.battle.result !== null) drawRetryHint(ctx, DEBUG_KEYS.battleRetry);
  }
}
