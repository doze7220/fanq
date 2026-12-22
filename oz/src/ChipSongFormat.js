/**
 * @fileoverview 責務: ピコピコ音の曲のデータの検証と、音符の文字列を読んだ形への変換だけ。
 * 効果音の検証・波形の計算・読み込み・再生・保持はしない。
 */
/*
 * 【書き足す手順】曲のデータの項目を足すときは、次の3か所を直す。
 *  - このファイルの表（知らない項目を調べる SONG_KEYS などの定数）と検証。
 *  - oz/src/ChipSongSynth.js の波形の計算。
 *  - oz/ENGINE_API.md の 28章（データファイルの形式の正本）。
 * 波形の種類を足すときは oz/src/ChipFormat.js の先頭のコメント。
 *
 * 【エラーの文】形は oz/src/ChipCheck.js の先頭のコメント。音符の誤りは、場所を
 * `sections.a.notes.melody` とし、理由の頭に何番目の語かとその語を書く（`|` は数えない）。
 */

import {
  PITCH_RANGE,
  VOLUME_RANGE,
  checkMemo,
  describe,
  fail,
  parseDuty,
  parsePoints,
  parseWave,
  rejectUnknownKeys,
  requireInRange,
  requireObject,
} from './ChipCheck.js';

/** @typedef {import('./ChipCheck.js').ChipPoint} ChipPoint */

/** データの先頭に書ける項目。 */
const SONG_KEYS = Object.freeze([
  'format', 'formatVersion', 'kind', 'memo', 'tempo', 'stepsPerBeat',
  'instruments', 'parts', 'sections', 'order', 'start', 'loopStart', 'loopEnd',
]);

/** 楽器に書ける項目（`envelope`・`vibrato` は音符で高さを決める楽器、`pitch`・`volume` は打楽器）。 */
const INSTRUMENT_KEYS = Object.freeze(['wave', 'duty', 'envelope', 'vibrato', 'pitch', 'volume', 'memo']);

/** `envelope` に書ける項目。 */
const ENVELOPE_KEYS = Object.freeze(['attack', 'decay', 'sustain', 'release']);

/** `vibrato` に書ける項目。 */
const VIBRATO_KEYS = Object.freeze(['delay', 'rate', 'depth']);

/** パートに書ける項目。 */
const PART_KEYS = Object.freeze(['instrument', 'volume', 'memo']);

/** 部品に書ける項目。 */
const SECTION_KEYS = Object.freeze(['length', 'notes', 'memo']);

/** `tempo`（1分あたりの拍）の範囲。 */
const TEMPO_RANGE = Object.freeze({ min: 20, max: 400 });

/** `stepsPerBeat`（1拍を分ける刻みの数）の範囲（整数）。 */
const STEPS_PER_BEAT_RANGE = Object.freeze({ min: 1, max: 96 });

/** `envelope` の `attack`・`decay`・`release` の範囲（ミリ秒）。 */
const ENVELOPE_TIME_RANGE = Object.freeze({ min: 0, max: 10000 });

/** `envelope` の `sustain` の範囲。 */
const SUSTAIN_RANGE = VOLUME_RANGE;

/** `vibrato` の `delay` の範囲（ミリ秒）。 */
const VIBRATO_DELAY_RANGE = Object.freeze({ min: 0, max: 10000 });

/** `vibrato` の `rate` の範囲（1秒の回数）。 */
const VIBRATO_RATE_RANGE = Object.freeze({ min: 0.1, max: 30 });

/** `vibrato` の `depth` の範囲（半音）。 */
const VIBRATO_DEPTH_RANGE = Object.freeze({ min: 0, max: 12 });

/** 打楽器の1音の長さの下限（ミリ秒）。 */
const MIN_DRUM_LENGTH_MS = 1;

/** 打楽器の1音の長さの上限（ミリ秒）。 */
const MAX_DRUM_LENGTH_MS = 10000;

/** 曲の長さ（`start` から `loopEnd` の手前まで）の上限（秒）。 */
const MAX_SONG_SECONDS = 180;

/** 音の名前の文字ごとの半音（C からの数）。 */
const SEMITONES = Object.freeze({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 });

/** 音の名前（文字、`#` か `b`、オクターブ）。 */
const PITCH_NAME = /^([A-G])([#b]?)([0-9]{1,2})$/;

/** 休みの書き方。 */
const REST = '-';

/** 打楽器の音の書き方。 */
const HIT = 'x';

/** 小節の区切りの目印（読み飛ばす）。 */
const BAR = '|';

/**
 * 高さを音符で決める楽器。
 * @typedef {Object} ChipToneInstrument
 * @property {'square' | 'noise'} wave 波形
 * @property {number | null} duty 矩形波の `+1` の割合。ノイズは null
 * @property {{ attack: number, decay: number, sustain: number, release: number }} envelope
 *   時間はミリ秒、`sustain` は 0〜1
 * @property {{ delay: number, rate: number, depth: number } | null} vibrato
 *   `delay` はミリ秒、`rate` は1秒の回数、`depth` は半音。なしは null
 */

/**
 * 打楽器。
 * @typedef {Object} ChipDrumInstrument
 * @property {'square' | 'noise'} wave 波形
 * @property {number | null} duty 矩形波の `+1` の割合。ノイズは null
 * @property {number} length 1音の長さ（ミリ秒。`volume` の最後の点の時刻）
 * @property {ChipPoint[]} pitch 高さ（Hz）の点の並び。最初の時刻は 0
 * @property {ChipPoint[]} volume 大きさ（0〜1）の点の並び。最初の時刻は 0
 */

/** @typedef {ChipToneInstrument | ChipDrumInstrument} ChipInstrument */

/**
 * パート。
 * @typedef {Object} ChipSongPart
 * @property {ChipInstrument} instrument 楽器（同じ楽器を使うパートどうしは同じオブジェクトを指す）
 * @property {number} volume 音量（0〜1）
 */

/**
 * 音1つ（休みは含めない）。
 * @typedef {Object} ChipNote
 * @property {number} step 部品の頭からの刻みの数
 * @property {number} length 長さ（刻み）
 * @property {number | null} pitch 高さ（Hz）。打楽器は null
 * @property {number} strength 強さ（0〜1）
 */

/**
 * 部品1つ。
 * @typedef {Object} ChipSection
 * @property {number} length 長さ（刻み）
 * @property {ChipNote[][]} notes パートごとの音。外側の並びは `ChipSong.parts` と同じ
 */

/**
 * 検証して読んだ形にした曲。`intro`・`loop` で同じ部品は同じオブジェクトを指すので、
 * 使う側は中身を書き換えない。
 * @typedef {Object} ChipSong
 * @property {'song'} kind 種類
 * @property {number} stepMs 1刻みのミリ秒
 * @property {ChipSongPart[]} parts パート（1つ以上）
 * @property {ChipSection[]} intro 最初の1回だけ鳴らす部品（`start` から `loopStart` の手前まで。空もある）
 * @property {ChipSection[]} loop 繰り返す部品（`loopStart` から `loopEnd` の手前まで。1つ以上）
 */

/**
 * 値が範囲の中の整数か確かめる。
 * @param {*} value 調べる値
 * @param {{ min: number, max: number }} range 範囲（両端を含む）
 * @param {string} where 誤りの場所
 * @returns {number} 確かめた値
 * @throws {Error} 整数でないか、範囲の外の場合
 */
function requireInteger(value, range, where) {
  if (!Number.isInteger(value) || value < range.min || value > range.max) {
    fail(where, `${range.min}〜${range.max} の整数で指定してください（渡された値: ${describe(value)}）`);
  }
  return value;
}

/**
 * 名前をキーにしたオブジェクトを調べて、中身を1つずつ変換する。
 * @template T
 * @param {*} value 調べる値
 * @param {string} where 誤りの場所（`instruments` など）
 * @param {(entry: *, where: string) => T} parseEntry 1つ分の検証と変換
 * @returns {Map<string, T>} 名前から変換した値への対応（`toString` などの名前を取り違えない）
 * @throws {Error} オブジェクトでない、1つも無い、名前が空文字列、中身に誤りがある場合
 */
function parseNamed(value, where, parseEntry) {
  requireObject(value, where);
  const names = Object.keys(value);
  if (names.length === 0) fail(where, '1つ以上指定してください');
  const result = new Map();
  for (const name of names) {
    if (name === '') fail(where, '名前に空文字列は使えません');
    result.set(name, parseEntry(value[name], `${where}.${name}`));
  }
  return result;
}

/**
 * `envelope` を検証する。
 * @param {*} envelope 調べる値
 * @param {string} where 誤りの場所
 * @returns {ChipToneInstrument['envelope']} 新しいオブジェクト
 * @throws {Error} 誤りがある場合
 */
function parseEnvelope(envelope, where) {
  requireObject(envelope, where);
  rejectUnknownKeys(envelope, ENVELOPE_KEYS, `${where}.`);
  const { attack, decay, sustain, release } = envelope;
  return {
    attack: requireInRange(attack, ENVELOPE_TIME_RANGE, `${where}.attack`),
    decay: requireInRange(decay, ENVELOPE_TIME_RANGE, `${where}.decay`),
    sustain: requireInRange(sustain, SUSTAIN_RANGE, `${where}.sustain`),
    release: requireInRange(release, ENVELOPE_TIME_RANGE, `${where}.release`),
  };
}

/**
 * `vibrato` を検証する。
 * @param {*} vibrato 調べる値（省略は undefined）
 * @param {string} where 誤りの場所
 * @returns {ChipToneInstrument['vibrato']} 新しいオブジェクト。省略は null
 * @throws {Error} 誤りがある場合
 */
function parseVibrato(vibrato, where) {
  if (vibrato === undefined) return null;
  requireObject(vibrato, where);
  rejectUnknownKeys(vibrato, VIBRATO_KEYS, `${where}.`);
  const { delay, rate, depth } = vibrato;
  return {
    delay: requireInRange(delay, VIBRATO_DELAY_RANGE, `${where}.delay`),
    rate: requireInRange(rate, VIBRATO_RATE_RANGE, `${where}.rate`),
    depth: requireInRange(depth, VIBRATO_DEPTH_RANGE, `${where}.depth`),
  };
}

/**
 * 打楽器の `pitch`・`volume` を検証する。1音の長さは `volume` の最後の点の時刻。
 * @param {Object} instrument 楽器のデータ
 * @param {string} where 楽器の場所
 * @returns {{ length: number, pitch: ChipPoint[], volume: ChipPoint[] }} 新しいオブジェクト
 * @throws {Error} 誤りがある場合
 */
function parseDrumShape(instrument, where) {
  const given = instrument.volume;
  if (!Array.isArray(given) || given.length === 0) {
    const shown = Array.isArray(given) ? '空の配列' : describe(given);
    fail(`${where}.volume`, `打楽器の volume は [時刻, 値] を1つ以上並べた配列で指定してください（最後の点の時刻が1音の長さになります。渡された値: ${shown}）`);
  }
  const volume = parsePoints(given, VOLUME_RANGE, MAX_DRUM_LENGTH_MS, '1音の長さの上限', `${where}.volume`);
  const last = volume.length - 1;
  const length = volume[last][0];
  if (length < MIN_DRUM_LENGTH_MS) {
    fail(`${where}.volume[${last}]`, `最後の点の時刻（1音の長さ）は ${MIN_DRUM_LENGTH_MS} 以上にしてください（渡された値: ${length}）`);
  }
  const pitch = parsePoints(instrument.pitch, PITCH_RANGE, length, '1音の長さ', `${where}.pitch`);
  return { length, pitch, volume };
}

/**
 * 楽器1つを検証する。調べる順は、`wave` → 知らない項目 → `memo` → `duty` → 書き方ごとの項目。
 * @param {*} instrument 楽器のデータ
 * @param {string} where 楽器の場所
 * @returns {ChipInstrument} 新しい楽器
 * @throws {Error} 誤りがある場合
 */
function parseInstrument(instrument, where) {
  requireObject(instrument, where);
  const { wave, memo, envelope, vibrato, pitch, volume } = instrument;
  parseWave(wave, where);
  rejectUnknownKeys(instrument, INSTRUMENT_KEYS, `${where}.`);
  checkMemo(memo, `${where}.memo`);
  const duty = parseDuty(wave, instrument.duty, where);

  const tone = envelope !== undefined;
  const drum = pitch !== undefined || volume !== undefined;
  if (tone === drum) {
    const reason = tone ? '両方は書けません' : 'どちらもありません';
    fail(where, `envelope（高さを音符で決める楽器）か、pitch と volume（打楽器）のどちらかを書いてください（${reason}）`);
  }
  if (tone) {
    return {
      wave,
      duty,
      envelope: parseEnvelope(envelope, `${where}.envelope`),
      vibrato: parseVibrato(vibrato, `${where}.vibrato`),
    };
  }
  if (vibrato !== undefined) {
    fail(`${where}.vibrato`, '打楽器（pitch・volume の楽器）には vibrato を書けません');
  }
  return { wave, duty, ...parseDrumShape(instrument, where) };
}

/**
 * パート1つを検証する。
 * @param {*} part パートのデータ
 * @param {string} where パートの場所
 * @param {Map<string, ChipInstrument>} instruments 検証した楽器
 * @returns {ChipSongPart} 新しいパート
 * @throws {Error} 誤りがある場合
 */
function parsePart(part, where, instruments) {
  requireObject(part, where);
  rejectUnknownKeys(part, PART_KEYS, `${where}.`);
  const { instrument, volume, memo } = part;
  checkMemo(memo, `${where}.memo`);
  if (!instruments.has(instrument)) {
    fail(`${where}.instrument`, `instruments にある楽器の名前を指定してください（渡された値: ${describe(instrument)}）`);
  }
  return {
    instrument: instruments.get(instrument),
    volume: requireInRange(volume, VOLUME_RANGE, `${where}.volume`),
  };
}

/**
 * 音の名前を高さにする。`A4` が 440 Hz で、`C4` が中央のド。
 * @param {RegExpExecArray} match PITCH_NAME に当たった結果
 * @returns {number} 高さ（Hz）。範囲は呼ぶ側で調べる
 */
function toFrequency(match) {
  const [, letter, accidental, octave] = match;
  const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
  const number = 12 * (Number(octave) + 1) + SEMITONES[letter] + shift;
  return 440 * 2 ** ((number - 69) / 12);
}

/**
 * 音符の語1つ（`音:長さ` か `音:長さ:強さ`）を読む。
 * @param {string} word 語
 * @param {boolean} drum パートの楽器が打楽器か
 * @param {(reason: string) => never} reject この語の誤りを投げる
 * @returns {{ rest: boolean, length: number, pitch: number | null, strength: number }} 読んだ結果
 * @throws {Error} 誤りがある場合
 */
function parseWord(word, drum, reject) {
  const fields = word.split(':');
  const [name, lengthText, strengthText] = fields;
  const rest = name === REST;
  const match = PITCH_NAME.exec(name);
  if (!rest && name !== HIT && !match) {
    reject(`知らない音です（音は C4・F#4・Bb3 の形、打楽器は ${HIT}、休みは ${REST}）`);
  }
  let pitch = null;
  if (name === HIT) {
    if (!drum) reject(`${HIT} は打楽器のパートだけに書けます（音の名前で書いてください）`);
  } else if (match) {
    if (drum) reject(`打楽器のパートに音の名前は書けません（${HIT} か ${REST} で書いてください）`);
    pitch = toFrequency(match);
    if (pitch < PITCH_RANGE.min || pitch > PITCH_RANGE.max) {
      reject(`高さが ${PITCH_RANGE.min}〜${PITCH_RANGE.max} Hz の外です`);
    }
  }
  if (fields.length > 3) reject('音:長さ か 音:長さ:強さ の形で書いてください');
  if (!/^[0-9]+$/.test(lengthText ?? '') || Number(lengthText) < 1) {
    reject('長さは 1 以上の整数（刻み）で書いてください');
  }
  let strength = 1;
  if (strengthText !== undefined) {
    if (rest) reject('休みには強さを書けません');
    strength = Number(strengthText);
    if (!/^([0-9]+(\.[0-9]+)?|\.[0-9]+)$/.test(strengthText) || strength > VOLUME_RANGE.max) {
      reject(`強さは ${VOLUME_RANGE.min}〜${VOLUME_RANGE.max} の小数で書いてください`);
    }
  }
  return { rest, length: Number(lengthText), pitch, strength };
}

/**
 * パート1つ分の音符の文字列を読む。語の長さの合計は部品の長さと同じであること。
 * @param {*} text 音符の文字列
 * @param {number} sectionLength 部品の長さ（刻み）
 * @param {boolean} drum パートの楽器が打楽器か
 * @param {string} where 誤りの場所
 * @returns {ChipNote[]} 音（休みは含めない）
 * @throws {Error} 誤りがある場合
 */
function parseNotes(text, sectionLength, drum, where) {
  if (typeof text !== 'string') {
    fail(where, `文字列で指定してください（渡された値: ${describe(text)}）`);
  }
  const words = text.split(/\s+/).filter((word) => word !== '' && word !== BAR);
  const notes = [];
  let step = 0;
  words.forEach((word, i) => {
    const reject = (reason) => fail(where, `${i + 1}番目の "${word}" は、${reason}`);
    const { rest, length, pitch, strength } = parseWord(word, drum, reject);
    if (!rest) notes.push({ step, length, pitch, strength });
    step += length;
  });
  if (step !== sectionLength) {
    fail(where, `長さの合計が ${step} で、部品の length（${sectionLength}）と合いません`);
  }
  return notes;
}

/**
 * 部品1つを検証する。
 * @param {*} section 部品のデータ
 * @param {string} where 部品の場所
 * @param {Map<string, ChipSongPart>} parts 検証したパート（並びが出力の `notes` の並びになる）
 * @returns {ChipSection} 新しい部品
 * @throws {Error} 誤りがある場合
 */
function parseSection(section, where, parts) {
  requireObject(section, where);
  rejectUnknownKeys(section, SECTION_KEYS, `${where}.`);
  const { length, notes, memo } = section;
  checkMemo(memo, `${where}.memo`);
  if (!Number.isInteger(length) || length < 1) {
    fail(`${where}.length`, `1 以上の整数（刻み）で指定してください（渡された値: ${describe(length)}）`);
  }
  requireObject(notes, `${where}.notes`);
  const read = new Map();
  for (const name of Object.keys(notes)) {
    const at = `${where}.notes.${name}`;
    if (!parts.has(name)) fail(at, 'parts にないパートの名前です');
    const drum = 'length' in parts.get(name).instrument;
    read.set(name, parseNotes(notes[name], length, drum, at));
  }
  return { length, notes: Array.from(parts.keys(), (name) => read.get(name) ?? []) };
}

/**
 * `order` を検証して、部品の並びにする。
 * @param {*} order 調べる値
 * @param {Map<string, ChipSection>} sections 検証した部品
 * @returns {ChipSection[]} 鳴らす順の部品
 * @throws {Error} 誤りがある場合
 */
function parseOrder(order, sections) {
  if (!Array.isArray(order) || order.length === 0) {
    const given = Array.isArray(order) ? '空の配列' : describe(order);
    fail('order', `部品の名前を1つ以上並べた配列で指定してください（渡された値: ${given}）`);
  }
  // map は穴のある配列の穴を飛ばすので、Array.from で穴も undefined として調べる。
  return Array.from(order, (name, i) => {
    if (!sections.has(name)) {
      fail(`order[${i}]`, `sections にある部品の名前を指定してください（渡された値: ${describe(name)}）`);
    }
    return sections.get(name);
  });
}

/**
 * 曲のデータを検証し、音符の文字列を読んだ形にして返す。渡されたオブジェクトは変えず、
 * 返す値は渡されたものと何も共有しない。`data` がオブジェクトで、`format`・`formatVersion`・
 * `kind` が正しいことは、呼ぶ側（oz/src/ChipFormat.js）で調べ終えた前提で、ここでは調べない。
 * 調べる順は、知らない項目 → `memo` → `tempo` → `stepsPerBeat` → `instruments` → `parts` →
 * `sections` → `order` → `start`・`loopStart`・`loopEnd` → 曲の長さ。最初に当たった誤り1つを投げる。
 * @param {Object} data 曲のデータ
 * @returns {ChipSong} 新しいオブジェクト（`memo` と、ループの終わりより後ろの部品は含まない）
 * @throws {Error} 誤りがある場合（文は `場所: 理由`）
 */
export function parseSong(data) {
  rejectUnknownKeys(data, SONG_KEYS, '');
  checkMemo(data.memo, 'memo');
  const tempo = requireInRange(data.tempo, TEMPO_RANGE, 'tempo');
  const stepsPerBeat = requireInteger(data.stepsPerBeat, STEPS_PER_BEAT_RANGE, 'stepsPerBeat');
  const instruments = parseNamed(data.instruments, 'instruments', parseInstrument);
  const parts = parseNamed(data.parts, 'parts', (part, where) => parsePart(part, where, instruments));
  const sections = parseNamed(data.sections, 'sections', (section, where) => parseSection(section, where, parts));
  const order = parseOrder(data.order, sections);

  const { start, loopStart, loopEnd } = data;
  if (!Number.isInteger(start) || start < 0) {
    fail('start', `0 以上の整数（order の何番目か）で指定してください（渡された値: ${describe(start)}）`);
  }
  if (!Number.isInteger(loopStart) || loopStart < start) {
    fail('loopStart', `start（${start}）以上の整数で指定してください（渡された値: ${describe(loopStart)}）`);
  }
  if (!Number.isInteger(loopEnd) || loopEnd <= loopStart || loopEnd > order.length) {
    fail('loopEnd', `loopStart（${loopStart}）より大きく、order の数（${order.length}）以下の整数で指定してください（渡された値: ${describe(loopEnd)}）`);
  }

  const steps = order.slice(start, loopEnd).reduce((sum, section) => sum + section.length, 0);
  // 割り算の誤差で限度ちょうどの曲がはじかれないように、掛け算で比べる。
  if (steps * 60 > MAX_SONG_SECONDS * tempo * stepsPerBeat) {
    fail('order', `曲の長さ（start から loopEnd の手前まで）は ${MAX_SONG_SECONDS} 秒以下にしてください（刻みの合計: ${steps}）`);
  }

  return {
    kind: 'song',
    stepMs: 60000 / (tempo * stepsPerBeat),
    parts: Array.from(parts.values()),
    intro: order.slice(start, loopStart),
    loop: order.slice(loopStart, loopEnd),
  };
}
