/**
 * @fileoverview 責務: 音声バッファの保持、SE と BGM の再生と停止、音量の管理、AudioContext の再開（最初の入力と、ブラウザが止めたあとの入力での再開）。
 * Assets 専用の decodeSound / buildSound / buildSong / storeSound も本ファイルで公開する（oz/index.js からは公開しない）。
 * 他のエンジンモジュールを import しない。
 */

/**
 * 流れている BGM の情報。時刻は context.currentTime の秒。
 * 後ろの4つは最後に予定したフェードの内容。
 * @typedef {Object} BgmVoice
 * @property {string} name 曲の名前
 * @property {AudioBufferSourceNode} source 再生中のソース
 * @property {GainNode} gainNode その曲専用のフェード用 gain
 * @property {number} fromLevel フェードの開始レベル
 * @property {number} toLevel フェードの終了レベル
 * @property {number} startTime フェードの開始時刻
 * @property {number} endTime フェードの終了時刻
 */

/**
 * 曲のバッファのループの位置。位置は点の数。
 * @typedef {Object} LoopPoints
 * @property {number} loopStartFrame 繰り返す範囲の始まり（終わりはバッファの終わり）
 * @property {number} seamFrame 曲としてのループの終わり
 */

/**
 * 鳴っている効果音1つ分のノード。playSe が作り、鳴り終わるか stopSe で止めるまで持つ。
 * @typedef {Object} SeVoice
 * @property {AudioBufferSourceNode} source 再生中のソース
 * @property {GainNode} gainNode その音専用の、止めるときに下げる gain（ふだんは 1）
 */

/** stopSe が効果音を 0 まで下げてから止めるまでの秒数（急に止めるとプツッと鳴るため） */
const SE_STOP_SECONDS = 0.02;

/** @type {AudioContext | null} 最初の音の読み込み（デコードか波形の受け取り）で作る */
let context = null;
/** @type {GainNode | null} */
let masterGain = null;
/** @type {GainNode | null} */
let bgmGain = null;
/** @type {GainNode | null} */
let seGain = null;
/** 最初の入力を受け取ったか */
let inputSeen = false;
/** AudioContext が一度でも running になったか（いったん true になったら戻さない） */
let wasRunning = false;
/** @type {Map<string, AudioBuffer | null>} null はロードの失敗 */
const buffers = new Map();
/** @type {WeakMap<AudioBuffer, LoopPoints>} 曲（buildSong）のバッファだけが持つ、ループの位置 */
const loopPoints = new WeakMap();
/** 音量の値（gain.value は32bit 浮動小数なので、読み取りにはこちらを使う） */
const volumes = { master: 1, bgm: 1, se: 1 };
/** @type {BgmVoice | null} */
let currentBgm = null;
/** @type {Set<SeVoice>} 鳴っていて、まだ止めていない効果音 */
const seVoices = new Set();

/** 再開用に登録するイベントの種類 */
const GESTURE_TYPES = ['pointerdown', 'pointerup', 'keydown'];

/**
 * 最初の入力の記録と AudioContext の再開を行うイベントハンドラ。
 * ブラウザのイベントの中で呼ばれるので、入力の記録と resume() の呼び出し（resumeContext）だけを行い、シーンの処理は呼ばない。
 * @param {Event} e 入力イベント
 * @returns {void}
 */
function onGesture(e) {
  if (e.type === 'keydown' && /** @type {KeyboardEvent} */ (e).code === 'Escape') return;
  inputSeen = true;
  if (context) resumeContext();
}

/**
 * AudioContext の resume を呼び、完了後に解除の条件を確認する。
 * このファイルの外で `resume()` を呼ばない。このファイルでも、AudioContext の resume() を呼ぶのはこの関数だけで、呼ぶのは、入力のイベントの中（onGesture）と、
 * 最初の入力の後に AudioContext を作ったとき（createContext。Assets が音を読み込むときの decodeSound・buildSound・buildSong から呼ばれる）の2か所。
 * @returns {void}
 */
function resumeContext() {
  context.resume().then(removeGestureListenersIfDone, () => {});
}

/**
 * 入力を受け取り、かつ running なら再開用のイベントを解除する。
 * running になったことは wasRunning にも記録する。
 * @returns {void}
 */
function removeGestureListenersIfDone() {
  if (context.state === 'running') wasRunning = true;
  if (inputSeen && context.state === 'running') removeGestureListeners();
}

/**
 * 再開用のイベントを window に capture で登録する。登録済みなら二重にはならない。
 * Input の入力の配信はフレームの中で行われ、そこからはブラウザの自動再生制限を解除できない。そのため Sound は Input を経由せず
 * （Input.js を import せず）、自分で入力のイベントを登録し、そのイベントの中で AudioContext を再開する。
 * モジュールの読み込み時にも呼ぶので、Sound は読み込んだだけで window を使う（自動テストの対象にするときは、登録の時期を検討する）。
 * @returns {void}
 */
function addGestureListeners() {
  for (const type of GESTURE_TYPES) {
    window.addEventListener(type, onGesture, { capture: true });
  }
}

/**
 * 再開用のイベントを window から解除する。
 * @returns {void}
 */
function removeGestureListeners() {
  for (const type of GESTURE_TYPES) {
    window.removeEventListener(type, onGesture, { capture: true });
  }
}

/**
 * AudioContext の statechange のハンドラ。running なら解除の条件を確認し、
 * running でも closed でもなければ（suspended・interrupted など）再開用のイベントを登録し直す。
 * この関数は resume() を呼ばない（再開は、登録し直した入力のイベントの中で行う）。
 * @returns {void}
 */
function onStateChange() {
  if (context.state === 'running') {
    removeGestureListenersIfDone();
  } else if (context.state !== 'closed') {
    addGestureListeners();
  }
}

addGestureListeners();

/**
 * AudioContext と音量用の GainNode を作る。作れなければ例外を投げる。
 * このファイルの外で `AudioContext` を作らない（作るのはこの関数だけ）。呼ぶのは、まだ無いときの decodeSound・buildSound・buildSong だけ。
 * @returns {void}
 */
function createContext() {
  if (typeof window.AudioContext !== 'function') {
    throw new Error('AudioContext が使えません');
  }
  const ctx = new window.AudioContext();
  const master = ctx.createGain();
  const bgm = ctx.createGain();
  const se = ctx.createGain();
  master.gain.value = volumes.master;
  bgm.gain.value = volumes.bgm;
  se.gain.value = volumes.se;
  bgm.connect(master);
  se.connect(master);
  master.connect(ctx.destination);
  context = ctx;
  ctx.addEventListener('statechange', onStateChange);
  if (ctx.state === 'running') wasRunning = true;
  masterGain = master;
  bgmGain = bgm;
  seGain = se;
  if (inputSeen) resumeContext();
}

/**
 * 音声ファイルのデータをデコードする（Assets 専用）。
 * ファイルの読み込みはしない（Assets が読み込んだデータを受け取ってデコードする）。AudioContext がまだ無ければ、初回に作る（createContext）。
 * @param {ArrayBuffer} arrayBuffer 音声ファイルの中身
 * @returns {Promise<AudioBuffer>} デコード結果。AudioContext が使えなければ reject する
 */
export function decodeSound(arrayBuffer) {
  try {
    if (!context) createContext();
    return Promise.resolve(context.decodeAudioData(arrayBuffer));
  } catch (error) {
    return Promise.reject(error);
  }
}

/**
 * 計算した波形から1チャンネルの AudioBuffer を作る（Assets 専用）。保存はしない（保存は storeSound）。
 * 波形の計算はしない（呼ぶ側が渡す render が行う）。端末の点の数で計算させるので、鳴らすときの変換が入らない。
 * AudioContext がまだ無ければ、初回に作る（createContext）。
 * @param {(sampleRate: number) => Float32Array} render 1秒の点の数を受け取り、波形（1点以上）を返す関数
 * @returns {AudioBuffer} 波形を写したバッファ
 * @throws {Error} AudioContext が使えない場合。render が投げた例外もそのまま投げる
 */
export function buildSound(render) {
  if (!context) createContext();
  return createSampleBuffer(render(context.sampleRate));
}

/**
 * 計算した曲の波形から AudioBuffer を作り、ループの位置を覚える（Assets 専用）。保存はしない（保存は storeSound）。
 * buildSound と同じく、波形の計算はしない。ここで作ったバッファを playBgm すると、ループの位置で繰り返す。
 * @param {(sampleRate: number) => { samples: Float32Array, loopStartFrame: number, seamFrame: number }} render
 *   1秒の点の数を受け取り、波形（1点以上）とループの位置（点の数）を返す関数。繰り返す範囲の終わりは波形の終わり
 * @returns {AudioBuffer} 波形を写したバッファ
 * @throws {Error} AudioContext が使えない場合。render が投げた例外もそのまま投げる
 */
export function buildSong(render) {
  if (!context) createContext();
  const { samples, loopStartFrame, seamFrame } = render(context.sampleRate);
  const buffer = createSampleBuffer(samples);
  loopPoints.set(buffer, { loopStartFrame, seamFrame });
  return buffer;
}

/**
 * 波形を写した1チャンネルの AudioBuffer を作る。AudioContext を作った後に呼ぶ。
 * @param {Float32Array} samples 波形（1点以上）
 * @returns {AudioBuffer} バッファ
 */
function createSampleBuffer(samples) {
  const buffer = context.createBuffer(1, samples.length, context.sampleRate);
  buffer.copyToChannel(samples, 0);
  return buffer;
}

/**
 * デコード結果や buildSound・buildSong の結果（またはロード失敗を表す null）を名前で保存する（Assets 専用）。
 * @param {string} name 音の名前
 * @param {AudioBuffer | null} buffer 保存するバッファ。失敗なら null
 * @returns {void}
 */
export function storeSound(name, buffer) {
  buffers.set(name, buffer);
}

/**
 * 名前がロード済み（失敗を含む）か確認し、バッファを返す。
 * @param {string} name 音の名前
 * @param {string} apiName エラー文面に使うAPI名
 * @returns {AudioBuffer | null} バッファ。ロード失敗なら null
 */
function requireSound(name, apiName) {
  if (!buffers.has(name)) {
    throw new Error(
      `[oz] ${apiName}: "${name}" はロードされていません（一覧にない名前か、ロードが終わっていません）`,
    );
  }
  return buffers.get(name);
}

/**
 * options から fadeMs を検証して秒に変換する。
 * @param {{ fadeMs?: number } | undefined} options 指定オプション
 * @param {string} apiName エラー文面に使うAPI名
 * @returns {number} フェードの秒数
 */
function readFadeSeconds(options, apiName) {
  const fadeMs = options?.fadeMs;
  if (fadeMs === undefined) return 0;
  if (typeof fadeMs !== 'number' || !Number.isFinite(fadeMs) || fadeMs < 0) {
    throw new RangeError(`[oz] ${apiName}: fadeMs は0以上の有限数で指定してください: ${String(fadeMs)}`);
  }
  return fadeMs / 1000;
}

/**
 * options から beforeLoopEndMs（ループの終わりの何ミリ秒手前から鳴らすか）を検証する。
 * @param {{ beforeLoopEndMs?: number } | undefined} options 指定オプション
 * @param {string} apiName エラー文面に使うAPI名
 * @returns {number | undefined} ミリ秒。書かれていなければ undefined
 */
function readBeforeLoopEndMs(options, apiName) {
  const ms = options?.beforeLoopEndMs;
  if (ms === undefined) return undefined;
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) {
    throw new RangeError(`[oz] ${apiName}: beforeLoopEndMs は0以上の有限数で指定してください: ${String(ms)}`);
  }
  return ms;
}

/**
 * options から rate（再生速度）を検証する。
 * @param {{ rate?: number } | undefined} options 指定オプション
 * @param {string} apiName エラー文面に使うAPI名
 * @returns {number} 再生速度（省略時は 1）
 */
function readRate(options, apiName) {
  const rate = options?.rate;
  if (rate === undefined) return 1;
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    throw new RangeError(`[oz] ${apiName}: rate は0より大きい有限数で指定してください: ${String(rate)}`);
  }
  return rate;
}

/**
 * 記録から曲の現在のレベル（0〜1）を直線の式で計算する。
 * @param {BgmVoice} voice 曲の情報
 * @param {number} now context.currentTime
 * @returns {number} 現在のレベル
 */
function currentLevel(voice, now) {
  if (voice.endTime <= voice.startTime) return voice.toLevel;
  const t = Math.min(1, Math.max(0, (now - voice.startTime) / (voice.endTime - voice.startTime)));
  return voice.fromLevel + (voice.toLevel - voice.fromLevel) * t;
}

/**
 * 曲をフェードアウトして停止を予定する。
 * @param {BgmVoice} voice 曲の情報
 * @param {number} seconds フェードの秒数
 * @returns {void}
 */
function fadeOutAndStop(voice, seconds) {
  const now = context.currentTime;
  const level = currentLevel(voice, now);
  const gain = voice.gainNode.gain;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(level, now);
  if (seconds > 0) gain.linearRampToValueAtTime(0, now + seconds);
  voice.source.stop(now + seconds);
}

/**
 * ループの終わりの手前から鳴らすときの、始める位置を求める。
 * ループの終わりは、曲（buildSong）のバッファでは seamFrame、ほかのバッファではバッファの終わり。
 * 手前の長さがループ1回分より長ければ曲の頭、求めた位置がバッファの終わり以上なら繰り返す範囲の始まりを返す。
 * @param {AudioBuffer} buffer 曲のバッファ
 * @param {number} ms ループの終わりの何ミリ秒手前か（0以上）
 * @returns {number} 始める位置（点の数。途中の点を読むと音が鈍るので整数にする）
 */
function startFrameBeforeLoopEnd(buffer, ms) {
  const { loopStartFrame, seamFrame } = loopPoints.get(buffer) ?? { loopStartFrame: 0, seamFrame: buffer.length };
  const before = Math.round((ms * buffer.sampleRate) / 1000);
  if (before > buffer.length - loopStartFrame) return 0;
  const frame = seamFrame - before;
  return frame >= buffer.length ? loopStartFrame : frame;
}

/**
 * 新しい曲を始める。
 * @param {string} name 曲の名前
 * @param {AudioBuffer} buffer 曲のバッファ
 * @param {number} seconds フェードインの秒数
 * @param {number | undefined} beforeLoopEndMs ループの終わりの何ミリ秒手前から鳴らすか。undefined なら曲の頭から
 * @returns {BgmVoice} 始めた曲の情報
 */
function startBgm(name, buffer, seconds, beforeLoopEndMs) {
  const now = context.currentTime;
  const source = context.createBufferSource();
  const gainNode = context.createGain();
  source.buffer = buffer;
  source.loop = true;
  const points = loopPoints.get(buffer);
  if (points) {
    source.loopStart = points.loopStartFrame / buffer.sampleRate;
    // 繰り返す範囲の終わりは、必ずバッファの終わりにする。点の数を秒に直すと丸めが入り、
    // 途中に置くと範囲の外の点が1点余分に読まれることがあるため。
    source.loopEnd = buffer.duration;
  }
  source.connect(gainNode);
  gainNode.connect(bgmGain);
  source.onended = () => {
    source.disconnect();
    gainNode.disconnect();
  };
  const voice = { name, source, gainNode, fromLevel: 1, toLevel: 1, startTime: now, endTime: now };
  if (seconds > 0) {
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(1, now + seconds);
    voice.fromLevel = 0;
    voice.endTime = now + seconds;
  }
  if (beforeLoopEndMs === undefined) source.start();
  else source.start(0, startFrameBeforeLoopEnd(buffer, beforeLoopEndMs) / buffer.sampleRate);
  return voice;
}

/**
 * 音量の値を検証する。
 * @param {*} value 設定する値
 * @param {string} apiName エラー文面に使うプロパティ名
 * @returns {void}
 */
function assertVolume(value, apiName) {
  if (typeof value !== 'number' || !(value >= 0 && value <= 1)) {
    throw new RangeError(`[oz] ${apiName}: 0以上1以下の数値で指定してください: ${String(value)}`);
  }
}

/**
 * 音の再生と音量を担う公開オブジェクト。インスタンスは作らずに使う。
 * BGM の状態遷移（ピンチなどの判定）は持たない。どの曲をいつ流すかはゲーム側が決め、playBgm・stopBgm を呼ぶ。
 */
export const Sound = {
  /**
   * SE を1回鳴らす。同じ SE を重ねて鳴らせる。最初の入力より前と、
   * ブラウザが音を止めている間は何もしない。
   * @param {string} name Assets.load の sounds に書いた名前
   * @param {{ rate?: number }} [options] rate: 再生速度（既定値 1。音程と長さが一緒に変わる。2 で1オクターブ上、長さは半分）
   * @returns {void}
   * @throws {RangeError} rate が0より大きい有限数でない場合（音は鳴らさない）
   */
  playSe(name, options) {
    const rate = readRate(options, 'Sound.playSe');
    const buffer = requireSound(name, 'Sound.playSe');
    if (buffer === null) return;
    if (!inputSeen) return;
    if (wasRunning && context.state !== 'running') return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gainNode = context.createGain();
    source.connect(gainNode);
    gainNode.connect(seGain);
    const voice = { source, gainNode };
    seVoices.add(voice);
    source.onended = () => {
      source.disconnect();
      gainNode.disconnect();
      seVoices.delete(voice);
    };
    source.start();
  },

  /**
   * 鳴っている SE をすべて、ごく短く下げてから止める。鳴っていなければ何もしない。BGM には触れない。
   * ブラウザが音を止めている間も受け付ける（下げて止める予定は、再開後に進む）。
   * @returns {void}
   */
  stopSe() {
    if (seVoices.size === 0) return;
    const now = context.currentTime;
    const end = now + SE_STOP_SECONDS;
    for (const { source, gainNode } of seVoices) {
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(1, now);
      gainNode.gain.linearRampToValueAtTime(0, end);
      source.stop(end);
    }
    seVoices.clear();
  },

  /**
   * BGM をループ再生する。同じ曲が流れていれば何もしない。別の曲が流れていればクロスフェードする。
   * @param {string} name Assets.load の sounds に書いた名前
   * @param {{ fadeMs?: number, beforeLoopEndMs?: number }} [options] fadeMs: フェードインの長さ（ミリ秒、既定値 0）。
   *   beforeLoopEndMs: ループの終わりのこのミリ秒手前から鳴らし始める（省くと曲の頭から）
   * @returns {void}
   * @throws {RangeError} fadeMs か beforeLoopEndMs が0以上の有限数でない場合
   */
  playBgm(name, options) {
    const seconds = readFadeSeconds(options, 'Sound.playBgm');
    const beforeLoopEndMs = readBeforeLoopEndMs(options, 'Sound.playBgm');
    const buffer = requireSound(name, 'Sound.playBgm');
    if (buffer === null) return;
    if (!inputSeen) return;
    if (currentBgm && currentBgm.name === name) return;
    if (currentBgm) fadeOutAndStop(currentBgm, seconds);
    currentBgm = startBgm(name, buffer, seconds, beforeLoopEndMs);
  },

  /**
   * BGM を止める。BGM が流れていなければ何もしない。
   * @param {{ fadeMs?: number }} [options] fadeMs: フェードアウトの長さ（ミリ秒、既定値 0）
   * @returns {void}
   */
  stopBgm(options) {
    const seconds = readFadeSeconds(options, 'Sound.stopBgm');
    if (!currentBgm) return;
    fadeOutAndStop(currentBgm, seconds);
    currentBgm = null;
  },

  /**
   * 全体の音量（0〜1、既定値 1）。
   * @type {number}
   */
  get masterVolume() {
    return volumes.master;
  },
  /**
   * 全体の音量を設定する。
   * @param {number} value 0〜1 の数値
   * @throws {RangeError} 0〜1 の数値でない場合
   */
  set masterVolume(value) {
    assertVolume(value, 'Sound.masterVolume');
    volumes.master = value;
    if (masterGain) masterGain.gain.value = value;
  },

  /**
   * BGM の音量（0〜1、既定値 1）。
   * @type {number}
   */
  get bgmVolume() {
    return volumes.bgm;
  },
  /**
   * BGMの音量を設定する。
   * @param {number} value 0〜1 の数値
   * @throws {RangeError} 0〜1 の数値でない場合
   */
  set bgmVolume(value) {
    assertVolume(value, 'Sound.bgmVolume');
    volumes.bgm = value;
    if (bgmGain) bgmGain.gain.value = value;
  },

  /**
   * SE の音量（0〜1、既定値 1）。
   * @type {number}
   */
  get seVolume() {
    return volumes.se;
  },
  /**
   * SEの音量を設定する。
   * @param {number} value 0〜1 の数値
   * @throws {RangeError} 0〜1 の数値でない場合
   */
  set seVolume(value) {
    assertVolume(value, 'Sound.seVolume');
    volumes.se = value;
    if (seGain) seGain.gain.value = value;
  },
};
