/**
 * 責務: ランキング画面のシーン。街のシーンの上に積まれ、街の状態から表の行を作って描き、同じキーで自分を外す。
 * update を持たないので、開いている間は街のシーンの update が呼ばれず街の時間が止まる（暗転のつなぎ fadeTransition.js とは別）。
 */
import { Engine, Scene } from 'oz';
import { LAYERS } from '../names.js';
import { RANKING_KEYS } from '../keymap.js';
import { rankingEntries } from '../rules/ranking.js';
import { drawRankingTable } from '../view/rankingView.js';

/** ランキング画面のシーン。状態は街の状態への参照だけ。 */
export class RankingScene extends Scene {
  /**
   * @param {import('../rules/town.js').Town} town 街の状態（読むだけ）
   */
  constructor(town) {
    super();
    this.town = town;
  }

  /**
   * ランキングを開閉するキーなら自分を外す。シーンの操作はここ（onKeyDown）の中だけで行う。
   * @param {string} code キーコード
   * @returns {void}
   */
  onKeyDown(code) {
    if (RANKING_KEYS.toggle.includes(code)) Engine.popScene();
  }

  /**
   * 街の状態から表の行を作り、ランキングの表を描く。状態は変えない。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @returns {void}
   */
  draw(ctx, layer) {
    if (layer !== LAYERS.main) return;
    const { ranking, people, player } = this.town;
    const byId = new Map(people.map((person) => [person.id, person]));
    const rows = rankingEntries(ranking).map((entry) => {
      const person = byId.get(entry.id);
      const isPlayer = entry.id === player.id;
      return {
        rank: entry.rank,
        name: isPlayer ? null : (person?.name ?? null),
        isPlayer,
        wins: entry.wins,
        losses: entry.losses,
        coins: person?.coins ?? 0,
      };
    });
    drawRankingTable(ctx, rows, RANKING_KEYS.toggle[0]);
  }
}
