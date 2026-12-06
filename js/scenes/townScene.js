/**
 * 責務: 街のシーン。ルールの街の状態を描き、キー入力を歩く向きとコインの操作に置き換えて進め、
 * 二人がコインを出したら戦闘へのつなぎを呼ぶ。状態は街の状態への参照と描画の部品だけ。
 */
import { Engine, Scene } from 'oz';
import { SCREEN, VIEW } from '../tuning.js';
import { LAYERS } from '../names.js';
import { moveInput, DEBUG_KEYS, COIN_KEYS } from '../keymap.js';
import {
  createTown,
  stepTown,
  playerPresentCoin,
  playerRefuseCoin,
  beginPlayerFight,
  endPlayerFight,
} from '../rules/town.js';
import { markOf, askedBy } from '../rules/coinExchange.js';
import { randomSeed } from '../rules/rng.js';
import { cameraOrigin } from '../view/camera.js';
import { drawInDepthOrder } from '../view/depthOrder.js';
import { TownPainter } from '../view/townView.js';
import { PersonPainter } from '../view/personView.js';
import { CoinMarkPainter } from '../view/coinMarkView.js';
import { drawTownHud, drawCoinAnswerHint } from '../view/townHud.js';
import { BattleScene } from './battleScene.js';
import { transitionToBattle, transitionToTown } from './fadeTransition.js';
import { PoseGalleryScene } from './poseGalleryScene.js';

/** 画面の背景を塗る色（街の外・描き残しの下地）。 */
const BACKDROP_COLOR = '#000';

/** 街のシーン。街の状態を読んで描き、キー入力を歩く向き・コインの操作にして街を進め、戦闘へつなぐ。 */
export class TownScene extends Scene {
  /**
   * 街の状態と、街・人・頭上の印の描画の部品を作る（焼き付けは Engine.start の後のここで作る）。
   * @returns {void}
   */
  init() {
    this.town = createTown({ seed: randomSeed() });
    this.townPainter = new TownPainter(this.town.map);
    this.personPainter = new PersonPainter(
      this.town.people.map((person) => person.look),
      ['idle', 'walk'],
    );
    this.coinMarkPainter = new CoinMarkPainter();
  }

  /**
   * 押されている歩きのキーを歩く向きにして街を1ティック進め、二人がコインを出していたら
   * 戦闘のシーンを作って暗転のつなぎに渡す。結果は街のルールに渡してから街へ戻るつなぎを呼ぶ。
   * 呼ぶ場所は update の中だけ（シーンの操作を含むため）。
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(dt) {
    stepTown(this.town, moveInput((code) => Engine.isKeyDown(code)), dt);
    const fight = beginPlayerFight(this.town);
    if (fight !== null) {
      transitionToBattle(
        new BattleScene({
          ...fight.setup,
          onResult: (outcome) => {
            endPlayerFight(this.town, outcome);
            transitionToTown();
          },
        }),
      );
    }
  }

  /**
   * コインのキーなら見せる・受ける／断るの操作を街のルールに渡す（押した瞬間を取りこぼさないためここで受ける）。
   * 開発モードのときだけ、一覧のキーで人の絵の一覧のシーンを積む。
   * @param {string} code KeyboardEvent.code
   * @returns {void}
   */
  onKeyDown(code) {
    if (COIN_KEYS.present.includes(code)) playerPresentCoin(this.town);
    else if (COIN_KEYS.refuse.includes(code)) playerRefuseCoin(this.town);
    if (Engine.debug && code === DEBUG_KEYS.poseGallery) Engine.pushScene(new PoseGalleryScene());
  }

  /**
   * 主レイヤーに、床 → 立て看板（足元の y の順）→ 屋根 → 頭上の印 → 表示 → 答える案内の順で描く。状態は変えない。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @returns {void}
   */
  draw(ctx, layer) {
    if (layer !== LAYERS.main) return;
    const { map, player, people } = this.town;
    ctx.fillStyle = BACKDROP_COLOR;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    const cam = cameraOrigin({
      targetX: player.x,
      targetY: player.y,
      viewW: VIEW.dotsW,
      viewH: VIEW.dotsH,
      worldW: map.widthDots,
      worldH: map.heightDots,
    });
    this.townPainter.drawFloor(ctx, cam);
    const personBillboards = people.map((person) => ({
      footY: person.y,
      x: person.x,
      draw: (c, camera) => this.personPainter.drawPerson(c, person, camera, person === player),
    }));
    drawInDepthOrder(ctx, [...this.townPainter.billboards, ...personBillboards], cam);
    this.townPainter.drawRoofs(ctx, cam);
    for (const person of people) {
      const mark = markOf(this.town.exchange, person);
      if (mark === 'coin') this.coinMarkPainter.drawCoin(ctx, person, cam);
      else if (mark === 'refuse') this.coinMarkPainter.drawRefuse(ctx, person, cam);
    }
    drawTownHud(ctx, player);
    if (askedBy(this.town.exchange, player) !== null) drawCoinAnswerHint(ctx);
  }

  /**
   * 描画の部品の焼き付けを手放す。
   * @returns {void}
   */
  destroy() {
    this.coinMarkPainter.dispose();
    this.personPainter.dispose();
    this.townPainter.dispose();
  }
}
