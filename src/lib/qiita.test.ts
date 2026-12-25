import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDate } from './format.ts';
import { excerptFromMarkdown, fetchQiitaPosts, qiitaDate } from './qiita.ts';

test('Qiita の記事カードにはタグを出さない（タグページが無く、リンクが404になるため）', async () => {
  const posts = await fetchQiitaPosts(0);
  assert.ok(posts.length > 0);
  for (const post of posts) assert.deepEqual(post.tags, []);
});

test('Qiita の投稿日は、日本時間の日付で表示する', () => {
  assert.equal(formatDate(qiitaDate('2026-12-01T00:00:00+09:00')), '2026年12月1日');
  assert.equal(formatDate(qiitaDate('2026-12-01T08:59:00+09:00')), '2026年12月1日');
  assert.equal(formatDate(qiitaDate('2026-12-01T23:59:00+09:00')), '2026年12月1日');
});

test('抜粋は、囲み記法と行頭の記号だけを消し、語の中のハイフンは残す', () => {
  const body = '::: note warn\nこれは『[Burrows-Wheeler 変換](https://example.com/a-b)』の記事です。\n:::\n\n---\n\n## 見出し\n- 項目\n> 引用';
  assert.equal(excerptFromMarkdown(body), 'これは『Burrows-Wheeler 変換』の記事です。 見出し 項目 引用');
});

test('抜粋は、長さを超えたら省略記号を付ける', () => {
  assert.equal(excerptFromMarkdown('あいうえお', 3), 'あいう…');
});
