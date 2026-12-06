/**
 * 責務: 調整用の数値（画面の大きさ・文字の大きさなど、遊びながら変える値）の置き場。
 * 調整用の数値はここだけに書く。何も import しない。
 */
/*
 * 【攻撃（Z・X・C のような種類）を1つ足すときの書き足す所】
 *  - js/tuning.js の ATTACKS（攻撃の表）と、NPC_STYLE.weights の鍵。
 *  - js/rules/fighter.js の ATTACK_PRIORITY（重い順の並び）。
 *  - js/keymap.js の BATTLE_KEYS（キー）。
 *  - js/view/fighterView.js の出の絵の表。
 *  - js/rules/npcFighting.js の癖の重み。
 */

/**
 * 画面の論理解像度（ピクセル）。Engine.start の width・height に渡す。
 * @type {{ width: number, height: number }}
 */
export const SCREEN = Object.freeze({
  /** 論理解像度の幅。 */
  width: 960,
  /** 論理解像度の高さ。 */
  height: 540,
});

/**
 * ドット絵の拡大の数値。
 * @type {{ scale: number }}
 */
export const PIXEL = Object.freeze({
  /** 1ドットを論理解像度の何ピクセルで描くか。 */
  scale: 2,
});

/**
 * 画面1枚に映る街のドット数。VIEW × PIXEL.scale = SCREEN（480×2 = 960、270×2 = 540）になる値で書く。
 * @type {{ dotsW: number, dotsH: number }}
 */
export const VIEW = Object.freeze({
  /** 画面1枚の横のドット数。 */
  dotsW: 480,
  /** 画面1枚の縦のドット数。 */
  dotsH: 270,
});

/**
 * 街の地図の数値。
 * @type {{ tileDots: number }}
 */
export const TOWN = Object.freeze({
  /** 地図の1マスの一辺（ドット）。 */
  tileDots: 16,
});

/**
 * 人（プレイヤー・NPC）の足元の数値と、プレイヤーの歩く速さ。
 * @type {{ footHalfWidth: number, footHeight: number, walkSpeed: number }}
 */
export const PERSON = Object.freeze({
  /** 足元の四角の横幅の半分（ドット）。足元の点から左右にこれだけ広がる。 */
  footHalfWidth: 5,
  /** 足元の四角の高さ（ドット）。足元の点から上にこれだけ広がる。 */
  footHeight: 4,
  /** プレイヤーの歩く速さ（ドット／秒）。 */
  walkSpeed: 72,
});

/**
 * 人の絵の見せ方の数値。
 * @type {{ stepDots: number }}
 */
export const PERSON_VIEW = Object.freeze({
  /** 歩きの絵のコマを切り替える歩いた距離（ドット）。この距離を歩くごとに足を開いた形と閉じた形が入れ替わる。 */
  stepDots: 6,
});

/**
 * NPC の人数・歩く速さと、うろつきの数値。
 * @type {{ count: number, walkSpeed: number, restMinMs: number, restMaxMs: number, arriveDots: number, stuckMs: number, maxWalkMs: number, pickTries: number, lineCheckDots: number }}
 */
export const NPC = Object.freeze({
  /** NPC の人数。 */
  count: 20,
  /** NPC の歩く速さ（ドット／秒）。 */
  walkSpeed: 40,
  /** 行き先に着いて止まる時間の最小（ミリ秒）。 */
  restMinMs: 800,
  /** 行き先に着いて止まる時間の最大（ミリ秒）。 */
  restMaxMs: 3000,
  /** 行き先に着いたと見なす距離（ドット。軸ごとの差がこれ以内）。 */
  arriveDots: 2,
  /** 歩きが止められ続けたらあきらめて行き先を選び直すまでの時間（ミリ秒）。 */
  stuckMs: 500,
  /** 1つの行き先に向かって歩き続ける時間の上限（ミリ秒）。超えたら選び直す。 */
  maxWalkMs: 8000,
  /** 行き先を選ぶとき、まっすぐ歩いて通れるものが見つかるまで引き直す回数の上限。 */
  pickTries: 8,
  /** まっすぐ歩いて通れるかを確かめるときの、線の上の確かめる間隔（ドット）。 */
  lineCheckDots: 4,
});

/**
 * 開発モードの人の絵の一覧の並べ方の数値（画面のドット座標。文字の大きさだけ論理座標のピクセル）。
 * 横は動きの9コマ（歩きは2コマ）を colSpacing ごとに並べ、縦は見た目の番号ごとに右向き・左向きの2行を rowSpacing ごとに並べる。
 * 縦に収まる条件：firstFootY + rowSpacing × (looks × 2 − 1) ≤ VIEW.dotsH（looks を 4 にすると最後の行の足元が 298 ドットになり画面の外に出る）。
 * @type {{ looks: number, colSpacing: number, rowSpacing: number, marginLeft: number, firstFootY: number, labelY: number, textSize: number }}
 */
export const GALLERY = Object.freeze({
  /** 並べる見た目の番号の数（番号 0 から 数えて この数だけ並べる）。 */
  looks: 3,
  /** 動きの列の間隔（ドット）。 */
  colSpacing: 48,
  /** 行の間隔（ドット）。人の絵の高さ（32）より少し広くする。 */
  rowSpacing: 34,
  /** 左端の余白（ドット）。 */
  marginLeft: 24,
  /** 最初の行の足元の y（ドット）。 */
  firstFootY: 60,
  /** 動きの名前を描く y（ドット。文字の下端の基準）。 */
  labelY: 24,
  /** 動きの名前の文字の大きさ（論理座標のピクセル）。 */
  textSize: 14,
});

/**
 * 戦闘全体の数値。
 * @type {{ timeLimitMs: number, staminaRegenPerSec: number, guardRegenRatio: number, windedMs: number, windedRecoverRatio: number, flinchMs: readonly number[], minDamage: number, simStepMs: number }}
 */
export const BATTLE = Object.freeze({
  /** 1試合の制限時間（ミリ秒）。 */
  timeLimitMs: 60000,
  /** 何も押していない待機中のスタミナの回復（1秒あたり）。 */
  staminaRegenPerSec: 25,
  /** ガード中のスタミナの回復の割合（staminaRegenPerSec に掛ける。1/4）。 */
  guardRegenRatio: 0.25,
  /** 息切れの長さ（ミリ秒）。 */
  windedMs: 1800,
  /** 息切れが終わったときに戻すスタミナの割合（最大スタミナ × この値）。 */
  windedRecoverRatio: 0.4,
  /** 怯みの強さごとの怯みの長さ（ミリ秒）。添字が ATTACKS の flinchLevel（0 は怯まない）。 */
  flinchMs: Object.freeze([0, 350, 700]),
  /** 攻撃力を掛けて丸めたダメージの下限。 */
  minDamage: 1,
  /** 描画なしの早回しの1刻み（ミリ秒）。 */
  simStepMs: 10,
});

/**
 * 連打バトルのパンチ（攻撃は1種類）の数値。値は初期値で、次のサブフェイズで調整する。
 * 値を変えるときは次の関係を守る。
 *  - 0 < fastestMs < slowestMs（速く連打するほど早く当たるが、fastestMs より早くはならず、遅くとも slowestMs で当たる）。
 *  - pressGain > 0（連打すると振りかぶりが進む）。
 *  - pressCost > 0（速く連打するほど、同じダメージに使うスタミナが多くなる）。
 *  - BATTLE.flinchMs < recoveryMs + fastestMs（のけぞりが明けてから、相手の次のパンチが当たる前にガードが間に合う。初期値で 300 < 150 + 250）。
 * @type {{ slowestMs: number, fastestMs: number, pressGain: number, recoveryMs: number, damage: number, baseCost: number, pressCost: number }}
 */
export const PUNCH = Object.freeze({
  /** 押し始めの1回だけのときの振りかぶりの長さ（ミリ秒。一番遅いパンチ）。 */
  slowestMs: 1000,
  /** 振りかぶりの長さの下限（ミリ秒。一番速いパンチ）。 */
  fastestMs: 250,
  /** 振りかぶりの間に1回押すごとに進む割合（振りかぶり全体を 1 とする）。 */
  pressGain: 0.4,
  /** 当たる瞬間の後の戻りの長さ（ミリ秒）。 */
  recoveryMs: 150,
  /** HPダメージ（攻撃力を掛ける前）。速さによらず同じ。 */
  damage: 5,
  /** 1発の最低限のスタミナ（振りかぶりの始まりに払う）。 */
  baseCost: 3,
  /** 振りかぶりの間に1回押すごとのスタミナ。 */
  pressCost: 2,
});

/**
 * 開発モード（?debug）のオート連打の数値。キーを押しっぱなしにすると決まった速さで連打したことになる。開発モードのときだけ使う。
 * perSec の鍵は js/keymap.js の BATTLE_KEYS の z・x・c と同じ。
 * @type {{ perSec: { z: number, x: number, c: number } }}
 */
export const DEV_MASH = Object.freeze({
  /** キーごとのオート連打の秒間の回数。z が一番速く、x、c の順に遅い。 */
  perSec: Object.freeze({
    /** Z の秒間の回数。 */
    z: 8,
    /** X の秒間の回数。 */
    x: 5,
    /** C の秒間の回数。 */
    c: 3,
  }),
});

/**
 * 攻撃の表。鍵は攻撃の名前（'z'・'x'・'c'）。
 *
 * 値を変えるときは、読み合い（ガードにZ、Zの連打にXかC、Xの連打にC、ガードからの反撃）が成り立つ次の大小関係を守る。
 *  - 出の速さ: z.startupMs < x.startupMs < c.startupMs。
 *  - ガードにZ: z.guardStaminaDamage > z.cost（ガードし続ける側が先に尽きる）。
 *  - Zの連打にXかC: z.flinchLevel = 0（Z では止まらない）、x.flinchLevel ≥ 1（当てると相手の出が止まる）。
 *  - Xの連打にC: x.flinchLevel ≤ c.armorLevel < c.flinchLevel、かつ c.startupMs が「X の出＋戻り＋次の X の出」より短い（550 < 250 + 250 + 250）。
 *  - ガードから反撃: x.recoveryMs + x.guardedStunMs > z.startupMs、c.recoveryMs + c.guardedStunMs > z.startupMs（初期値では 450 > 250、900 > 250）。
 *  - ガードへのスタミナの減り: z > x、x.guardStaminaDamage < x.cost、c はほとんど減らない。
 *
 * 各項目の意味は 'z' の項目の注釈のとおり（x・c も同じ）。
 * @type {{ z: Attack, x: Attack, c: Attack }}
 */
export const ATTACKS = Object.freeze({
  /** 速い攻撃。怯ませない。 */
  z: Object.freeze({
    /** 出の時間（ミリ秒）。この間に相手に止められうる。 */
    startupMs: 100,
    /** 当たる瞬間の後の戻りの時間（ミリ秒）。 */
    recoveryMs: 150,
    /** HPダメージ（攻撃力を掛ける前）。 */
    damage: 4,
    /** ガードした側のスタミナの減り（攻撃力は掛けない）。 */
    guardStaminaDamage: 14,
    /** 出すときの自分のスタミナの消費。 */
    cost: 4,
    /** 当てた相手の怯みの強さ（0 怯まない・1 軽い・2 強い）。 */
    flinchLevel: 0,
    /** 出の間に受けても止まらない怯みの強さの上限。 */
    armorLevel: 0,
    /** ガードされたとき、戻りの時間に足される硬直（ミリ秒）。 */
    guardedStunMs: 0,
  }),
  /** 中くらいの攻撃。当てると相手を軽く怯ませる。 */
  x: Object.freeze({
    /** 出の時間（ミリ秒）。 */
    startupMs: 250,
    /** 戻りの時間（ミリ秒）。 */
    recoveryMs: 250,
    /** HPダメージ（攻撃力を掛ける前）。 */
    damage: 9,
    /** ガードした側のスタミナの減り。 */
    guardStaminaDamage: 6,
    /** 出すときの自分のスタミナの消費。 */
    cost: 10,
    /** 当てた相手の怯みの強さ。 */
    flinchLevel: 1,
    /** 出の間に受けても止まらない怯みの強さの上限。 */
    armorLevel: 0,
    /** ガードされたときの硬直（ミリ秒）。 */
    guardedStunMs: 200,
  }),
  /** 遅くて重い攻撃。出の間は軽い怯みでは止まらず、当てると相手を強く怯ませる。 */
  c: Object.freeze({
    /** 出の時間（ミリ秒）。 */
    startupMs: 550,
    /** 戻りの時間（ミリ秒）。 */
    recoveryMs: 400,
    /** HPダメージ（攻撃力を掛ける前）。 */
    damage: 20,
    /** ガードした側のスタミナの減り。 */
    guardStaminaDamage: 2,
    /** 出すときの自分のスタミナの消費。 */
    cost: 25,
    /** 当てた相手の怯みの強さ。 */
    flinchLevel: 2,
    /** 出の間に受けても止まらない怯みの強さの上限（軽い怯みでは止まらない）。 */
    armorLevel: 1,
    /** ガードされたときの硬直（ミリ秒）。 */
    guardedStunMs: 500,
  }),
});

/**
 * プレイヤーの戦うステータス（決まった値）。js/rules/fighterStats.js の playerStats が写す。
 * @type {{ maxHp: number, power: number, maxStamina: number }}
 */
export const PLAYER_FIGHTER = Object.freeze({
  /** 最大HP。 */
  maxHp: 100,
  /** HPダメージに掛ける倍率。 */
  power: 1,
  /** 最大スタミナ。 */
  maxStamina: 100,
});

/**
 * NPC の戦うステータスの幅。js/rules/fighterStats.js の rollNpcStats が乱数でこの幅から作る。
 * 整数の項目（maxHp・maxStamina）は両端を含み、power は min 以上 max 未満。
 * @type {{ maxHp: { min: number, max: number }, power: { min: number, max: number }, maxStamina: { min: number, max: number } }}
 */
export const NPC_FIGHTER = Object.freeze({
  /** 最大HPの幅。 */
  maxHp: Object.freeze({ min: 70, max: 130 }),
  /** 攻撃力（HPダメージに掛ける倍率）の幅。 */
  power: Object.freeze({ min: 0.8, max: 1.25 }),
  /** 最大スタミナの幅。 */
  maxStamina: Object.freeze({ min: 70, max: 130 }),
});

/**
 * NPC の戦い方（癖と反応のしやすさ）の幅。js/rules/npcFighting.js の rollNpcStyle が乱数でこの幅から作る（すべて min 以上 max 未満）。
 * @type {{ weights: { z: { min: number, max: number }, x: { min: number, max: number }, c: { min: number, max: number }, guard: { min: number, max: number }, rest: { min: number, max: number } }, react: { guardVsWindup: { min: number, max: number }, zVsGuard: { min: number, max: number }, counterVsZ: { min: number, max: number } }, heavyCounterRatio: { min: number, max: number }, reactDelayMs: { min: number, max: number }, thinkMs: { min: number, max: number }, reactHoldMs: number }}
 */
export const NPC_STYLE = Object.freeze({
  /** 癖の重み（何を押しやすいか）の幅。鍵は攻撃の名前（z・x・c）と guard・rest（何も押さない）。 */
  weights: Object.freeze({
    /** Z の押しやすさ。 */
    z: Object.freeze({ min: 0.2, max: 1 }),
    /** X の押しやすさ。 */
    x: Object.freeze({ min: 0.2, max: 1 }),
    /** C の押しやすさ。 */
    c: Object.freeze({ min: 0.05, max: 0.6 }),
    /** ガードの押しやすさ。 */
    guard: Object.freeze({ min: 0.1, max: 0.8 }),
    /** 何も押さない（スタミナを回復させる）押しやすさ。 */
    rest: Object.freeze({ min: 0.2, max: 0.8 }),
  }),
  /** 相手の手を見たときに反応する確率の幅。 */
  react: Object.freeze({
    /** 相手の C の振りかぶりを見てガードする確率。 */
    guardVsWindup: Object.freeze({ min: 0.1, max: 0.9 }),
    /** 相手のガードを見て Z を出す確率。 */
    zVsGuard: Object.freeze({ min: 0.1, max: 0.9 }),
    /** 相手の Z を見て X か C で反撃する確率。 */
    counterVsZ: Object.freeze({ min: 0.1, max: 0.9 }),
  }),
  /** Z への反撃を C にする割合の幅（残りは X）。 */
  heavyCounterRatio: Object.freeze({ min: 0, max: 0.6 }),
  /** 相手の手を見てから反応を出すまでの遅れ（ミリ秒）の幅。 */
  reactDelayMs: Object.freeze({ min: 120, max: 400 }),
  /** 癖で選んだ1つの押し方を続ける時間（ミリ秒）の幅。 */
  thinkMs: Object.freeze({ min: 250, max: 700 }),
  /** 反応で Z・X を押し続ける時間（ミリ秒。人ごとに変えない固定値）。 */
  reactHoldMs: 120,
});

/**
 * 戦闘の画面の位置と倍率。キャラの位置・ずらし・火花の大きさはドット（戦闘の画面のドット座標は SCREEN ÷ scale = 240×135）、線の太さ・文字の大きさは論理座標のピクセル。表示（HUD）の大きさ・位置も論理座標のピクセル。
 * @type {{ scale: number, playerX: number, npcX: number, footY: number, floorLineWidth: number, startupPullDots: number, markMs: number, markOffsetX: number, markOffsetY: number, sparkDots: number, markTextSize: number, hudMargin: number, barWidth: number, hpBarHeight: number, staminaBarHeight: number, barGap: number, barFrameWidth: number, textSize: number, timerTextSize: number, resultTextSize: number, hintTextSize: number, hintOffsetY: number }}
 */
export const BATTLE_VIEW = Object.freeze({
  /** 戦闘の画面で1ドットを論理解像度の何ピクセルで描くか（整数。SCREEN の幅・高さを割り切る値にする）。 */
  scale: 4,
  /** プレイヤー（左・右向き）の足元の x（ドット）。 */
  playerX: 104,
  /** NPC（右・左向き）の足元の x（ドット）。 */
  npcX: 136,
  /** 二人の足元の y と、床の上端（ドット）。 */
  footY: 116,
  /** 床の線の太さ（論理座標のピクセル）。 */
  floorLineWidth: 4,
  /** 攻撃の出の間（Z・X）に、自分の後ろ側へずらして描く距離（ドット。拳を引いた溜めに見せる）。 */
  startupPullDots: 2,
  /** 当たり・ガードの印を出しておく時間（ミリ秒。試合の経過時間で数える）。 */
  markMs: 300,
  /** 印を出す位置の、受けた側の足元から攻撃した側へのずれ（ドット）。 */
  markOffsetX: 6,
  /** 印を出す位置の、受けた側の足元から上へのずれ（ドット）。 */
  markOffsetY: 16,
  /** 火花の四角の1辺（ドット）。 */
  sparkDots: 3,
  /** 「ガード」の文字の大きさ（論理座標のピクセル）。 */
  markTextSize: 28,
  /** 表示（HUD）の画面の端からの余白（論理座標のピクセル）。 */
  hudMargin: 24,
  /** HP バー・スタミナバーの幅（論理座標のピクセル）。 */
  barWidth: 380,
  /** HP バーの高さ（論理座標のピクセル）。 */
  hpBarHeight: 30,
  /** スタミナバーの高さ（論理座標のピクセル）。 */
  staminaBarHeight: 18,
  /** HP バーとスタミナバーの間（論理座標のピクセル）。 */
  barGap: 6,
  /** バーの枠の線の太さ（論理座標のピクセル）。 */
  barFrameWidth: 2,
  /** バーの中の数値の大きさ（論理座標のピクセル）。 */
  textSize: 20,
  /** 残り時間の文字の大きさ（論理座標のピクセル）。 */
  timerTextSize: 48,
  /** 勝敗の文字の大きさ（論理座標のピクセル）。 */
  resultTextSize: 96,
  /** 開発用の案内の文字の大きさ（論理座標のピクセル）。 */
  hintTextSize: 28,
  /** 開発用の案内を、画面の中央から下へずらす距離（論理座標のピクセル）。 */
  hintOffsetY: 90,
});

/**
 * コインのやり取りの調整用の数値。値は初期値で、遊びながら変える。
 * @type {{ startCoins: number, wakeCoins: number, showRangeDots: number, showRangeYDots: number, decideMs: number, refuseShowMs: number, acceptHpRatio: number, acceptStaminaRatio: number, noticeDots: number, challengePerSec: number, npcChallengePerSec: number, approachGapDots: number, approachStopDots: number, approachMaxMs: number, answerMs: number, refuseCooldownMs: number, rematchCooldownMs: number }}
 */
export const COIN = Object.freeze({
  /** 開始時の所持コイン（枚。プレイヤーも NPC も）。 */
  startCoins: 10,
  /** 所持コインが0枚の人がモーテルで目覚めたときにもらう枚数（枚）。 */
  wakeCoins: 1,
  /** コインを見せられる横の距離（ドット）。 */
  showRangeDots: 48,
  /** コインを見せられる上下のずれ（ドット）。 */
  showRangeYDots: 12,
  /** NPC が受けるか断るかを決めるまでの間（ミリ秒）。 */
  decideMs: 800,
  /** 断った印を出しておく時間（ミリ秒）。 */
  refuseShowMs: 1200,
  /** ファイトを受ける条件の、HP の最大に対する割合（これ以上なら受ける）。 */
  acceptHpRatio: 0.5,
  /** ファイトを受ける条件の、スタミナの最大に対する割合（これ以上なら受ける）。 */
  acceptStaminaRatio: 0.5,
  /** NPC がプレイヤーを近くにいると見なす距離（ドット）。 */
  noticeDots: 96,
  /** 近くにいて受けられる NPC 1人あたり、1秒に見せてくる見込みの回数（1ティックの確率は challengePerSec × dt / 1000）。 */
  challengePerSec: 0.05,
  /** NPC が近くの NPC に見せに行く、組ごとの1秒あたりの確率（1ティックの確率は npcChallengePerSec × dt / 1000）。プレイヤーに見せてくる challengePerSec とは別。 */
  npcChallengePerSec: 0.01,
  /** 近づいて止まる点の、相手からの横の距離（ドット）。 */
  approachGapDots: 16,
  /** 相手との距離がこれ以下なら着いたとする（ドット）。approachGapDots より大きくする。 */
  approachStopDots: 20,
  /** 近づくのをあきらめる時間（ミリ秒。壁で止められて着かないとき）。 */
  approachMaxMs: 6000,
  /** プレイヤーが答えるまでの時間（ミリ秒）。過ぎると断ったことになる。 */
  answerMs: 5000,
  /** 断られた・断った・あきらめた組が、しばらく見せない時間（ミリ秒）。 */
  refuseCooldownMs: 20000,
  /** 戦った組が、しばらく見せない時間（ミリ秒）。 */
  rematchCooldownMs: 20000,
});

/**
 * 街と戦闘のつなぎの数値。`fadeOutMs` は戦闘 → 街の暗転（プレイヤーが暗転したとき）と
 * プレイヤーがいない間の暗転、`fadeInMs` はプレイヤーがいない間の暗転の明ける時間、
 * `resultHoldMs` は決着の後に勝敗を見せる時間（ズームでも暗転でも）。
 * @type {{ fadeOutMs: number, fadeInMs: number, resultHoldMs: number }}
 */
export const TRANSITION = Object.freeze({
  /** 暗くなる時間（ミリ秒）。戦闘 → 街の暗転と、プレイヤーがいない間の暗転で使う。 */
  fadeOutMs: 500,
  /** 明ける時間（ミリ秒）。プレイヤーがいない間の暗転で使う。 */
  fadeInMs: 500,
  /** 決着の後、勝敗の表示を見せる時間（ミリ秒）。ズームでも暗転でも使う。 */
  resultHoldMs: 1500,
});

/**
 * 街と戦闘のつなぎのズーム（見下ろしから横からの視点へ倒れる擬似的なズーム）の数値。
 * `BATTLE_VIEW.scale` は `PIXEL.scale` の整数倍であること（ズームの終わりの1コマでドットがそろう条件）。
 * @type {{ lineUpMs: number, zoomMs: number, lookDownDeg: number, fadeEndProgress: number }}
 */
export const ZOOM = Object.freeze({
  /** 二人が横一列に並び直す時間（ミリ秒）。 */
  lineUpMs: 400,
  /** ズームの時間（ミリ秒）。戻るときも同じ。 */
  zoomMs: 1000,
  /** ズームの終わりの横からの視点が見下ろす角度（度。10〜15 ほど）。地面のつぶれ方（sin）を決める。 */
  lookDownDeg: 12,
  /** 屋根と手前の立て看板が消えきる、なめらかにしたズームの進み具合（0〜1。0 より大きいこと）。 */
  fadeEndProgress: 0.6,
});

/**
 * 人の頭上のコインと断った印の表示の数値。
 * @type {{ markLiftDots: number }}
 */
export const COIN_VIEW = Object.freeze({
  /** 足元から印の下端までの高さ（ドット）。人の絵が 32 ドットなのでそれより少し上。 */
  markLiftDots: 34,
});

/**
 * 街の画面の表示（プレイヤーの HP・スタミナ・所持コインと案内）の数値。
 * @type {{ margin: number, barWidth: number, hpBarHeight: number, staminaBarHeight: number, barGap: number, barFrameWidth: number, textSize: number, coinTextSize: number, hintTextSize: number, hintBottom: number, hintPad: number, clockTextSize: number, clockMinuteStep: number, rankTextSize: number }}
 */
export const TOWN_HUD = Object.freeze({
  /** 画面の左上の余白（論理座標のピクセル）。 */
  margin: 16,
  /** HP バー・スタミナバーの幅（論理座標のピクセル）。 */
  barWidth: 200,
  /** HP バーの高さ（論理座標のピクセル）。 */
  hpBarHeight: 18,
  /** スタミナバーの高さ（論理座標のピクセル）。 */
  staminaBarHeight: 12,
  /** HP バーとスタミナバーの間（論理座標のピクセル）。 */
  barGap: 4,
  /** バーの枠の線の太さ（論理座標のピクセル）。 */
  barFrameWidth: 2,
  /** バーの中の数値の大きさ（論理座標のピクセル）。 */
  textSize: 14,
  /** 所持コインの文字の大きさ（論理座標のピクセル）。 */
  coinTextSize: 20,
  /** 受ける／断るの案内の文字の大きさ（論理座標のピクセル）。 */
  hintTextSize: 24,
  /** 案内を、画面の下端から上へずらす距離（論理座標のピクセル）。 */
  hintBottom: 40,
  /** 案内の下地の帯の、文字の周りに足す余白（論理座標のピクセル）。 */
  hintPad: 8,
  /** 時刻の文字の大きさ（論理座標のピクセル）。 */
  clockTextSize: 24,
  /** 時刻の表示で分を丸める刻み（分。10 なら 7:30、7:40 のように10分ごと）。 */
  clockMinuteStep: 10,
  /** プレイヤーの今の順位（「21位 / 21人」）の文字の大きさ（論理座標のピクセル）。 */
  rankTextSize: 20,
});

/**
 * NPC の名前（カタカナ）の作り方の数値。js/rules/npcNames.js の rollNpcNames が使う。
 * @type {{ minChars: number, maxChars: number, maxTries: number }}
 */
export const NPC_NAME = Object.freeze({
  /** 名前の文字数の最小（文字）。 */
  minChars: 2,
  /** 名前の文字数の最大（文字）。 */
  maxChars: 4,
  /** 重ならない名前を引き直す回数の合計の上限（超えたらエラー。起きないことの守り）。 */
  maxTries: 1000,
});

/**
 * プレイヤーが1位になったときの表示（「1位になった！」）の数値。
 * @type {{ showMs: number, textSize: number, centerY: number, outlineWidth: number }}
 */
export const TOP_RANK_VIEW = Object.freeze({
  /** 表示を出しておく時間（ミリ秒）。 */
  showMs: 3000,
  /** 文字の大きさ（論理座標のピクセル）。 */
  textSize: 48,
  /** 文字の中心の y（論理座標のピクセル。画面の上寄り）。 */
  centerY: 150,
  /** 文字の縁取りの太さ（論理座標のピクセル）。 */
  outlineWidth: 6,
});

/**
 * ランキング画面の表の配置の数値（論理座標のピクセル）。
 * 21行が収まる条件：margin + titleHeight + (1 + 21) × rowHeight ≤ SCREEN.height − margin（初期値で 10 + 32 + 22 × 21 = 504 ≤ 530）。
 * @type {{ margin: number, titleTextSize: number, titleHeight: number, textSize: number, rowHeight: number, panelWidth: number, playerFrameWidth: number, columns: { rank: number, name: number, wins: number, losses: number, coins: number } }}
 */
export const RANKING_VIEW = Object.freeze({
  /** 画面の上下の余白。 */
  margin: 10,
  /** 題の文字の大きさ。 */
  titleTextSize: 24,
  /** 題の行の高さ。 */
  titleHeight: 32,
  /** 見出しと行の文字の大きさ。 */
  textSize: 16,
  /** 見出しと各行の高さ。 */
  rowHeight: 21,
  /** 表のパネルの幅（画面の左右中央に置く）。 */
  panelWidth: 560,
  /** プレイヤーの行を囲む枠の太さ（論理座標のピクセル。枠は行の内側に描く）。 */
  playerFrameWidth: 2,
  /** 各列の文字の位置（パネルの左端からの距離）。 */
  columns: Object.freeze({
    /** 順位の列。 */
    rank: 24,
    /** 名前の列。 */
    name: 100,
    /** 勝ち数の列。 */
    wins: 330,
    /** 負け数の列。 */
    losses: 410,
    /** 所持コインの列。 */
    coins: 490,
  }),
});

/**
 * 街の上で NPC 同士が戦っているときの表示（頭上の HP バーと火花）の数値（ドット。街の倍率で描く）。
 * @type {{ barWidthDots: number, barHeightDots: number, barLiftDots: number, sparkMs: number, sparkDots: number, sparkLiftDots: number, barFrameDots: number }}
 */
export const STREET_FIGHT_VIEW = Object.freeze({
  /** HP バーの幅（ドット）。 */
  barWidthDots: 16,
  /** HP バーの高さ（ドット）。 */
  barHeightDots: 2,
  /** 足元から HP バーの下端までの高さ（ドット）。 */
  barLiftDots: 38,
  /** 当たりの火花を出しておく時間（ミリ秒。試合の経過時間で数える）。 */
  sparkMs: 300,
  /** 火花の四角の1辺（ドット）。 */
  sparkDots: 2,
  /** 足元から火花の中心までの高さ（ドット。体の高さ）。 */
  sparkLiftDots: 18,
  /** HP バーの枠の太さ（ドット。バーの外側にこの分だけ広げて描く）。 */
  barFrameDots: 1,
});

/**
 * ゲーム内の時刻の数値。値は初期値で、遊びながら変える。
 * periodStartHours の鍵は js/rules/clock.js の PERIODS の値と同じ（DAY_TINT の鍵も同じ）。
 * fastForwardStepMs を変えるときは、早回しで NPC が行き先を通り過ぎないよう
 * NPC.walkSpeed × fastForwardStepMs / 1000 ≤ 2 × NPC.arriveDots を守る（初期値では 40 × 100 / 1000 = 4 ≤ 2 × 2 = 4）。
 * @type {{ dayMs: number, startHour: number, periodStartHours: { morning: number, noon: number, evening: number, night: number }, fastForwardStepMs: number }}
 */
export const CLOCK = Object.freeze({
  /** 一日（24時間）の長さ。実時間のミリ秒。 */
  dayMs: 600000,
  /** 起動したときの時（0〜23）。 */
  startHour: 7,
  /** 各時間帯の始まりの時（0〜23）。鍵は js/rules/clock.js の PERIODS の値と同じ。 */
  periodStartHours: Object.freeze({
    /** 朝の始まりの時。 */
    morning: 6,
    /** 昼の始まりの時。 */
    noon: 11,
    /** 夕の始まりの時。 */
    evening: 17,
    /** 夜の始まりの時（翌日の朝の始まりまで）。 */
    night: 20,
  }),
  /** 描画なしの早回しの1刻み（ミリ秒）。NPC が1刻みで歩く距離が到着の判定（2 × arriveDots）を飛び越えない長さにする。 */
  fastForwardStepMs: 100,
});

/**
 * 暮らし（回復・食べる・寝る・暗転・いない状態）の調整用の数値。値は初期値で、遊びながら変える。
 * 割合は最大HP・最大スタミナに対する割合、hours はゲーム内の時間（時間）。
 * @type {{ staminaFullMs: number, eatHealRatio: number, eatHours: number, sleepHealRatio: number, knockoutHours: number, wakeHpRatio: number, entranceDots: number, npcHungryHpRatio: number, errandMaxMs: number }}
 */
export const LIVING = Object.freeze({
  /** スタミナが0から全快するまでの実時間（ミリ秒）。 */
  staminaFullMs: 60000,
  /** 食べて回復するHPの、最大HPに対する割合。 */
  eatHealRatio: 0.1,
  /** 食べるのにかかるゲーム内の時間（時間）。 */
  eatHours: 1,
  /** 寝て回復するHPの、最大HPに対する割合。 */
  sleepHealRatio: 0.5,
  /** 戦闘で倒れたあと、いない状態で過ごすゲーム内の時間（時間）。 */
  knockoutHours: 24,
  /** 暗転から目覚めたときのHPの、最大HPに対する割合。 */
  wakeHpRatio: 0.5,
  /** 入口に立っていると見なす距離（ドット）。 */
  entranceDots: 12,
  /** NPC が食べに行くHPの割合。最大HPに対してこれより低ければ食べに行く。 */
  npcHungryHpRatio: 0.8,
  /** NPC が入口に着けないとき、その場でいなくなるまでの時間（ミリ秒）。 */
  errandMaxMs: 90000,
});

/**
 * 時間帯ごとの街の色合い（画面に重ねる色と濃さ）。鍵は js/rules/clock.js の PERIODS の値と同じ。
 * 初期値で、遊びながら変える。
 * @type {{ morning: { color: string, alpha: number }, noon: { color: string, alpha: number }, evening: { color: string, alpha: number }, night: { color: string, alpha: number } }}
 */
export const DAY_TINT = Object.freeze({
  /** 朝。明るい色。 */
  morning: Object.freeze({
    /** 重ねる色。 */
    color: '#ffe9b0',
    /** 濃さ（0〜1）。 */
    alpha: 0.12,
  }),
  /** 昼。そのまま。 */
  noon: Object.freeze({
    /** 重ねる色。 */
    color: '#ffffff',
    /** 濃さ（0〜1）。0 は重ねない。 */
    alpha: 0,
  }),
  /** 夕。橙。 */
  evening: Object.freeze({
    /** 重ねる色。 */
    color: '#ff7a20',
    /** 濃さ（0〜1）。 */
    alpha: 0.25,
  }),
  /** 夜。暗い。 */
  night: Object.freeze({
    /** 重ねる色。 */
    color: '#0b1a4a',
    /** 濃さ（0〜1）。 */
    alpha: 0.5,
  }),
});

/**
 * プレイヤーがいない間（倒れたあとなど）の暗転の数値。
 * @type {{ holdMs: number, textSize: number }}
 */
export const AWAY_VIEW = Object.freeze({
  /** 真っ暗の間に一言を見せる時間（ミリ秒）。 */
  holdMs: 1500,
  /** その一言の文字の大きさ（論理座標のピクセル）。 */
  textSize: 32,
});
