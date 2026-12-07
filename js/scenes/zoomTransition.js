/**
 * 責務: 街と戦闘のつなぎ（ズーム）。つなぎの見せ方だけの状態の作成と、街 → 戦闘・戦闘 → 街の2つの口と、そのシーンを持つ。
 * 二人の並び直した位置・向きは townStage.js の口（stageToTown・townFacingAt）で求め、つぶす中心は stage.townOrigin をそのまま読む（ここで数え直さない）。
 * プレイヤーが暗転したときの暗転は fadeTransition.js。
 */
import { Engine, Scene } from 'oz';
import { TRANSITION } from '../tuning.js';
import { LAYERS } from '../names.js';
import { isAway } from '../rules/living.js';
import { periodOf } from '../rules/clock.js';
import { skyReading } from '../rules/daySky.js';
import { stageToTown, townFacingAt } from '../rules/townStage.js';
import { lerpLineUp, zoomTimeline, zoomFrame, farEdgeScreenY } from '../view/zoomProjection.js';
import { drawZoomedTown } from '../view/zoomView.js';
import { drawDayTint } from '../view/dayTint.js';

/**
 * ズームのつなぎ（見せ方だけの状態）。ルールの状態は書き換えず、舞台・二人の位置・向き・見た目の写し、街の人の状態への参照（others。読むだけ）、借りた描画の部品を持つ。
 * 借りた描画の部品（townPainter・personPainter・skyPainter）は街のシーンが持ち、つなぎは手放さない。街のシーンがスタックに残っている間だけ使う。
 * つなぎと戦闘の間、街の人は止まっているので others は作るときに1回だけ求める。時間帯の色合いと空は描くたびに clock から求める（戦闘の間に街の時刻が進むと、その場で変わる。ズームと決着を見せる間は時刻が進まないので変わらない）。
 * @typedef {object} ZoomLink
 * @property {import('../view/townView.js').TownPainter} townPainter 街の描き方（街のシーンのもの）
 * @property {import('../view/personView.js').PersonPainter} personPainter 人の描き方（街のシーンのもの）
 * @property {{ x: number, y: number }} camera つなぎを始めたときの街の画面のカメラの位置（街のドット）
 * @property {import('../view/zoomProjection.js').LineUp} start 二人の並び直す前の位置の写し
 * @property {import('../rules/battleStage.js').BattleStage} stage 戦闘の舞台（beginPlayerFight が返した setup.stage。townOrigin は null でない）
 * @property {import('../view/zoomProjection.js').LineUp} lineUp 並び直した位置（街のドット。stageToTown(stage, stage.startXs[i])）
 * @property {{ player: string, opponent: string }} facings 二人の向き（'left' か 'right'。townFacingAt(stage, i)。入るときも戻るときも同じ）
 * @property {{ x: number, y: number }} player 街のプレイヤーへの参照（読むだけ。戻るときに書き戻した後の位置を写す）
 * @property {{ x: number, y: number }} opponent 街の相手への参照（読むだけ。同上）
 * @property {{ player: number, opponent: number }} looks 二人の見た目の番号の写し
 * @property {{ x: number, y: number, facing: string, moving: boolean, walked: number, look: number }[]} others 二人と、いない人を除いた人。街の人の状態への参照（読むだけ。つなぎの間は街が止まっている。作るときに1回だけ求める）
 * @property {{ ms: number }} clock 街の時刻への参照（読むだけ。差し替えられず ms だけが進む。空と時間帯の色合いを描くたびにここから求める）
 * @property {import('../view/skyView.js').SkyPainter} skyPainter 空の描き方（街のシーンのもの）
 * @property {number} skyHorizonY 空の絵の地平（論理座標のピクセル。farEdgeScreenY(endFrame)。作るときに1回だけ求める。入る・戻るのどちらでも同じ）
 * @property {function(CanvasRenderingContext2D, number): void} drawSky 空を描く（第2引数は描く下端 untilY。描くたびにいまの時刻から空を求める）
 * @property {import('../view/zoomProjection.js').ZoomFrame} endFrame ズームの終わり（t = 1）の1コマ
 * @property {function(CanvasRenderingContext2D): void} drawBackdrop 戦闘の背景（ズームの終わりの1コマを二人を除いて、描くたびにいまの時刻の空で描く）
 * @property {function(CanvasRenderingContext2D): void} drawOverlay 戦闘の二人の後に重ねるもの（描くたびにいまの時刻から求めた時間帯の色合い）
 */

/**
 * ズームのつなぎを作る。街のルールの状態は読むだけで書き換えない（二人の位置・見た目は写し、others は1回だけ求める）。
 * 呼ぶのは、街のシーンが戦闘へつなぐとき（二人がコインを出した瞬間）。
 * @param {object} args 作るための値
 * @param {object} args.town 街の状態（player・people・clock を読む）
 * @param {object} args.opponent 相手の人の状態（beginPlayerFight が返したもの）
 * @param {import('../rules/battleStage.js').BattleStage} args.stage 戦闘の舞台（beginPlayerFight が返した setup.stage。並び直した位置・向き・つぶす中心はここから読む）
 * @param {{ x: number, y: number }} args.camera いまの街の画面のカメラの位置
 * @param {import('../view/townView.js').TownPainter} args.townPainter 街のシーンの街の描き方
 * @param {import('../view/personView.js').PersonPainter} args.personPainter 街のシーンの人の描き方
 * @param {import('../view/skyView.js').SkyPainter} args.skyPainter 街のシーンの空の描き方
 * @returns {ZoomLink} ズームのつなぎ
 */
export function createZoomLink({ town, opponent, stage, camera, townPainter, personPainter, skyPainter }) {
  const { player } = town;
  const start = {
    player: { x: player.x, y: player.y },
    opponent: { x: opponent.x, y: opponent.y },
  };
  const lineUp = {
    player: stageToTown(stage, stage.startXs[0]),
    opponent: stageToTown(stage, stage.startXs[1]),
  };
  const facings = { player: townFacingAt(stage, 0), opponent: townFacingAt(stage, 1) };
  const others = town.people.filter((person) => person !== player && person !== opponent && !isAway(person));
  const { clock } = town;
  const endFrame = zoomFrame({ camera, origin: stage.townOrigin, t: 1 });
  const skyHorizonY = farEdgeScreenY(endFrame);
  const drawSky = (ctx, untilY) => {
    skyPainter.draw(ctx, skyReading(clock), { horizonY: skyHorizonY, untilY });
  };
  return {
    townPainter,
    personPainter,
    camera: { x: camera.x, y: camera.y },
    stage,
    start,
    lineUp,
    facings,
    player,
    opponent,
    looks: { player: player.look, opponent: opponent.look },
    others,
    clock,
    skyPainter,
    skyHorizonY,
    drawSky,
    endFrame,
    drawBackdrop: (ctx) => {
      drawZoomedTown(ctx, { frame: endFrame, townPainter, personPainter, people: others, pair: [], drawSky });
    },
    drawOverlay: (ctx) => {
      drawDayTint(ctx, periodOf(clock));
    },
  };
}

/**
 * ズームのシーン。見せ方の状態は経過時間 elapsedMs だけ（ほかは作るときに渡す link・direction・next）。
 * 'in' は並び直し → ズーム、'out' はズームだけ（戻る二人の位置は、戦闘の終わりの位置から書き戻した後の街の位置へ、ズームの進み具合で補間する）。
 * シーンの操作（popScene・pushScene）は update の中だけで呼び、draw・init・destroy では呼ばない。
 */
class ZoomScene extends Scene {
  /**
   * @param {object} options 設定
   * @param {ZoomLink} options.link ズームのつなぎ
   * @param {'in'|'out'} options.direction 入る（in）か戻る（out）か
   * @param {Scene|null} [options.next=null] 終わったときに積むシーン（入るときの戦闘。戻るときは無し）
   * @param {?{ camera: { x: number, y: number }, from: import('../view/zoomProjection.js').LineUp, to: import('../view/zoomProjection.js').LineUp }} [options.back=null]
   *   戻るときの値。camera は書き戻した後のプレイヤーから求めたカメラ、from は戦闘の終わりの位置（ズーム 1）、to は書き戻した後の街の位置（ズーム 0）。入るときは無し
   */
  constructor({ link, direction, next = null, back = null }) {
    super();
    this.link = link;
    this.direction = direction;
    this.next = next;
    this.back = back;
    this.elapsedMs = 0;
  }

  /**
   * 時間を進め、終わったら自分を外す（next があれば積む）。
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(dt) {
    this.elapsedMs += dt;
    if (!zoomTimeline(this.elapsedMs, this.direction).done) return;
    Engine.popScene();
    if (this.next !== null) Engine.pushScene(this.next);
  }

  /**
   * 経過時間から並び直しの位置とズームの値を求め、ズームの1コマ（地図の奥の端より上は、描くたびにいまの時刻から求めた空）→ 時間帯の色合い（描くたびに periodOf(link.clock)）の順に描く。主レイヤーだけに描き、状態は変えない。
   * 入るとき：並び直しの間（0 < lineUp < 1）は二人を歩きのコマで描き、つぶす中心は舞台の townOrigin。
   * 戻るとき：二人は戦闘の終わりの位置から書き戻した後の街の位置へズームの進み具合で補間し（moving は偽）、カメラは back.camera。
   * 向きはどちらも link.facings（舞台の向き）。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @returns {void}
   */
  draw(ctx, layer) {
    if (layer !== LAYERS.main) return;
    const { link } = this;
    const { lineUp, zoom } = zoomTimeline(this.elapsedMs, this.direction);
    const { back } = this;
    const placed = back === null ? lerpLineUp(link.start, link.lineUp, lineUp) : lerpLineUp(back.to, back.from, zoom);
    const moving = back === null && lineUp > 0 && lineUp < 1;
    const frame = zoomFrame({
      camera: back === null ? link.camera : back.camera,
      origin: link.stage.townOrigin,
      t: zoom,
    });
    drawZoomedTown(ctx, {
      frame,
      townPainter: link.townPainter,
      personPainter: link.personPainter,
      people: link.others,
      pair: [
        {
          person: { ...placed.player, facing: link.facings.player, moving, look: link.looks.player },
          isPlayer: true,
        },
        {
          person: { ...placed.opponent, facing: link.facings.opponent, moving, look: link.looks.opponent },
          isPlayer: false,
        },
      ],
      drawSky: link.drawSky,
    });
    drawDayTint(ctx, periodOf(link.clock));
  }
}

/**
 * 勝敗を見せる間のシーン。何も描かず（下の戦闘の勝敗の表示が見える）、TRANSITION.resultHoldMs たったら
 * 自分と戦闘を外して戻りのズームのシーンを積む。見せ方の状態は elapsedMs だけ（戻りのズームに渡す back は作るときに受け取る）。
 * シーンの操作は update の中だけで呼び、draw・init・destroy では呼ばない。
 */
class ResultHoldScene extends Scene {
  /**
   * @param {object} options 設定
   * @param {ZoomLink} options.link ズームのつなぎ
   * @param {NonNullable<ZoomScene['back']>} options.back 戻りのズームに渡す値（ZoomScene の back と同じ）
   */
  constructor({ link, back }) {
    super();
    this.link = link;
    this.back = back;
    this.elapsedMs = 0;
  }

  /**
   * 時間を進め、勝敗を見せる時間がたったら、自分 → 戦闘の順に外して戻りのズームのシーンを積む。
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(dt) {
    this.elapsedMs += dt;
    if (this.elapsedMs < TRANSITION.resultHoldMs) return;
    Engine.popScene();
    Engine.popScene();
    Engine.pushScene(new ZoomScene({ link: this.link, direction: 'out', back: this.back }));
  }

  /**
   * 何も描かない。
   * @returns {void}
   */
  draw() {}
}

/**
 * 口「街 → 戦闘」：並び直し → ズームを見せ、終わったら戦闘のシーンを積む。
 * 呼んでよい場所：最前面のシーン（街）の update・onKeyDown の中。呼ぶときのスタックは `[街]`（街が最前面）。
 * スタックの動き：`[街]` → `[街, ズーム(入る)]` → `[街, 戦闘]`。
 * @param {ZoomLink} link createZoomLink で作ったズームのつなぎ
 * @param {Scene} battleScene 積む戦闘のシーン（積むたびに新しいインスタンスを渡す）
 * @returns {void}
 */
export function zoomToBattle(link, battleScene) {
  Engine.pushScene(new ZoomScene({ link, direction: 'in', next: battleScene }));
}

/**
 * 口「戦闘 → 街」：勝敗を見せる間をおき、戦闘を外して、戻りのズームで街へ戻る（逆の並び直しはしない）。
 * 戻りのズームの間、二人の位置は戦闘の終わりの位置（stageToTown(stage, outcome.fighters[i].x)）から書き戻した後の街の位置（link.player・link.opponent）へ、
 * ズームの進み具合で直線に補間する。つぶす中心は舞台の townOrigin、カメラは渡された camera。
 * 呼ぶのは書き戻しの後（endPlayerFight の後）。link.player・link.opponent とカメラが書き戻した後の位置になっているため。
 * 呼んでよい場所：最前面のシーン（戦闘）の update・onKeyDown の中（BattleScene の onResult の中）。呼ぶときのスタックは `[街, 戦闘]`（戦闘が最前面）。
 * スタックの動き：`[街, 戦闘]` → `[街, 戦闘, 勝敗を見せる間]` → `[街, ズーム(戻る)]` → `[街]`。
 * @param {ZoomLink} link createZoomLink で作ったズームのつなぎ（入るときと同じもの）
 * @param {import('../rules/battle.js').BattleOutcome} outcome 戦闘の結果（fighters[i].x は戦闘の終わりの足元の x。0 がプレイヤー）
 * @param {{ x: number, y: number }} camera 書き戻した後のプレイヤーの位置から求めた街の画面のカメラの位置
 * @returns {void}
 */
export function zoomToTown(link, outcome, camera) {
  const back = {
    camera: { x: camera.x, y: camera.y },
    from: {
      player: stageToTown(link.stage, outcome.fighters[0].x),
      opponent: stageToTown(link.stage, outcome.fighters[1].x),
    },
    to: {
      player: { x: link.player.x, y: link.player.y },
      opponent: { x: link.opponent.x, y: link.opponent.y },
    },
  };
  Engine.pushScene(new ResultHoldScene({ link, back }));
}
