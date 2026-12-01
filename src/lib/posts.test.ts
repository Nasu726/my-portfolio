import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPublished, publishAt } from './posts.ts';

// frontmatter の `pubDate: 2026-12-01` は UTC 0時として読み込まれる
const dec1 = new Date('2026-12-01');
const scheduled = { draft: false, pubDate: dec1 };

test('公開時刻は指定日の日本時間0時0分（= 前日 UTC 15時）', () => {
  assert.equal(publishAt(dec1).toISOString(), '2026-11-30T15:00:00.000Z');
});

test('日本時間 11/30 23:59:59 ではまだ公開されない', () => {
  assert.equal(isPublished(scheduled, new Date('2026-11-30T23:59:59+09:00'), false), false);
});

test('日本時間 12/1 0:00:00 ちょうどに公開される', () => {
  assert.equal(isPublished(scheduled, new Date('2026-12-01T00:00:00+09:00'), false), true);
});

test('下書きは公開日を過ぎても、開発サーバーでも出さない', () => {
  const draft = { draft: true, pubDate: dec1 };
  assert.equal(isPublished(draft, new Date('2027-01-01'), false), false);
  assert.equal(isPublished(draft, new Date('2027-01-01'), true), false);
});

test('開発サーバーでは予約中の記事も表示する', () => {
  assert.equal(isPublished(scheduled, new Date('2026-11-01'), true), true);
});
