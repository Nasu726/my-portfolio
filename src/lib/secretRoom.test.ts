import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOpened, roomFromHash, withOpened } from './secretRoom.ts';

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
