/**
 * 責務: 調整用の数値（画面の大きさ・文字の大きさなど、遊びながら変える値）の置き場。
 * 調整用の数値はここだけに書く。何も import しない。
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
  /** NPC の人数。js/rules/roster.js の NPC_NAMES と NPC_SMARTS の長さ（10）以下にする（npcIds が超えたら Error）。 */
  count: 10,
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
 * 横は動きの10コマ（歩きは2コマ）を colSpacing ごとに並べ（横に収まる条件：marginLeft + colSpacing × 列数 ≤ VIEW.dotsW。今 24 + 44 × 10 = 464 ≤ 480）、縦は見た目の番号ごとに右向き・左向きの2行を rowSpacing ごとに並べる。
 * 縦に収まる条件：firstFootY + rowSpacing × (looks × 2 − 1) ≤ VIEW.dotsH（looks を 4 にすると最後の行の足元が 298 ドットになり画面の外に出る）。
 * @type {{ looks: number, colSpacing: number, rowSpacing: number, marginLeft: number, firstFootY: number, labelY: number, textSize: number }}
 */
export const GALLERY = Object.freeze({
  /** 並べる見た目の番号の数（番号 0 から 数えて この数だけ並べる）。 */
  looks: 3,
  /** 動きの列の間隔（ドット）。 */
  colSpacing: 44,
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
 * 値を変えるときは次の関係を守る。
 *  - flinchMs < PUNCH.jab.recoveryMs + PUNCH.jab.extendMs（のけぞりが解けてから、相手の次のジャブが当たる前にガードが間に合う。今 220 < 350）。
 *  - flinchMs < staggerMs（よろけはのけぞりより長い）。
 *  - staggerDamageRatio > 1（よろけにするヒットはダメージが増える）。
 *  - walkForwardSpeed > walkBackSpeed（前へ歩く方が速い）。
 *  - minStageDots >= 4 * bodyHalfWidth（二人がくっついて立てる幅。今 24 >= 20）。
 *  - minStageDots <= SCREEN.width / BATTLE_VIEW.scale（戦闘の映す範囲の幅。今 24 <= 240）。
 *  - bodyHalfWidth === PERSON.footHalfWidth（街から入る戦闘の舞台の壁が、建物・置き物のマスの境目（背景の街並みの絵の位置）にそろうため。今 5 = 5）。
 * @type {{ bodyHalfWidth: number, minStageDots: number, timeLimitMs: number, walkForwardSpeed: number, walkBackSpeed: number, flinchMs: number, staggerMs: number, staggerDamageRatio: number, guardMs: number, minDamage: number, simStepMs: number }}
 */
export const BATTLE = Object.freeze({
  /** 体の幅の半分（ドット。戦闘の画面のドット）。idle の絵の胴の幅に合わせる。体と体の間・舞台の端での止め方は js/rules/battleStage.js が求める。PERSON.footHalfWidth と同じにする（街から入る戦闘の舞台の壁が、建物・置き物のマスの境目にそろう。js/rules/townStage.js の整数の足元の点での壁の探し方が前提にする）。 */
  bodyHalfWidth: 5,
  /** 舞台の最小の幅（ドット。戦闘の画面のドット）。地図の壁の間がこれより狭いときは、壁より優先してこの幅を確保する。舞台を作るのは js/rules/townStage.js。 */
  minStageDots: 24,
  /** 1試合の制限時間（ミリ秒）。 */
  timeLimitMs: 60000,
  /** 前（相手のいる方）へ歩く速さ（ドット／秒）。 */
  walkForwardSpeed: 40,
  /** 後ろへ歩く速さ（ドット／秒）。 */
  walkBackSpeed: 32,
  /** のけぞりの長さ（ミリ秒）。 */
  flinchMs: 220,
  /** よろけの長さ（ミリ秒）。 */
  staggerMs: 600,
  /** よろけにするヒット（ストレートの振りかぶり中に受ける）のダメージの倍率。 */
  staggerDamageRatio: 2,
  /** ガードの硬直の長さ（ミリ秒）。 */
  guardMs: 200,
  /** 攻撃力を掛けて丸めたダメージの下限。 */
  minDamage: 1,
  /** 描画なしの早回しの1刻み（ミリ秒）。 */
  simStepMs: 10,
});

/**
 * パンチの種類（jab・straight。鍵は js/rules/fighter.js の PUNCH_KINDS の値と同じ）ごとの数値。
 * 値を変えるときは次の関係を守る。
 *  - jab.windupMs + jab.extendMs < straight.windupMs + straight.extendMs（同時に出すとジャブが先に当たる。今 100 < 350）。
 *  - jab.reach < straight.reach（今 7 < 11）。
 *  - (BATTLE_VIEW.npcX - BATTLE_VIEW.playerX) - 2 * BATTLE.bodyHalfWidth > straight.reach（開発用の起動方法（?battle）の決まった舞台 standardStage（js/rules/battleStage.js）の始まりは、どちらも届かない。今 22 > 11。街から入る戦闘は横の差のままなので、届く間合いから始まることもある）。
 *  - reach + BATTLE.bodyHalfWidth は、その絵（ジャブは attack、ストレートは straight）の拳の先の、足元の中央からの距離と同じにする（今 12・16）。
 *  - straight.damage はジャブの 2〜3 倍（今 2.5 倍）。
 * @type {{ jab: { windupMs: number, extendMs: number, recoveryMs: number, reach: number, damage: number }, straight: { windupMs: number, extendMs: number, recoveryMs: number, reach: number, damage: number } }}
 */
export const PUNCH = Object.freeze({
  /** ジャブ（Z）。振りかぶらずに出から始まる。 */
  jab: Object.freeze({
    /** 振りかぶりの長さ（ミリ秒。0 なら振りかぶらずに出から始まる）。 */
    windupMs: 0,
    /** 出の長さ（ミリ秒。終わった瞬間が当たる瞬間）。 */
    extendMs: 100,
    /** 戻りの長さ（ミリ秒。空振りでも同じ）。 */
    recoveryMs: 250,
    /** 届く距離（体の前の端から拳の先まで。ドット）。bodyGap がこの値以下なら届く。 */
    reach: 7,
    /** 威力（攻撃力を掛ける前の HP ダメージ）。 */
    damage: 6,
  }),
  /** ストレート（X）。振りかぶりがあり、ジャブより遠くへ届いて重い。 */
  straight: Object.freeze({
    /** 振りかぶりの長さ（ミリ秒）。この間に受けるとよろける。 */
    windupMs: 200,
    /** 出の長さ（ミリ秒。終わった瞬間が当たる瞬間）。 */
    extendMs: 150,
    /** 戻りの長さ（ミリ秒。空振りでも同じ）。 */
    recoveryMs: 400,
    /** 届く距離（体の前の端から拳の先まで。ドット）。 */
    reach: 11,
    /** 威力（攻撃力を掛ける前の HP ダメージ）。 */
    damage: 15,
  }),
});

/**
 * プレイヤーと NPC 全員の戦うステータス（決まった値）。js/rules/fighterStats.js の playerStats・npcStats が写す。
 * @type {{ maxHp: number, power: number }}
 */
export const PLAYER_FIGHTER = Object.freeze({
  /** 最大HP。 */
  maxHp: 100,
  /** HPダメージに掛ける倍率。 */
  power: 1,
});

/**
 * NPC の戦い方の癖の幅。js/rules/npcFighting.js の rollNpcStyle が乱数でこの幅から作る（幅は min 以上 max 未満）。頭のよさは NPC ごとの NPC_SMARTS。
 * 幅の意味：aggression は攻めっ気（前へ出る・手を出す多さ）、guarding はガードのしやすさ（下がってガードする多さ）、straightBias はジャブも届くときにストレートを選ぶ確率。
 * 値を変えるときは次の関係を守る。
 *  - aggression・guarding・straightBias の幅は 0 以上 1 以下。
 *  - aggression.max × (1 + NPC_MIND.pressBonus) < 1（近づく確率が 1 にならない＝ずっと突っ込み続けない。今 0.9）。
 *  - 強さの目安：強さの順は NPC_SMARTS で付ける。人間 vs NPC の勝ちやすさは ?battle の戦績とテストプレイで確かめ、NPC_STYLE・NPC_MIND・NPC_SMARTS の値だけで直す。NPC 同士の勝率は難しさの目安にしない。
 * @type {{ aggression: { min: number, max: number }, guarding: { min: number, max: number }, straightBias: { min: number, max: number } }}
 */
export const NPC_STYLE = Object.freeze({
  /** 攻めっ気（前へ出る・手を出す多さ）の幅。 */
  aggression: Object.freeze({ min: 0.2, max: 0.6 }),
  /** ガードのしやすさ（下がってガードする多さ）の幅。 */
  guarding: Object.freeze({ min: 0.1, max: 0.5 }),
  /** ジャブも届くときに、ストレートを選ぶ確率の幅。 */
  straightBias: Object.freeze({ min: 0.2, max: 0.5 }),
});

/**
 * NPC ごとの頭のよさ（0〜1）。添字 0 が ID 1（ACE）…添字 9 が ID 10（JOE）。引くのは js/rules/roster.js の npcProfile だけ。
 * 値を変えるときは次の関係を守る。
 *  - ID 順に下がっていく（前の値 > 次の値。ACE が一番賢く JOE が一番鈍い）。
 *  - 各値は 0 以上 1 以下。
 *  - 長さは js/rules/roster.js の NPC_NAMES と同じ（10）で NPC.count 以上。
 *  - 目安：JOE（0.2）はプレイヤーが楽に勝てる、ACE（0.8）はプレイヤーが気を抜くと負ける。
 * @type {readonly number[]}
 */
export const NPC_SMARTS = Object.freeze([0.8, 0.73, 0.67, 0.6, 0.53, 0.47, 0.4, 0.33, 0.27, 0.2]);

/**
 * 縄張りの数値。縄張りの持ち主は js/rules/territory.js。
 * 守る関係：
 *  - rects の各四角は地図の内側（0 ≤ colMin ≤ colMax < 地図の列数、行も同じ）。
 *  - どの四角にも立てる点が1つ以上ある（js/rules/town.js の createTown が確かめ、無ければ Error）。
 *  - 四角どうしは重なってよい。
 * @type {{ rects: readonly Readonly<{ colMin: number, colMax: number, rowMin: number, rowMax: number }>[], homeRatio: number, homeRetryMs: number, homeMaxMs: number }}
 */
export const TERRITORY = Object.freeze({
  /** 縄張りの四角（マスの列・行。両端を含む）。添字が縄張りの番号。0 右上・1 右下・2 左上・3 左下・4 中央。 */
  rects: Object.freeze([
    Object.freeze({ colMin: 31, colMax: 56, rowMin: 3, rowMax: 14 }),
    Object.freeze({ colMin: 31, colMax: 56, rowMin: 18, rowMax: 30 }),
    Object.freeze({ colMin: 3, colMax: 27, rowMin: 3, rowMax: 14 }),
    Object.freeze({ colMin: 3, colMax: 27, rowMin: 18, rowMax: 30 }),
    Object.freeze({ colMin: 19, colMax: 39, rowMin: 12, rowMax: 21 }),
  ]),
  /** 歩き回る NPC が、うろつきの行き先をねぐらの中の立てる点から選ぶ割合（0〜1）。 */
  homeRatio: 0.5,
  /** 縄張り持ちが縄張りへの道のりを求められない・歩き切れなかったとき、ふだんのうろつきで待ってから求め直すまでの時間（ミリ秒）。 */
  homeRetryMs: 5000,
  /** 縄張りへ戻る道のり1回で歩き続ける時間の上限（ミリ秒）。地図の端から端まで歩ける長さ（約 38 秒）より長くする。 */
  homeMaxMs: 60000,
});

/**
 * NPC ごとの縄張りの割り当て。添字 0 が ID 1（ACE）…添字 9 が ID 10（JOE）。引くのは js/rules/roster.js の npcProfile だけ。
 * index は TERRITORY.rects の添字、keeper が真なら縄張り持ち（縄張りの中だけを歩く）・偽なら歩き回る NPC（ねぐらを持ち街の全域を歩く）。
 * 守る関係：
 *  - 長さは js/rules/roster.js の NPC_NAMES・NPC_SMARTS と同じ（10）。
 *  - index は TERRITORY.rects の長さ未満。
 *  - 1か所に縄張り持ち1人と歩き回る NPC 1人。
 * @type {readonly Readonly<{ index: number, keeper: boolean }>[]}
 */
export const NPC_TERRITORIES = Object.freeze([
  Object.freeze({ index: 0, keeper: true }),
  Object.freeze({ index: 1, keeper: true }),
  Object.freeze({ index: 2, keeper: true }),
  Object.freeze({ index: 3, keeper: true }),
  Object.freeze({ index: 4, keeper: true }),
  Object.freeze({ index: 0, keeper: false }),
  Object.freeze({ index: 1, keeper: false }),
  Object.freeze({ index: 2, keeper: false }),
  Object.freeze({ index: 3, keeper: false }),
  Object.freeze({ index: 4, keeper: false }),
]);

/**
 * NPC の頭の働きの数値。js/rules/npcFighting.js の npcMind が、{ dull, sharp }（頭のよさ 0 と 1 のときの値）の項目を dull + (sharp − dull) × smarts で直線に換算する。
 * 値を変えるときは次の関係を守る。
 *  - reactionMs.dull >= reactionMs.sharp >= reactionFloorMs（頭のよさが最も高くても人の反応より速くしない。今 350 ≥ 250 ≥ 250）。
 *  - thinkMs.dull >= thinkMs.sharp、thinkMs.sharp × (1 − thinkJitter) > 0。
 *  - 確率の項目（misreadChance・hesitateChance・readChance・readSlipChance の dull・sharp と、punchChance・stepInChance・retreatChance・guardChance・punishChance）は 0 以上 1 以下。向き：misreadChance・hesitateChance・readSlipChance は dull >= sharp、readChance は dull <= sharp。
 *  - 1 <= readAfterRepeats <= readCap（今 3 ≤ 5。覚える量の上限）。
 *  - seenSlots × BATTLE.simStepMs > reactionMs.dull（見た目の記録が反応の遅れより長く持てる。刻みは描画なしの戦闘の simStepMs 以上で、シーンの 1 ティックは 1000/60 ms。今 640 > 350）。
 *  - guardHoldMs >= PUNCH.straight.windupMs + PUNCH.straight.extendMs − reactionMs.sharp（振りかぶりを見て押し始めてから当たる瞬間まで押していられる。今 300 ≥ 100）。
 *  - stepInMs >= (PUNCH.straight.reach − PUNCH.jab.reach) / BATTLE.walkForwardSpeed × 1000（ストレートだけが届く距離からジャブの届く距離まで歩ける。今 300 ≥ 100）。
 *  - wallNearDots > 0。
 * @type {{ reactionFloorMs: number, reactionMs: { dull: number, sharp: number }, thinkMs: { dull: number, sharp: number }, thinkJitter: number, misreadChance: { dull: number, sharp: number }, hesitateChance: { dull: number, sharp: number }, hesitateMs: number, readChance: { dull: number, sharp: number }, readSlipChance: { dull: number, sharp: number }, readAfterRepeats: number, readCap: number, seenSlots: number, punchChance: number, stepInChance: number, retreatChance: number, guardChance: number, punishChance: number, pressBonus: number, wallNearDots: number, retreatMs: number, guardHoldMs: number, stepInMs: number }}
 */
export const NPC_MIND = Object.freeze({
  /** 反応の遅れの下限（ミリ秒。人の反応の幅）。 */
  reactionFloorMs: 250,
  /** 反応の遅れ（ミリ秒。相手の動きを見てから受け取るまで）。頭のよさが高いほど短い。 */
  reactionMs: Object.freeze({ dull: 350, sharp: 250 }),
  /** 考える間の基準（ミリ秒）。頭のよさが高いほど短い。 */
  thinkMs: Object.freeze({ dull: 550, sharp: 300 }),
  /** 考える間に掛けるばらつきの幅（間隔 × (1 + thinkJitter × (2r − 1))。頭のよさによらない固定値）。 */
  thinkJitter: 0.3,
  /** 見間違える確率。頭のよさが高いほど低い。 */
  misreadChance: Object.freeze({ dull: 0.3, sharp: 0.03 }),
  /** ためらう確率（反応・隙への手を遅らせる、考えての手を出さない）。頭のよさが高いほど低い。 */
  hesitateChance: Object.freeze({ dull: 0.4, sharp: 0.05 }),
  /** ためらったときに手を遅らせる長さ（ミリ秒）。 */
  hesitateMs: 200,
  /** 読んだ相手のやり方に返す確率の基準（読みの強さを掛ける）。頭のよさが高いほど高い。 */
  readChance: Object.freeze({ dull: 0.3, sharp: 0.9 }),
  /** 読みが外れて隣の帯の強さで読んでしまう確率。頭のよさが高いほど低い。 */
  readSlipChance: Object.freeze({ dull: 0.4, sharp: 0.05 }),
  /** 同じやり方を何回続けて見たら読み始めるか（回）。 */
  readAfterRepeats: 3,
  /** 読みの回数の上限（回。覚える量の上限）。 */
  readCap: 5,
  /** 見た目の記録の個数（環状の配列の大きさ）。 */
  seenSlots: 64,
  /** 帯ごとに考えるとき、パンチを出す確率に掛ける基準（攻めっ気を掛ける）。 */
  punchChance: 0.5,
  /** 踏み込む確率に掛ける基準（攻めっ気を掛ける）。 */
  stepInChance: 0.4,
  /** 下がる確率に掛ける基準（ガードのしやすさを掛ける）。 */
  retreatChance: 0.4,
  /** ストレートの振りかぶりを見て守る確率に掛ける基準（ガードのしやすさを掛ける）。 */
  guardChance: 0.8,
  /** 相手の隙（戻り・のけぞり・よろけ）を見て手を出す確率に掛ける基準（攻めっ気を掛ける）。 */
  punishChance: 0.6,
  /** 壁に近い相手・下がり続ける相手を押し込むときの、前へ出る確率の足し分に掛ける基準（攻めっ気を掛ける）。 */
  pressBonus: 0.5,
  /** 壁に近いとみなす、後ろの端までの残り（ドット）。 */
  wallNearDots: 12,
  /** 下がる企ての長さ（ミリ秒）。 */
  retreatMs: 400,
  /** その場で後ろを押してガードする企ての長さ（ミリ秒）。 */
  guardHoldMs: 300,
  /** 踏み込んでジャブを出す企てで、前へ歩く長さの上限（ミリ秒）。 */
  stepInMs: 300,
});

/**
 * 戦闘の画面の位置と倍率。キャラの位置・火花の大きさはドット（戦闘の画面のドット座標は SCREEN ÷ scale = 240×135）、線の太さ・文字の大きさは論理座標のピクセル。表示（HUD）の大きさ・位置も論理座標のピクセル。
 * @type {{ scale: number, playerX: number, npcX: number, footY: number, floorLineWidth: number, markMs: number, markOffsetX: number, markOffsetY: number, sparkDots: number, markTextSize: number, hudMargin: number, barWidth: number, hpBarHeight: number, barFrameWidth: number, textSize: number, timerTextSize: number, resultTextSize: number, hintTextSize: number, hintOffsetY: number, recordTextSize: number, recordMargin: number, nameTextSize: number, nameGap: number }}
 */
export const BATTLE_VIEW = Object.freeze({
  /** 戦闘の画面で1ドットを論理解像度の何ピクセルで描くか（整数。SCREEN の幅・高さを割り切る値にする）。 */
  scale: 4,
  /** 開発用の起動方法（?battle）の決まった舞台（js/rules/battleStage.js の standardStage）で、左に立つ人の始まりの足元の x（ドット）。街から入る戦闘の立ち位置は js/rules/townStage.js が地図から決める。 */
  playerX: 104,
  /** 開発用の起動方法（?battle）の決まった舞台（js/rules/battleStage.js の standardStage）で、右に立つ人の始まりの足元の x（ドット）。街から入る戦闘の立ち位置は js/rules/townStage.js が地図から決める。 */
  npcX: 136,
  /** 二人の足元の y と、床の上端（ドット）。 */
  footY: 116,
  /** 床の線の太さ（論理座標のピクセル）。 */
  floorLineWidth: 4,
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
  /** HP バーの幅（論理座標のピクセル）。 */
  barWidth: 380,
  /** HP バーの高さ（論理座標のピクセル）。 */
  hpBarHeight: 30,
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
  /** 戦績の表示（左下の隅）の文字の大きさ（論理座標のピクセル）。 */
  recordTextSize: 24,
  /** 戦績の表示の、画面の左端と下端からの余白（論理座標のピクセル）。 */
  recordMargin: 24,
  /** HP バーの下の「順位 名前」の文字の大きさ（論理座標のピクセル）。 */
  nameTextSize: 24,
  /** HP バーの下端から「順位 名前」の文字の上端までの間（論理座標のピクセル）。 */
  nameGap: 6,
});

/**
 * コインのやり取りの調整用の数値。値は初期値で、遊びながら変える。
 * @type {{ startCoins: number, wakeCoins: number, showRangeDots: number, showRangeYDots: number, decideMs: number, refuseShowMs: number, acceptHpRatio: number, noticeDots: number, challengePerSec: number, npcChallengePerSec: number, approachGapDots: number, approachStopDots: number, approachMaxMs: number, answerMs: number, refuseCooldownMs: number, rematchCooldownMs: number }}
 */
export const COIN = Object.freeze({
  /** 開始時の所持コイン（枚。プレイヤーも NPC も）。 */
  startCoins: 10,
  /** 所持コインが0枚の人が、暗転（ファイトで HP 0）から目覚めたときにもらう枚数（枚）。宿で寝て目覚めたとき・食べて戻ったときはもらわない。 */
  wakeCoins: 1,
  /** コインを見せられる横の距離（ドット）。showRangeDots + 2 * BATTLE.bodyHalfWidth <= SCREEN.width / BATTLE_VIEW.scale を守る（見せ合える二人が戦闘の映す範囲に収まる。今 48 + 10 = 58 <= 240）。 */
  showRangeDots: 48,
  /** コインを見せられる上下のずれ（ドット）。 */
  showRangeYDots: 12,
  /** NPC が受けるか断るかを決めるまでの間（ミリ秒）。 */
  decideMs: 800,
  /** 断った印を出しておく時間（ミリ秒）。 */
  refuseShowMs: 1200,
  /** ファイトを受ける条件の、HP の最大に対する割合（これ以上なら受ける）。 */
  acceptHpRatio: 0.5,
  /** NPC がプレイヤーを近くにいると見なす距離（ドット）。 */
  noticeDots: 96,
  /** 近くにいて受けられる NPC 1人あたり、1秒に見せてくる見込みの回数（1ティックの確率は challengePerSec × dt / 1000）。 */
  challengePerSec: 0.05,
  /** NPC が近くの NPC に見せに行く、組ごとの1秒あたりの確率（1ティックの確率は npcChallengePerSec × dt / 1000）。プレイヤーに見せてくる challengePerSec とは別。 */
  npcChallengePerSec: 0.02,
  /** 近づいて止まる点の、相手からの横の距離（ドット）。 */
  approachGapDots: 16,
  /** 相手との距離がこれ以下なら着いたとする（ドット）。approachGapDots より大きくする。 */
  approachStopDots: 20,
  /** 近づくのをあきらめる時間（ミリ秒。壁で止められて着かないとき）。 */
  approachMaxMs: 6000,
  /** プレイヤーが答えるまでの時間（ミリ秒）。過ぎると断ったことになる。 */
  answerMs: 5000,
  /** 断られた・断った・あきらめた組が、しばらく見せない時間（ミリ秒）。答えを待つ人（プレイヤー）に断られた NPC は、加えてその日のうちは見せに行かない（js/rules/coinExchange.js の断られた覚え）。 */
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
 * 順位と名前の札の上に出す関係：markLiftDots ≥ NAMEPLATE_VIEW.liftDots + NAMEPLATE_VIEW.textSize / PIXEL.scale + 2
 * （今 34 + 5 + 2 = 41 ≤ 41）。
 * @type {{ markLiftDots: number }}
 */
export const COIN_VIEW = Object.freeze({
  /** 足元から印の下端までの高さ（ドット）。人の絵が 32 ドットで、その上の順位と名前の札よりさらに上。 */
  markLiftDots: 41,
});

/**
 * 街の画面の表示（プレイヤーの HP・所持コインと案内）の数値。
 * @type {{ margin: number, barWidth: number, hpBarHeight: number, barGap: number, barFrameWidth: number, textSize: number, coinTextSize: number, hintTextSize: number, hintBottom: number, hintPad: number, clockTextSize: number, clockMinuteStep: number, rankTextSize: number }}
 */
export const TOWN_HUD = Object.freeze({
  /** 画面の左上の余白（論理座標のピクセル）。 */
  margin: 16,
  /** HP バーの幅（論理座標のピクセル）。 */
  barWidth: 200,
  /** HP バーの高さ（論理座標のピクセル）。 */
  hpBarHeight: 18,
  /** HP バーと所持コインの文字の間、所持コインと順位の間（論理座標のピクセル）。 */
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
 * 街の画面のランキングボード（右上の時刻の下、画面の右端に寄せた11人の順位の一覧）の数値。
 * 単位はすべて論理座標のピクセル（arrowMs はミリ秒）。
 * 値を変えるときに守る関係：
 * ・時刻の下：top ≥ TOWN_HUD.margin + TOWN_HUD.clockTextSize（今 48 ≥ 40）。
 * ・下端の案内の帯の上：top + 2 × padY + rowHeight × (NPC.count + 1) ≤ SCREEN.height − TOWN_HUD.hintBottom − TOWN_HUD.hintTextSize / 2 − TOWN_HUD.hintPad
 *   （帯の上端。今 48 + 12 + 198 = 258 ≤ 480）。
 * ・「1位になった！」の右：SCREEN.width − marginRight − width ≥ SCREEN.width / 2 + 4 × TOP_RANK_VIEW.textSize
 *   （表示と縦の範囲が重なるので横で離す。今 794 ≥ 672）。
 * ・行の中に収まる：markX + markSize < textX（今 16 < 22）、arrowX + arrowSize / 2 ≤ width − markX（今 138.5 ≤ 142）、
 *   rowHeight ≥ textSize + 4・rowHeight ≥ markSize・rowHeight ≥ arrowSize（今 18 ≥ 17・8・9）。
 *   文字（「11 BRUNO」が最も長い）は textX から arrowX − arrowSize / 2 の間に収まる幅の目安（今 約 107 の間に 約 70）。
 * ・markColors は1色以上。arrowMs > 0。
 * @type {{ marginRight: number, top: number, width: number, padY: number, rowHeight: number, textSize: number, markX: number, markSize: number, textX: number, arrowX: number, arrowSize: number, backColor: string, playerBandColor: string, markColors: ReadonlyArray<string>, arrowMs: number, arrowUpColor: string, arrowDownColor: string }}
 */
export const RANK_BOARD = Object.freeze({
  /** 画面の右端からボードの右端までの距離（時刻の右端 TOWN_HUD.margin とそろえる）。 */
  marginRight: 16,
  /** ボードの上端の y。 */
  top: 48,
  /** ボードの幅。 */
  width: 150,
  /** 下地の上下の余白。 */
  padY: 6,
  /** 1行の高さ。 */
  rowHeight: 18,
  /** 「順位 名前」の文字の大きさ（太字）。 */
  textSize: 13,
  /** ファイト中の印の四角の左端の、ボードの左端からの距離。 */
  markX: 8,
  /** ファイト中の印の四角の一辺。 */
  markSize: 8,
  /** 文字の左端の、ボードの左端からの距離。 */
  textX: 22,
  /** 矢印の三角の中心の、ボードの左端からの距離。 */
  arrowX: 134,
  /** 矢印の三角の幅と高さ。 */
  arrowSize: 9,
  /** 下地の色と濃さ。 */
  backColor: 'rgba(0, 0, 0, 0.55)',
  /** プレイヤーの行の下地の帯の色。 */
  playerBandColor: 'rgba(255, 225, 77, 0.22)',
  /** ファイト中の印の色の並び。組の番号で順に選び、組が多ければくり返す。矢印の色（緑・赤）とまぎれない色にする。 */
  markColors: Object.freeze(['#ff6ad5', '#4ab4ff', '#ffa53d', '#b48cff']),
  /** 矢印を出しておく時間（ミリ秒）。街のシーンが進んでいる間だけ数える（js/view/rankArrows.js）。 */
  arrowMs: 10000,
  /** 上向きの矢印の色。 */
  arrowUpColor: '#5cff7a',
  /** 下向きの矢印の色。 */
  arrowDownColor: '#ff5a5a',
});

/**
 * 街の上で NPC 同士が戦っているときの表示（頭上の HP バーと火花）の数値（ドット。街の倍率で描く）。
 * HP バーを順位と名前の札の上に出す関係：barLiftDots − barFrameDots ≥ NAMEPLATE_VIEW.liftDots + NAMEPLATE_VIEW.textSize / PIXEL.scale + 2
 * （今 42 − 1 = 41 ≥ 41）。
 * @type {{ barWidthDots: number, barHeightDots: number, barLiftDots: number, sparkMs: number, sparkDots: number, sparkLiftDots: number, barFrameDots: number, brawlPoses: readonly string[], brawlPoseMs: number, brawlSideShift: number }}
 */
export const STREET_FIGHT_VIEW = Object.freeze({
  /** HP バーの幅（ドット）。 */
  barWidthDots: 16,
  /** HP バーの高さ（ドット）。 */
  barHeightDots: 2,
  /** 足元から HP バーの下端までの高さ（ドット）。 */
  barLiftDots: 42,
  /** 当たりの火花を出しておく時間（ミリ秒。試合の経過時間で数える）。 */
  sparkMs: 300,
  /** 火花の四角の1辺（ドット）。 */
  sparkDots: 2,
  /** 足元から火花の中心までの高さ（ドット。体の高さ）。 */
  sparkLiftDots: 18,
  /** HP バーの枠の太さ（ドット。バーの外側にこの分だけ広げて描く）。 */
  barFrameDots: 1,
  /**
   * 殴り合う絵の並び（PERSON_POSES の鍵。1コマの絵だけ。歩き 'walk' は入れない）。
   * js/view/brawlPose.js が試合の経過時間で順に選ぶ。長さは1以上。
   */
  brawlPoses: Object.freeze(['attack', 'idle', 'straight', 'idle']),
  /** 殴り合う絵を1つ出しておく時間（ミリ秒。試合の経過時間で数える）。0 より大きくする。 */
  brawlPoseMs: 250,
  /** 組の中の添字 1 の人の絵の並びをずらすコマ数。初期値 1 では片方がパンチの間、もう片方は待機になり交互に打ち合って見える。 */
  brawlSideShift: 1,
});

/**
 * 街の画面の人の頭上の順位と名前の札（「3 COLT」）の表示の数値。
 * 文字の大きさと縁取りは論理座標のピクセル、高さは街のドット。
 * COIN_VIEW・STREET_FIGHT_VIEW の高さは、この札の上に来るように決める（それぞれの JSDoc の関係を守る）。
 * @type {{ textSize: number, liftDots: number, outlineWidth: number, textColor: string, playerTextColor: string, outlineColor: string }}
 */
export const NAMEPLATE_VIEW = Object.freeze({
  /** 文字の大きさ（論理座標のピクセル）。 */
  textSize: 10,
  /** 足元から文字の下端（基準線）までの高さ（ドット）。人の絵が 32 ドット。 */
  liftDots: 34,
  /** 文字の縁取りの太さ（論理座標のピクセル）。 */
  outlineWidth: 3,
  /** NPC の文字の色。 */
  textColor: '#ffffff',
  /** プレイヤーの文字の色。 */
  playerTextColor: '#ffe14d',
  /** 縁取りの色。 */
  outlineColor: '#000000',
});

/**
 * ゲーム内の時刻の数値。値は初期値で、遊びながら変える。
 * periodStartHours の鍵は js/rules/clock.js の PERIODS の値と同じ（DAY_TINT の鍵も同じ）。
 * periodStartHours は morning < noon < night の順（0〜23）に並べ、夜は night から翌日の morning まで（日をまたぐ）。
 * clock.js の periodOf・periodStamp はこの並びに頼る。
 * fastForwardStepMs を変えるときは、早回しで NPC が行き先を通り過ぎないよう
 * NPC.walkSpeed × fastForwardStepMs / 1000 ≤ 2 × NPC.arriveDots を守る（初期値では 40 × 100 / 1000 = 4 ≤ 2 × 2 = 4）。
 * @type {{ dayMs: number, startHour: number, periodStartHours: { morning: number, noon: number, night: number }, fastForwardStepMs: number }}
 */
export const CLOCK = Object.freeze({
  /** 一日（24時間）の長さ。実時間のミリ秒。 */
  dayMs: 360000,
  /** 起動したときの時（0〜23）。 */
  startHour: 7,
  /** 各時間帯の始まりの時（0〜23）。鍵は js/rules/clock.js の PERIODS の値と同じ。 */
  periodStartHours: Object.freeze({
    /** 朝の始まりの時。 */
    morning: 5,
    /** 昼の始まりの時。 */
    noon: 13,
    /** 夜の始まりの時（翌日の朝の始まりまで）。 */
    night: 21,
  }),
  /** 描画なしの早回しの1刻み（ミリ秒）。NPC が1刻みで歩く距離が到着の判定（2 × arriveDots）を飛び越えない長さにする。 */
  fastForwardStepMs: 100,
});

/**
 * 暮らし（回復・食べる・寝る・暗転・いない状態）の調整用の数値。値は初期値で、遊びながら変える。
 * 割合は最大HPに対する割合、hours はゲーム内の時間（時間）。
 * 食事は時間帯ごとに1回。eatHealRatio × 時間帯の数（3）と sleepHealRatio を合わせてやっと全快に届く釣り合いにする
 * （食べるだけ・寝るだけでは全快しない）。
 * npcSleepHpRatio は npcHungryHpRatio より小さくする（同じか大きいと、NPC がダイナーへ向かう分岐に入らない）。
 * @type {{ eatHealRatio: number, eatHours: number, sleepHealRatio: number, sleepHours: number, knockoutHours: number, wakeHpRatio: number, entranceDots: number, npcHungryHpRatio: number, npcSleepHpRatio: number, errandMaxMs: number }}
 */
export const LIVING = Object.freeze({
  /** 食べて回復するHPの、最大HPに対する割合。 */
  eatHealRatio: 0.2,
  /** 食べるのにかかるゲーム内の時間（時間）。プレイヤーの暗転の一言もこの値から作る。 */
  eatHours: 1,
  /** 寝て回復するHPの、最大HPに対する割合。 */
  sleepHealRatio: 0.6,
  /** 寝ていなくなるゲーム内の時間（時間）。寝ると時刻がこの分だけ進む。プレイヤーの暗転の一言もこの値から作る。 */
  sleepHours: 8,
  /** 戦闘で倒れたあと、いない状態で過ごすゲーム内の時間（時間）。プレイヤーの暗転の一言もこの値から作る。 */
  knockoutHours: 12,
  /** 暗転から目覚めたときのHPの、最大HPに対する割合。 */
  wakeHpRatio: 0.5,
  /** 入口に立っていると見なす距離（ドット）。 */
  entranceDots: 12,
  /** NPC が食べに行くHPの割合。最大HPに対してこれより低ければ食べに行く。 */
  npcHungryHpRatio: 0.8,
  /** NPC が時間帯を問わず寝に行くHPの割合。最大HPに対してこれより低ければ寝に行く。npcHungryHpRatio より小さくする。 */
  npcSleepHpRatio: 0.5,
  /** NPC が入口に着けないとき、その場でいなくなるまでの時間（ミリ秒）。 */
  errandMaxMs: 90000,
});

/**
 * 時間帯ごとの街の色合い（画面に重ねる色と濃さ）。鍵は js/rules/clock.js の PERIODS の値と同じ。
 * 初期値で、遊びながら変える。
 * @type {{ morning: { color: string, alpha: number }, noon: { color: string, alpha: number }, night: { color: string, alpha: number } }}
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
  /** 夜。暗い。 */
  night: Object.freeze({
    /** 重ねる色。 */
    color: '#0b1a4a',
    /** 濃さ（0〜1）。 */
    alpha: 0.5,
  }),
});

/**
 * 横画面（戦闘とズーム）の空の数値。初期値で、遊びながら変える。単位：時間（ゲーム内）・論理座標のピクセル・個。
 * colors の鍵は js/rules/clock.js の PERIODS の値と同じ。色の初期値は DAY_TINT を重ねた後の見た目で朝・昼・夜が見分けられるように選ぶ。
 * 値の関係：2 × blendHours は最も短い時間帯の長さより短くする（今 2 < 8。隣の境目の移りと重ならない。skyBlend の「いちばん近い区切りだけを見る」作りがこれに頼る）。
 * bandCount は 1 以上の整数。arcHalfWidth は SCREEN.width / 2 以下。arcTopY は戦闘の表示（上端から約 72 ピクセル）より下。
 * stars.fieldHeight は BATTLE_VIEW.footY × BATTLE_VIEW.scale 以下。
 * devBattleHour は朝の始まり〜夜の始まりの中で、境目の前後 blendHours に入らない時刻にする。
 * @type {{ colors: { morning: { top: string, bottom: string }, noon: { top: string, bottom: string }, night: { top: string, bottom: string } }, blendHours: number, bandCount: number, arcHalfWidth: number, arcTopY: number, arcMinRise: number, arcBelowHorizon: number, starColor: string, stars: { count: number, stepX: number, stepY: number, fieldHeight: number }, devBattleHour: number }}
 */
export const SKY = Object.freeze({
  /** 時間帯ごとの空の色（画面の上の色 top と地平の色 bottom）。 */
  colors: Object.freeze({
    /** 朝。明るい水色に淡い橙。 */
    morning: Object.freeze({ top: '#6fb8ec', bottom: '#ffc890' }),
    /** 昼。青い空。 */
    noon: Object.freeze({ top: '#2a78d6', bottom: '#9ad0f2' }),
    /** 夜。黒に近い色から紺。 */
    night: Object.freeze({ top: '#03060f', bottom: '#142050' }),
  }),
  /** 時間帯の境目の前後それぞれ、空の色が移るゲーム内の時間（時間）。 */
  blendHours: 1,
  /** 地平までの色の移りを描く帯の数（個）。1 なら上の色だけ。 */
  bandCount: 6,
  /** 太陽・月の弧の横の半分の幅（論理座標のピクセル）。 */
  arcHalfWidth: 400,
  /** 弧の頂上の太陽・月の中心の y の上限（論理座標のピクセル）。 */
  arcTopY: 120,
  /** 地平から弧の頂上までの最小の高さ（論理座標のピクセル）。 */
  arcMinRise: 48,
  /** 弧の端を地平より下にずらす量（論理座標のピクセル）。 */
  arcBelowHorizon: 12,
  /** 星の色。 */
  starColor: '#fff6d8',
  /** 星の数と並びを決める値。 */
  stars: Object.freeze({
    /** 星の数（個）。 */
    count: 40,
    /** x の並びを決める歩幅（小数部分が y の歩幅と重ならない無理数に近い値）。 */
    stepX: 0.7548776662,
    /** y の並びを決める歩幅。 */
    stepY: 0.5698402910,
    /** 星を置く範囲の高さ（論理座標のピクセル）。 */
    fieldHeight: 448,
  }),
  /** 開発用の起動方法 ?battle の空の時刻（0〜23）。 */
  devBattleHour: 17,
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
