/**
 * 責務: 街のシーン。ルールの街の状態を描き、キー入力を歩く向き・コイン・食べる・寝るの操作とランキング画面を積む操作に置き換え、
 * 街のルールを進め、戦闘へのつなぎ（ズーム）と、いない間の暗転（早回し）を呼ぶ。状態は街の状態への参照と描画の部品だけ。
 */
import { Engine, Scene } from 'oz';
import { SCREEN, VIEW } from '../tuning.js';
import { LAYERS } from '../names.js';
import { moveInput, DEBUG_KEYS, COIN_KEYS, LIVING_KEYS, RANKING_KEYS } from '../keymap.js';
import {
  createTown,
  stepTown,
  playerAct,
  playerPresentCoin,
  playerRefuseCoin,
  beginPlayerFight,
  endPlayerFight,
  advanceTownClockInFight,
} from '../rules/town.js';
import { markOf, askedBy } from '../rules/coinExchange.js';
import { rankOf, rankCount, rankingEntries } from '../rules/ranking.js';
import { streetFighters, streetFightPairs } from '../rules/streetFight.js';
import { isAway, placeStatus } from '../rules/living.js';
import { periodOf, clockReading } from '../rules/clock.js';
import { fastForwardWhileAway } from '../rules/fastForward.js';
import { randomSeed } from '../rules/rng.js';
import { cameraOrigin } from '../view/camera.js';
import { drawInDepthOrder } from '../view/depthOrder.js';
import { TownPainter } from '../view/townView.js';
import { PersonPainter } from '../view/personView.js';
import { brawlPose, BRAWL_POSE_KEYS } from '../view/brawlPose.js';
import { SkyPainter } from '../view/skyView.js';
import { CoinMarkPainter } from '../view/coinMarkView.js';
import { drawDayTint } from '../view/dayTint.js';
import { drawStreetFighter } from '../view/streetFightView.js';
import { drawNameplate } from '../view/nameplateView.js';
import { TopRankBanner } from '../view/topRankBanner.js';
import { RankArrows } from '../view/rankArrows.js';
import { drawRankBoard } from '../view/rankBoardView.js';
import { drawTownHud, drawRank, drawCoinAnswerHint, drawClock, drawPlaceHint } from '../view/townHud.js';
import { BattleScene } from './battleScene.js';
import { fadeToTown } from './fadeTransition.js';
import { createZoomLink, zoomToBattle, zoomToTown } from './zoomTransition.js';
import { AWAY_MESSAGES, blackoutWhileAway, darkAwayScene } from './awayBlackout.js';
import { RankingScene } from './rankingScene.js';
import { PoseGalleryScene } from './poseGalleryScene.js';

/** 画面の背景を塗る色（街の外・描き残しの下地）。 */
const BACKDROP_COLOR = '#000';

/**
 * 街のシーン。街の状態を読んで描き、キー入力を歩く向きとコイン・食べる・寝るの操作にして街を進め、戦闘へズームでつなぎ、プレイヤーがいない間の暗転（早回し）を呼ぶ。
 * また Enter でランキング画面を積む。
 */
export class TownScene extends Scene {
  /**
   * 街の状態と、街・人・頭上の印・1位の表示（TopRankBanner）・ランキングボードの矢印（RankArrows。始めの順位を渡すので始めは誰にも付かない）・空（SkyPainter。戦闘とズームの背景に使う。街の画面には描かない）の描画の部品を作る（焼き付けは Engine.start の後のここで作る）。
   * @returns {void}
   */
  init() {
    this.town = createTown({ seed: randomSeed() });
    this.townPainter = new TownPainter(this.town.map);
    this.personPainter = new PersonPainter(
      this.town.people.map((person) => person.look),
      ['idle', 'walk', ...BRAWL_POSE_KEYS],
    );
    this.coinMarkPainter = new CoinMarkPainter();
    this.skyPainter = new SkyPainter();
    this.topRankBanner = new TopRankBanner(this.playerRank());
    this.rankArrows = new RankArrows(rankingEntries(this.town.ranking));
  }

  /**
   * プレイヤーの今の順位（1 始まり）を読む。
   * @returns {number} 順位
   */
  playerRank() {
    return rankOf(this.town.ranking, this.town.player.id);
  }

  /**
   * 人の頭上の札（順位と名前）の材料を作る。順位は描くたびに ranking.js の rankOf で求める（持たない）。
   * @param {import('../rules/town.js').TownPerson} person 街の人（読むだけ）
   * @returns {import('../view/nameplateView.js').Nameplate} 札1枚分（順位・名前・プレイヤーか）
   */
  nameplateOf(person) {
    return {
      rank: rankOf(this.town.ranking, person.id),
      name: person.name,
      isPlayer: person === this.town.player,
    };
  }

  /**
   * 画面の左上のカメラの位置を、プレイヤーを追う形で求める（戻りのズームのカメラは、決着の後に書き戻したプレイヤーの位置から求めたこの値を渡す）（draw と戻りのズームが使う）。
   * @returns {{ x: number, y: number }} 街のドットでの画面の左上
   */
  cameraPosition() {
    const { map, player } = this.town;
    return cameraOrigin({
      targetX: player.x,
      targetY: player.y,
      viewW: VIEW.dotsW,
      viewH: VIEW.dotsH,
      worldW: map.widthDots,
      worldH: map.heightDots,
    });
  }

  /**
   * プレイヤーがいなければ（食べる・寝る・暗転のあと）、街を進めずに、いない間の暗転を積む
   * （真っ暗の間に fastForwardWhileAway を呼ぶ。食べる・寝るは onKeyDown でなくここで積む）。
   * いれば、押されている歩きのキーを歩く向きにして街を1ティック進め、二人がコインを出していたら
   * ズームのつなぎ（見せ方だけの状態）と戦闘のシーンを作って zoomToBattle に渡す。結果は街のルールに渡し、
   * プレイヤーがいなければ（HP が0）暗いまま渡す暗転（fadeToTown）で、いれば zoomToTown で街へ戻る。
   * 戻りのズームのカメラは、endPlayerFight が位置を書き戻した後のプレイヤーの位置から求める（cameraPosition）。
   * 街を進めた後に1位の表示の部品と矢印の部品へ今の順位を渡す。
   * 矢印の部品はここ（街のシーンが最前面の間）だけで進める。ランキング画面・ズーム・戦闘・勝敗を見せる間・暗転が上に積まれている間と、プレイヤーがいなくて暗転を積むティックは呼ばれないので、残り時間は減らず、再び進んだ最初のティックで積まれる前と後の順位の差が矢印になる。
   * 戦闘の画面の札（順位と名前）は、戦闘を始めたときの順位から作って渡す（戦闘の間は変わらない）。
   * 戦闘の間は、戦闘のシーンがティックごとに渡す経過時間で街の時刻だけを進める（住民は動かさない）。
   * 戦闘の背景の空と時間帯の色合いは、ズームのつなぎが描くたびにその時刻から求める（空の描き方 skyPainter を借りて渡す）。
   * 呼ぶ場所は update の中だけ（シーンの操作を含むため）。
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(dt) {
    if (isAway(this.town.player)) {
      blackoutWhileAway(this.awayView());
      return;
    }
    stepTown(this.town, moveInput((code) => Engine.isKeyDown(code)), dt);
    const fight = beginPlayerFight(this.town);
    this.topRankBanner.update(this.playerRank(), dt);
    this.rankArrows.update(rankingEntries(this.town.ranking), dt);
    if (fight !== null) {
      const link = createZoomLink({
        town: this.town,
        opponent: fight.opponent,
        stage: fight.setup.stage,
        camera: this.cameraPosition(),
        townPainter: this.townPainter,
        personPainter: this.personPainter,
        skyPainter: this.skyPainter,
      });
      zoomToBattle(
        link,
        new BattleScene({
          ...fight.setup,
          nameplates: [this.nameplateOf(this.town.player), this.nameplateOf(fight.opponent)],
          drawBackdrop: link.drawBackdrop,
          drawOverlay: link.drawOverlay,
          onTick: (dt) => advanceTownClockInFight(this.town, dt),
          onResult: (outcome) => {
            endPlayerFight(this.town, outcome);
            if (isAway(this.town.player)) fadeToTown(darkAwayScene(this.awayView()));
            else zoomToTown(link, outcome, this.cameraPosition());
          },
        }),
      );
    }
  }

  /**
   * ランキングボードの行の材料を作る。順位は ranking.js の rankingEntries、組は streetFight.js の streetFightPairs、矢印は rankArrows の arrowOf で読む（ここで数え直さない）。
   * いない人も今の順位で並ぶ（印は付かない）。
   * @returns {import('../view/rankBoardView.js').RankBoardRow[]} 1位から順の行
   */
  rankBoardRows() {
    const { ranking, people, player } = this.town;
    const byId = new Map(people.map((person) => [person.id, person]));
    const pairOf = new Map();
    streetFightPairs(this.town).forEach(([a, b], i) => {
      pairOf.set(a, i);
      pairOf.set(b, i);
    });
    return rankingEntries(ranking).map((entry) => {
      const person = byId.get(entry.id);
      return {
        rank: entry.rank,
        name: person === undefined ? '' : person.name,
        isPlayer: entry.id === player.id,
        fightMark: pairOf.has(entry.id) ? pairOf.get(entry.id) : null,
        arrow: this.rankArrows.arrowOf(entry.id),
      };
    });
  }

  /**
   * いない間の暗転の設定（一言と、真っ暗の間に呼ぶ早回し）を作る。プレイヤーがいるときに呼んではならない。
   * @returns {{ message: string, onDark: function(): void }} 暗転の口に渡す設定
   */
  awayView() {
    return {
      message: AWAY_MESSAGES[this.town.player.away.reason],
      onDark: () => {
        fastForwardWhileAway(this.town);
      },
    };
  }

  /**
   * Z（食べる・寝る・受ける・コインを見せる）は playerAct、X・C は見せる、V は断るの操作を街のルールに渡す
   * （押した瞬間を取りこぼさないためここで受ける。Z は見せるのキーにも含まれるので先に見る）。
   * 食べる・寝るでプレイヤーがいなくなっても、暗転は積まず次の update の先頭で積む。
   * Enter（RANKING_KEYS.toggle）はプレイヤーがいるときだけランキング画面を積む（街のシーンが最前面のときだけここに届く。
   * 食べる・寝るでいなくなった直後は開かない）。閉じるのはランキング画面側。
   * 開発モードのときだけ、一覧のキーで人の絵の一覧のシーンを積む。
   * @param {string} code KeyboardEvent.code
   * @returns {void}
   */
  onKeyDown(code) {
    if (LIVING_KEYS.act.includes(code)) playerAct(this.town);
    else if (COIN_KEYS.present.includes(code)) playerPresentCoin(this.town);
    else if (COIN_KEYS.refuse.includes(code)) playerRefuseCoin(this.town);
    else if (RANKING_KEYS.toggle.includes(code) && !isAway(this.town.player)) {
      Engine.pushScene(new RankingScene(this.town));
    }
    if (Engine.debug && code === DEBUG_KEYS.poseGallery) Engine.pushScene(new PoseGalleryScene());
  }

  /**
   * 主レイヤーに、床 → 立て看板（足元の y の順。いない人は除く。街の上で戦っている人は、streetFighters の試合の経過時間 nowMs と組の中の添字 side から brawlPose で選んだ殴り合う絵を描く）→ 屋根 → 頭上の印（街の上で戦っている人はコインの代わりに HP バーと火花）→ 時間帯の色合い →
   * 頭上の順位と名前（いない人を除く全員。街の上で戦っている二人も。時間帯の色合いの後なので夜も暗くならない）→
   * 表示（HP・順位・時刻）→ ランキングボード（時間帯の色合いの後なので夜も暗くならない）→ 案内（コインを見せられていれば受ける／断る、そうでなく入口にいれば入口の案内）→ 1位の表示の順で描く。状態は変えない。
   * 戦闘・ズームの間は、上に積まれたシーンが全面を描くので、ここで描いた札とボードは見えない。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @returns {void}
   */
  draw(ctx, layer) {
    if (layer !== LAYERS.main) return;
    const { player } = this.town;
    const people = this.town.people.filter((person) => !isAway(person));
    const period = periodOf(this.town.clock);
    ctx.fillStyle = BACKDROP_COLOR;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    const cam = this.cameraPosition();
    this.townPainter.drawFloor(ctx, cam);
    const fighting = new Map(streetFighters(this.town).map((entry) => [entry.person, entry]));
    const personBillboards = people.map((person) => {
      const entry = fighting.get(person);
      const pose = entry === undefined ? undefined : brawlPose(entry.nowMs, entry.side);
      return {
        footY: person.y,
        x: person.x,
        draw: (c, camera) => this.personPainter.drawPerson(c, person, camera, person === player, pose),
      };
    });
    drawInDepthOrder(ctx, [...this.townPainter.billboards, ...personBillboards], cam);
    this.townPainter.drawRoofs(ctx, cam);
    for (const person of people) {
      const entry = fighting.get(person);
      if (entry !== undefined) {
        drawStreetFighter(ctx, person, entry.fighter, entry.nowMs, cam);
        continue;
      }
      const mark = markOf(this.town.exchange, person);
      if (mark === 'coin') this.coinMarkPainter.drawCoin(ctx, person, cam);
      else if (mark === 'refuse') this.coinMarkPainter.drawRefuse(ctx, person, cam);
    }
    drawDayTint(ctx, period);
    for (const person of people) drawNameplate(ctx, person, this.nameplateOf(person), cam);
    drawTownHud(ctx, player);
    drawRank(ctx, this.playerRank(), rankCount(this.town.ranking));
    drawClock(ctx, clockReading(this.town.clock), period);
    drawRankBoard(ctx, this.rankBoardRows());
    if (askedBy(this.town.exchange, player) !== null) {
      drawCoinAnswerHint(ctx);
    } else {
      const place = placeStatus(this.town, player);
      if (place !== null) drawPlaceHint(ctx, place.place, place.status);
    }
    this.topRankBanner.draw(ctx);
  }

  /**
   * 描画の部品（街・人・頭上の印・空）の焼き付けを手放す。
   * @returns {void}
   */
  destroy() {
    this.skyPainter.dispose();
    this.coinMarkPainter.dispose();
    this.personPainter.dispose();
    this.townPainter.dispose();
  }
}
