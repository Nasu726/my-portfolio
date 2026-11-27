import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FORBIDDEN_LOGGED_MESSAGE,
  FORBIDDEN_MESSAGE,
  forbiddenMessage,
  loginResult,
  parseOpened,
  parseRecommendations,
  pickIndexOfWeek,
  roomFromHash,
  weekIndex,
  withOpened,
} from './secretRoom.ts';

test('URL の末尾が部屋の番号なら、その部屋を返す', () => {
  assert.equal(roomFromHash('#418'), '418');
  assert.equal(roomFromHash('508'), '508');
});

test('部屋ではない URL の末尾は廊下（null）', () => {
  for (const hash of ['', '#', '#404', '#403', '#constructor', '#toString']) {
    assert.equal(roomFromHash(hash), null, hash);
  }
});

test('開けた扉は、壊れた値や知らない部屋を無視して読む', () => {
  assert.deepEqual(parseOpened(null), []);
  assert.deepEqual(parseOpened('壊れた値'), []);
  assert.deepEqual(parseOpened('{"418":true}'), []);
  assert.deepEqual(parseOpened('["418","999",418,"204","418"]'), ['418', '204']);
});

test('開けた扉を加えても、元の一覧は変えず、重複もさせない', () => {
  const opened = ['204'] as const;
  assert.deepEqual(withOpened(opened, '418'), ['204', '418']);
  assert.deepEqual(withOpened(opened, '204'), ['204']);
  assert.deepEqual(opened, ['204']);
});

test('403 は2回目までは権限が無いと怒り、3回目からは記録されたと言う', () => {
  assert.deepEqual([1, 2].map(forbiddenMessage), [FORBIDDEN_MESSAGE, FORBIDDEN_MESSAGE]);
  assert.deepEqual([3, 4, 100].map(forbiddenMessage), [FORBIDDEN_LOGGED_MESSAGE, FORBIDDEN_LOGGED_MESSAGE, FORBIDDEN_LOGGED_MESSAGE]);
});

test('401 は2回目までは先客がいて、3回目であきらめて通す', () => {
  assert.equal(loginResult(1, 'abc', null), 'taken');
  assert.equal(loginResult(2, 'abc', 'def'), 'taken');
  assert.equal(loginResult(3, 'abc', null), 'accepted');
});

test('401 は前回通ったときと同じパスワードなら「前回のあなた」になる（3回目は通す）', () => {
  assert.equal(loginResult(1, 'abc', 'abc'), 'previous');
  assert.equal(loginResult(3, 'abc', 'abc'), 'accepted');
});

test('今週の一杯は、日本時間の月曜0時に切り替わる', () => {
  const sundayNight = new Date('2026-11-29T23:59:00+09:00');
  const mondayMorning = new Date('2026-11-30T00:00:00+09:00');
  const nextSunday = new Date('2026-12-06T23:59:00+09:00');
  assert.equal(weekIndex(mondayMorning), weekIndex(sundayNight) + 1);
  assert.equal(weekIndex(nextSunday), weekIndex(mondayMorning));
  assert.equal(pickIndexOfWeek(3, mondayMorning), (pickIndexOfWeek(3, sundayNight) + 1) % 3);
  assert.equal(pickIndexOfWeek(0, mondayMorning), -1);
});

test('おすすめの一覧は形を確かめ、違えばエラーにする', () => {
  const ok = [
    { kind: '本', name: '題名', by: '著者（出版社）' },
    { kind: '音楽', name: '曲名', by: 'アーティスト', comment: 'よい', url: 'https://example.com' },
  ];
  assert.deepEqual(parseRecommendations(ok), ok);
  const base = { kind: '本', name: '題名', by: '著者' };
  const bads = [[], {}, [{ ...base, name: '' }], [{ kind: '本', name: '題名' }], [{ ...base, url: 'javascript:alert(1)' }], [{ ...base, comment: 1 }]];
  for (const bad of bads) {
    assert.throws(() => parseRecommendations(bad), /recommendations\.json/, JSON.stringify(bad));
  }
});
