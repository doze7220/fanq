/**
 * 責務: ランキングボードの置き方の数値（tuning.js の RANK_BOARD）が、時刻・下端の案内の帯・1位の表示と重ならず、行の中に収まる関係を確かめる。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { NPC, RANK_BOARD, SCREEN, TOP_RANK_VIEW, TOWN_HUD } from '../js/tuning.js';

test('ボードは右上の時刻の下にある', () => {
  assert.ok(RANK_BOARD.top >= TOWN_HUD.margin + TOWN_HUD.clockTextSize);
});

test('ボードの下端は下端の案内の帯の上端より上にある', () => {
  const bottom = RANK_BOARD.top + 2 * RANK_BOARD.padY + RANK_BOARD.rowHeight * (NPC.count + 1);
  const hintTop = SCREEN.height - TOWN_HUD.hintBottom - TOWN_HUD.hintTextSize / 2 - TOWN_HUD.hintPad;
  assert.ok(bottom <= hintTop);
});

test('ボードは「1位になった！」の表示の右にある', () => {
  const left = SCREEN.width - RANK_BOARD.marginRight - RANK_BOARD.width;
  assert.ok(left >= SCREEN.width / 2 + 4 * TOP_RANK_VIEW.textSize);
});

test('印・文字・矢印・行の高さが行の中に収まる', () => {
  assert.ok(RANK_BOARD.markX + RANK_BOARD.markSize < RANK_BOARD.textX);
  assert.ok(RANK_BOARD.arrowX + RANK_BOARD.arrowSize / 2 <= RANK_BOARD.width - RANK_BOARD.markX);
  assert.ok(RANK_BOARD.rowHeight >= RANK_BOARD.textSize + 4);
  assert.ok(RANK_BOARD.rowHeight >= RANK_BOARD.markSize);
  assert.ok(RANK_BOARD.rowHeight >= RANK_BOARD.arrowSize);
});

test('印の色は1色以上、矢印を出す時間は正', () => {
  assert.ok(RANK_BOARD.markColors.length >= 1);
  assert.ok(RANK_BOARD.arrowMs > 0);
});
