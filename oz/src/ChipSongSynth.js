/**
 * @fileoverview 責務: 検証済みの曲の音符を時間に並べ、曲全体の波形とループの位置を計算することだけ。
 * 検証・読み込み・再生・保持はしない。音1つの波形は ChipSynth.js が計算する。
 */

import { addVoice, makePointFill } from './ChipSynth.js';

/** @typedef {import('./ChipSongFormat.js').ChipSong} ChipSong */
/** @typedef {import('./ChipSongFormat.js').ChipSection} ChipSection */
/** @typedef {import('./ChipSongFormat.js').ChipNote} ChipNote */
/** @typedef {import('./ChipSongFormat.js').ChipSongPart} ChipSongPart */
/** @typedef {import('./ChipSongFormat.js').ChipInstrument} ChipInstrument */
/** @typedef {import('./ChipSongFormat.js').ChipToneInstrument} ChipToneInstrument */
/** @typedef {import('./ChipCheck.js').ChipPoint} ChipPoint */
/** @typedef {import('./ChipSynth.js').ChipFill} ChipFill */

/**
 * 曲の波形とループの位置。位置は点の数。
 * @typedef {Object} ChipSongRender
 * @property {Float32Array} samples 1チャンネルの波形
 * @property {number} loopStartFrame 繰り返す範囲の始まり（終わりは `samples` の終わり）
 * @property {number} seamFrame 曲としてのループの終わり（前奏とループ1回分の後）
 */

/**
 * 時間に並べた音1つ。位置は曲の頭から数えた点の数。
 * @typedef {Object} PlacedNote
 * @property {ChipNote} note 音
 * @property {number} start 始まりの点
 * @property {number} end 次の音に切られないときの終わりの点（余韻を含む。この点は含まない）
 */

/**
 * 余韻の長さ（音符の長さより後ろに鳴る分。打楽器は1音の長さ）をミリ秒で返す。
 * @param {ChipInstrument} instrument 楽器
 * @returns {number} ミリ秒
 */
function tailMs(instrument) {
  return 'length' in instrument ? instrument.length : instrument.envelope.release;
}

/**
 * 高さを音符で決める楽器の、音1つ分の大きさの点の並びを作る。
 * `attack` で 0→1、`decay` で 1→`sustain`、音符の終わりまで `sustain`、`release` で 0 へ、すべて直線。
 * 音符が途中で終わるときは、その時点の大きさから `release` に入る。
 * @param {ChipToneInstrument['envelope']} envelope 楽器の `envelope`
 * @param {number} noteMs 音符の長さ（ミリ秒。0 より大きい）
 * @returns {ChipPoint[]} 点の並び
 */
function envelopePoints({ attack, decay, sustain, release }, noteMs) {
  let level = sustain;
  if (noteMs <= attack) level = noteMs / attack;
  else if (noteMs < attack + decay) level = 1 + ((sustain - 1) * (noteMs - attack)) / decay;

  const points = [[0, attack === 0 ? 1 : 0]];
  if (attack < noteMs) points.push([attack, 1]);
  if (attack + decay < noteMs) points.push([attack + decay, sustain]);
  points.push([noteMs, level]);
  if (release > 0) points.push([noteMs + release, 0]);
  return points;
}

/**
 * 高さを書き出す関数に、ビブラートを掛ける。
 * @param {ChipFill} fill 元の高さを書き出す関数
 * @param {NonNullable<ChipToneInstrument['vibrato']>} vibrato ビブラート
 * @returns {ChipFill} 揺れを掛けて書き出す関数
 */
function addVibrato(fill, { delay, rate, depth }) {
  return (values, from, count, sampleRate) => {
    fill(values, from, count, sampleRate);
    for (let k = 0; k < count; k++) {
      const time = ((from + k) * 1000) / sampleRate - delay;
      if (time >= 0) values[k] *= 2 ** ((depth / 12) * Math.sin((2 * Math.PI * rate * time) / 1000));
    }
  };
}

/**
 * 大きさを書き出す関数に、一定の倍率を掛ける。
 * @param {ChipFill} fill 元の大きさを書き出す関数
 * @param {number} gain 掛ける大きさ
 * @returns {ChipFill} 掛けて書き出す関数
 */
function scale(fill, gain) {
  return (values, from, count, sampleRate) => {
    fill(values, from, count, sampleRate);
    for (let k = 0; k < count; k++) values[k] *= gain;
  };
}

/**
 * パートの音を1つ作るための、高さと大きさを書き出す関数を作る。
 * 大きさは、パートの `volume` × 音符の強さ × 楽器の大きさ。
 * @param {ChipSongPart} part パート
 * @param {ChipNote} note 音
 * @param {number} stepMs 1刻みのミリ秒
 * @returns {{ fillPitch: ChipFill, fillVolume: ChipFill }} 書き出す関数の組
 */
function makeFills({ instrument, volume }, note, stepMs) {
  const gain = volume * note.strength;
  if ('length' in instrument) {
    return {
      fillPitch: makePointFill(instrument.pitch, 'pitch'),
      fillVolume: scale(makePointFill(instrument.volume, 'volume'), gain),
    };
  }
  const fillPitch = makePointFill([[0, note.pitch]], 'pitch');
  const points = envelopePoints(instrument.envelope, note.length * stepMs);
  return {
    fillPitch: instrument.vibrato ? addVibrato(fillPitch, instrument.vibrato) : fillPitch,
    fillVolume: scale(makePointFill(points, 'volume'), gain),
  };
}

/**
 * 部品の並びから、1つのパートの音を、並びの頭からの刻みの数と一緒に順に取り出す。
 * @param {ChipSection[]} sections 部品の並び
 * @param {number} index パートの番号
 * @returns {Array<{ note: ChipNote, step: number }>} 音
 */
function listNotes(sections, index) {
  const result = [];
  let head = 0;
  for (const section of sections) {
    for (const note of section.notes[index]) result.push({ note, step: head + note.step });
    head += section.length;
  }
  return result;
}

/**
 * 曲全体の波形と、ループの位置を計算する。
 *
 * 前奏の点の数を I、ループ1回分を L、余韻の最大を T（音符のあるパートの `release` か打楽器の
 * 1音の長さ。切り上げ）とすると、波形の長さは I+L+T。
 *
 *     点:  0 ......... I ............ I+T ............ I+L ......... I+L+T（終わり）
 *          前奏        ループ1回目                      2回目の頭（1回目の余韻が重なる）
 *                                     └─ 繰り返す範囲（長さ L） ────────────┘
 *
 * 繰り返す範囲は I+T から終わりまで。`I+T` より後は前奏や1回目だけの音が残らないので、
 * 点の単位で長さ L の同じ波形の繰り返しになる。そのために、ループの音の位置は
 * `I + 回数 × L + round(ループの頭からの刻み)` で求め（ずれが積もらない）、音の終わりも
 * 同じ頭から丸めて、前奏や各回の終わりから T より後ろへ出ないようにする。
 * T が L より長いときは、3回目以降も同じ規則で続ける。
 *
 * 1つのパートは一度に1音だけ鳴らし、次の音が来たら前の音はそこで終わる（つなぎ目でも同じ）。
 * 全部のパートを足した後に -1〜1 で切る（音量はそろえない）。
 * @param {ChipSong} song `parseSong` が返したデータ（変えない）
 * @param {number} sampleRate 1秒の点の数
 * @returns {ChipSongRender} 波形とループの位置
 */
export function renderSong(song, sampleRate) {
  const { stepMs, parts } = song;
  /** 刻みの数を点の数にする（丸めない）。 */
  const toFrames = (steps) => (steps * stepMs * sampleRate) / 1000;
  const sumSteps = (sections) => sections.reduce((sum, section) => sum + section.length, 0);
  const introFrames = Math.round(toFrames(sumSteps(song.intro)));
  const loopFrames = Math.round(toFrames(sumSteps(song.loop)));

  const lines = parts.map((part, index) => ({
    part,
    intro: listNotes(song.intro, index),
    loop: listNotes(song.loop, index),
  }));
  const tail = lines.reduce((max, { part, intro, loop }) => {
    if (intro.length === 0 && loop.length === 0) return max;
    return Math.max(max, Math.ceil((tailMs(part.instrument) * sampleRate) / 1000));
  }, 0);
  const out = new Float32Array(introFrames + loopFrames + tail);

  for (const { part, intro, loop } of lines) {
    const drum = 'length' in part.instrument;
    const tailFrames = (tailMs(part.instrument) * sampleRate) / 1000;

    /**
     * 音を時間に置く。
     * @param {{ note: ChipNote, step: number }} entry 音と、区切りの頭からの刻み
     * @param {number} origin 区切り（前奏か、ループの各回）の始まりの点
     * @returns {PlacedNote} 置いた音
     */
    const place = ({ note, step }, origin) => ({
      note,
      start: origin + Math.round(toFrames(step)),
      end: origin + Math.round(toFrames(drum ? step : step + note.length) + tailFrames),
    });

    /** 前奏 → ループの1回目 → 2回目…の順の音。ループに音が無ければ前奏で終わる。 */
    function* placedNotes() {
      for (const entry of intro) yield place(entry, 0);
      if (loop.length === 0) return;
      for (let origin = introFrames; ; origin += loopFrames) {
        for (const entry of loop) yield place(entry, origin);
      }
    }

    /**
     * 音を1つ計算する。
     * @param {PlacedNote} placed 音
     * @param {number} nextStart 次の音の始まりの点（無ければ Infinity）
     * @returns {void}
     */
    const render = ({ note, start, end }, nextStart) => {
      const length = Math.max(1, Math.min(end, nextStart) - start);
      const voice = {
        wave: part.instrument.wave,
        duty: part.instrument.duty,
        ...makeFills(part, note, stepMs),
        length,
        count: Math.min(length, out.length - start),
      };
      addVoice(voice, sampleRate, out, start);
    };

    // 前の音の長さは次の音の位置で決まるので、1つ遅れで計算する
    let previous = null;
    for (const next of placedNotes()) {
      if (previous) render(previous, next.start);
      previous = null;
      if (next.start >= out.length) break;
      previous = next;
    }
    if (previous) render(previous, Infinity);
  }

  for (let i = 0; i < out.length; i++) {
    out[i] = Math.max(-1, Math.min(1, out[i]));
  }
  return { samples: out, loopStartFrame: introFrames + tail, seamFrame: introFrames + loopFrames };
}
