import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countTags } from './tags.ts';

test('タグを、付いている記事の多い順に数える（同じ数なら名前順）', () => {
  assert.deepEqual(countTags([['b', 'React'], ['React'], [], ['a', 'React']]), [
    ['React', 3],
    ['a', 1],
    ['b', 1],
  ]);
  assert.deepEqual(countTags([]), []);
});
