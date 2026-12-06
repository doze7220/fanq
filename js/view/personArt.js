/**
 * 責務: 人の絵（右向き・1種類の体型）のドット絵のデータと、色の役の文字の決まり。
 * 絵の形は js/view/pixelArt.js の PixelArt（rows・anchor）。人の体の色は js/view/personLooks.js の lookPalette、足元の目印の色は PLAYER_MARKER_PALETTE が決める。
 * 種類（動き）を足すときは、ここの PERSON_POSES と js/scenes/poseGalleryScene.js の並びに書き足す（戦闘で使うなら js/view/fighterView.js の表と FIGHTER_POSE_KEYS も）。
 */

/**
 * 色の役の文字の決まり。人の絵（PERSON_POSES）の rows に使ってよい文字と、その役。
 *   h 髪、s 肌、j 上着、p ズボン（見た目の番号ごとに変わる。js/view/personLooks.js の PERSON_LOOKS の鍵と同じ）、
 *   o 輪郭、e 目、b 靴、w 白（歯・汗・ハイライトなど）（全員に共通。PERSON_COMMON_COLORS の鍵と同じ）。
 *   '.' は透明。
 * 文字を足す・変えるときは js/view/personLooks.js の表の鍵も合わせる（lookPalette が両方を合わせたパレットを作る）。
 * @type {Readonly<Record<string, string>>}
 */
export const PERSON_COLOR_ROLES = Object.freeze({
  h: 'hair',
  s: 'skin',
  j: 'jacket',
  p: 'pants',
  o: 'outline',
  e: 'eye',
  b: 'shoes',
  w: 'white'
});

/**
 * 人の絵の動きごとのドット絵のデータ（右向き。左向きは焼き付けるときに左右逆に読む）。
 * 基本は 24x32 ドット・anchor は足元の中央の下端（x 12・y 32）。向きは右。
 *   idle 待機、walk の2コマ（[0] 足を前後に開いた形、[1] 足を閉じた形）、attack ジャブ（拳の先が足元の中央から 12 ドット）、
 *   straight ストレートの出・戻り（anchor 8,32。上半身を前のめりに腕をまっすぐ伸ばした形。拳の先が足元の中央から 16 ドット）、
 *   windup ストレートの振りかぶり（anchor 14,32。拳を左に引き足を右へ寄せたので、足元の中央が x 14）、guard ガード、
 *   flinch のけぞり（頭を後ろへ引き腕を前にした形）、stagger よろけ（上体を後ろへ反らし片足が浮き腕が泳ぐ形）、down ダウン（36x13、anchor 18,13。寝た形）。
 * 拳の先の、足元の中央からの距離は js/tuning.js の PUNCH の reach ＋ BATTLE.bodyHalfWidth と同じにする（jab は attack、straight は straight）。
 * @type {Readonly<{idle: object, walk: ReadonlyArray<object>, attack: object, straight: object, windup: object, guard: object, flinch: object, stagger: object, down: object}>}
 */
export const PERSON_POSES = Object.freeze({
  idle: Object.freeze({
    rows: [
      '........................',
      '.........oooooooo.......',
      '........ohhhhhhhho......',
      '........ohhhhhhhho......',
      '........ohhhhhhhho......',
      '........ohhhssssso......',
      '........ohhhssesso......',
      '........ohhhssesso......',
      '........osshssssso......',
      '........osssssooso......',
      '........osssssssso......',
      '........oooosssoo.......',
      '.......ojjjjjjjjo.......',
      '.......ojjjjjjjjo.......',
      '.......ojjjjojjjo.......',
      '.......ojjjjojjjo.......',
      '.......ojjjjojjjo.......',
      '.......ojjjjojjjo.......',
      '.......ojjjjojjjo.......',
      '.......ojjjjojjjo.......',
      '.......ojjssjjjjo.......',
      '.......oppssppppo.......',
      '.......oppppppppo.......',
      '........opppopppo.......',
      '........opppopppo.......',
      '........opppopppo.......',
      '........opppopppo.......',
      '........opppopppo.......',
      '........opppopppoo......',
      '.......obbbbobbbbbo.....',
      '.......obbbbobbbbbo.....',
      '........oooo.ooooo......'
    ],
    anchor: { x: 12, y: 32 }
  }),
  walk: Object.freeze([
    Object.freeze({
      rows: [
        '........................',
        '.........oooooooo.......',
        '........ohhhhhhhho......',
        '........ohhhhhhhho......',
        '........ohhhhhhhho......',
        '........ohhhssssso......',
        '........ohhhssesso......',
        '........ohhhssesso......',
        '........osshssssso......',
        '........osssssooso......',
        '........osssssssso......',
        '........oooosssoo.......',
        '.....ooojjjjjjjjo.......',
        '....ojjjjjjjjjjjo.......',
        '....ojjjjjjojjjjo.......',
        '....ojjjjjjojjjjo.......',
        '....ojjjjjjojjjjo.......',
        '....ojjjjjjojjjjo.......',
        '....ojjjjjjojjjjo.......',
        '.....ossjjjojjjjo.......',
        '.....ossjjjjjssjo.......',
        '......oopppppsspo.......',
        '.......opppppppppo......',
        '.......opppooopppo......',
        '.......opppo.opppo......',
        '.......opppo.opppo......',
        '.......opppo.opppo......',
        '.......opppo.opppo......',
        '.....ooopppo.opppooo....',
        '....obbbbbbo.obbbbbbo...',
        '....obbbbbbo.obbbbbbo...',
        '.....oooooo...oooooo....'
      ],
      anchor: { x: 12, y: 32 }
    }),
    Object.freeze({
      rows: [
        '.........oooooooo.......',
        '........ohhhhhhhho......',
        '........ohhhhhhhho......',
        '........ohhhhhhhho......',
        '........ohhhssssso......',
        '........ohhhssesso......',
        '........ohhhssesso......',
        '........osshssssso......',
        '........osssssooso......',
        '........osssssssso......',
        '........oooosssoo.......',
        '.......ojjjjjjjjo.......',
        '.......ojjjjjjjjo.......',
        '.......ojjjojjjjo.......',
        '.......ojjjojjjjo.......',
        '.......ojjjojjjjo.......',
        '.......ojjjojjjjo.......',
        '.......ojjjojjjjo.......',
        '.......ojjjojjjjo.......',
        '.......ojjjjjssjo.......',
        '.......opppppsspo.......',
        '.......oppppppppo.......',
        '........oopppppo........',
        '.........opppppo........',
        '.........oppoppo........',
        '.........oppoppo........',
        '.........oppoppo........',
        '.........oppoppo........',
        '.........oppoppo........',
        '........obbbbbbbo.......',
        '........obbbbbbbo.......',
        '.........ooooooo........'
      ],
      anchor: { x: 12, y: 32 }
    })
  ]),
  attack: Object.freeze({
    rows: [
      '........................',
      '........................',
      '..........oooooooo......',
      '.........ohhhhhhhho.....',
      '.........ohhhhhhhho.....',
      '.........ohhhhhhhho.....',
      '.........ohhhssssso.....',
      '.........ohhhssesso.....',
      '.........ohhhssesso.....',
      '.........osshssssso.....',
      '.........osssssooso.....',
      '.........osssssssso.....',
      '.........oooosssoo..ooo.',
      '.......oojjjjjjjjooossso',
      '......ojjjjjjjjjjjjjssso',
      '......ojjjjjjjjjjjjjssso',
      '......ojjjjjjjjjjjjjssso',
      '......ojjjjjjjjjjooossso',
      '......ojjjjjjjjjjo..ooo.',
      '......ossjjjjjjjjo......',
      '......ossjjjjjjjjo......',
      '.......oojjjjjjjjo......',
      '........oppppppppo......',
      '.......oppppppppppo.....',
      '.......opppoooppppo.....',
      '.......opppo.oppppo.....',
      '.......opppo.oppppo.....',
      '.......opppo.oppppo.....',
      '.....ooopppo.oppppoo....',
      '....obbbbbbo.obbbbbbo...',
      '....obbbbbbo.obbbbbbo...',
      '.....oooooo...oooooo....'
    ],
    anchor: { x: 12, y: 32 }
  }),
  straight: Object.freeze({
    rows: [
      '........................',
      '........................',
      '........................',
      '............oooooooo....',
      '...........ohhhhhhhho...',
      '...........ohhhhhhhho...',
      '...........ohhhhhhhho...',
      '...........ohhhssssso...',
      '...........ohhhssesso...',
      '...........ohhhssesso...',
      '...........osshssssso...',
      '...........osssssooso...',
      '...........osssssssso...',
      '...........oooosssoo....',
      '.......oojjjjjjjjooooooo',
      '......ojjjjjjjjjjjjjssso',
      '......ojjjjjjjjjjjjjssso',
      '......ojjjjjjjjjjjjjssso',
      '......ojjjjjjjjjjooooooo',
      '......ossjjjjjjjjo......',
      '......ossjjjjjjjjo......',
      '.....oooojjjjjjjjo......',
      '....oppppppppooooo......',
      '...oppppppppppo.........',
      '...opppoooppppo.........',
      '...opppo.oppppo.........',
      '...opppo.oppppo.........',
      '...opppo.oppppo.........',
      '.ooopppo.oppppoo........',
      'obbbbbbo.obbbbbbo.......',
      'obbbbbbo.obbbbbbo.......',
      '.oooooo...oooooo........'
    ],
    anchor: { x: 8, y: 32 }
  }),
  windup: Object.freeze({
    rows: [
      '........................',
      '.ooooo..................',
      'ossssso.oooooooo........',
      'osssssoohhhhhhhho.......',
      'osssssoohhhhhhhho.......',
      'osssssoohhhhhhhho.......',
      'osssssjohhhssssso.......',
      '.oojjjjohhhssesso.......',
      '..ojjjjohhhssesso.......',
      '..ojjjjosshssssso.......',
      '..ojjjjosssssooso.......',
      '..ojjjjjjjjssssso.......',
      '..ojjjjjjjjsssoo........',
      '...oooojjjjjjjjooooooo..',
      '......ojjjjjjjjjjjjssso.',
      '......ojjjjjjjjjjjjssso.',
      '......ojjjjjjjjjjjjssso.',
      '......ojjjjjjjjooooooo..',
      '.......ojjjjjjjjo.......',
      '.......ojjjjjjjjo.......',
      '........ojjjjjjjjo......',
      '.........ojjjjjjjjo.....',
      '.........oppppppppoo....',
      '.........oppppppppppo...',
      '.........opppoooppppo...',
      '.........opppo.oppppo...',
      '.........opppo.oppppo...',
      '.........opppo.oppppo...',
      '.......ooopppo.oppppoo..',
      '......obbbbbbo.obbbbbbo.',
      '......obbbbbbo.obbbbbbo.',
      '.......oooooo...oooooo..'
    ],
    anchor: { x: 14, y: 32 }
  }),
  guard: Object.freeze({
    rows: [
      '........................',
      '........................',
      '........................',
      '.........oooooooo.......',
      '........ohhhhhhhho......',
      '........ohhhhhhhhoo.....',
      '........ohhhhhssssso....',
      '........ohhhssssssso....',
      '........ohhhssssssso....',
      '........ohhhsjssssso....',
      '........osshsjssssso....',
      '........ossssjojjoo.....',
      '........ossssjojjo......',
      '........oooosjojjo......',
      '.......ojjjjjjojjo......',
      '......ojjjjjjjojjo......',
      '......ojjjjjjjjjjo......',
      '......ojjjjjjjjjo.......',
      '......ojjjjjjjjjo.......',
      '......ojjjjjjjjjo.......',
      '......osssjjjjjjo.......',
      '......osssjjjjjjo.......',
      '.......oppppppppoo......',
      '.......oppppppppppo.....',
      '.......opppoooppppo.....',
      '.......opppo.oppppo.....',
      '.......opppo.oppppo.....',
      '.......opppo.oppppo.....',
      '.....ooopppo.oppppoo....',
      '....obbbbbbo.obbbbbbo...',
      '....obbbbbbo.obbbbbbo...',
      '.....oooooo...oooooo....'
    ],
    anchor: { x: 12, y: 32 }
  }),
  flinch: Object.freeze({
    rows: [
      '........................',
      '.....oooooooo...........',
      '....ohhhhhhhho..........',
      '....ohhhhhhhho..........',
      '....ohhhhhhhho..........',
      '....ohhhssssso..........',
      '....ohhhsoooso....ooo...',
      'ooo.ohhhssssso...ossso..',
      'sssoosshsswosooooossso..',
      'sssoosssssoosjjjjjssso..',
      'sssjjjsssssssjjjjjssso..',
      'ojjjjjoosssoojjjjjooo...',
      'ojjjjjjjjjjjjjjjjjo.....',
      'ojjjjjjjjjjjjjoooo......',
      '.ooooojjjjjjjjo.........',
      '.....ojjjjjjjjo.........',
      '.....ojjjjjjjjo.........',
      '.....ojjjjjjjjo.........',
      '.....ojjjjjjjjo.........',
      '.....ojjjjjjjjo.........',
      '.....ojjjjjjjjo.........',
      '......oppppppppo........',
      '......opppppppppo.......',
      '......opppooppppo.......',
      '......opppooppppooo.....',
      '......opppoopppppppo....',
      '......opppoopppppppo....',
      '......opppo.oooppppoo...',
      '....ooopppo...opbbbbbo..',
      '...obbbbbbo....obbbbbo..',
      '...obbbbbbo.....ooooo...',
      '....oooooo..............'
    ],
    anchor: { x: 12, y: 32 }
  }),
  stagger: Object.freeze({
    rows: [
      '........................',
      '...w....................',
      '....oooooooo............',
      '...ohhhhhhhho...........',
      '...ohhhhhhhho..w........',
      '...ohhhhhhhho...........',
      '...ohhhssssso...........',
      '...ohhhsseeso...........',
      '...osshssssso...........',
      '...osssssooso...........',
      '...osssssssso...........',
      '....oooosssoo...........',
      '.....ojjjjjjjjo...ooo...',
      '....ojjjjjjjjjjjjjssso..',
      '....ojjjjjjjjjjo..oooo..',
      '.osssjjjjjjjjjo.........',
      '.osssjjjjjjjjjo.........',
      '..ooojjjjjjjjo..........',
      '.......ojjjjjjo.........',
      '.......oppppppo.........',
      '.......opppppppo........',
      '.......opppopppoo.......',
      '.......opppo.opppoo.....',
      '.......opppo..opppoo....',
      '.......opppo...opppbbo..',
      '.......opppo....obbbbo..',
      '.......opppo....oooooo..',
      '.......opppo............',
      '.......opppo............',
      '.......opppo............',
      '......obbbbbo...........',
      '......ooooooo...........'
    ],
    anchor: { x: 12, y: 32 }
  }),
  down: Object.freeze({
    rows: [
      '....................................',
      '....................................',
      '..........................oooooooo..',
      'oooo.......ooooooooooooooohhhhhhhho.',
      'bbbbooooooojjjjjjjjjjjjjjjhhhhhhhho.',
      'bbbbpppppppjjoooooooooojjjhhhhhhhho.',
      'bbbbpppppppjjjjjjjjjjjjjjjhhhssssso.',
      'bbbbpppppppjjjjjjjjjjjjjjjhhhsoooso.',
      'bbbbpppppppjjjjjjjjjjjjjjjhhhssssso.',
      'bbbbppppppppppppppppppppppsssssooso.',
      'bbbbooooooojjjjjjjjjjjjjjjsssssssso.',
      'oooo.......oooojjjjjjjjjjssssooooo..',
      '...............oooooooooooooo.......'
    ],
    anchor: { x: 18, y: 13 }
  })
});

/**
 * プレイヤーの足元の目印（黄色の輪。16x6 ドット、anchor は輪の中央 8,3）。体より先に足元の点に輪の中央を合わせて描く。
 * 色は人の色の役の文字ではなく、専用のパレット PLAYER_MARKER_PALETTE で決める。
 * @type {Readonly<{rows: string[], anchor: {x: number, y: number}}>}
 */
export const PLAYER_MARKER = Object.freeze({
  rows: [
    '....yyyyyyyy....',
    '..yyy......yyy..',
    '.yy..........yy.',
    '.yy..........yy.',
    '..yyy......yyy..',
    '....yyyyyyyy....'
  ],
  anchor: { x: 8, y: 3 }
});

/**
 * PLAYER_MARKER 専用のパレット。文字 → 色（'#rrggbb'）。
 * @type {Readonly<Record<string, string>>}
 */
export const PLAYER_MARKER_PALETTE = Object.freeze({
  y: '#ffd400'
});
