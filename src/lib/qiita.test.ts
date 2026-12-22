import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDate } from './format.ts';
import { fetchQiitaPosts, qiitaDate } from './qiita.ts';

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
