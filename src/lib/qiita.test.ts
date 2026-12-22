import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchQiitaPosts } from './qiita.ts';

test('Qiita の記事カードにはタグを出さない（タグページが無く、リンクが404になるため）', async () => {
  const posts = await fetchQiitaPosts(0);
  assert.ok(posts.length > 0);
  for (const post of posts) assert.deepEqual(post.tags, []);
});
