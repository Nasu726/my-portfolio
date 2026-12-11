import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupTocHeadings } from './toc.ts';

const h = (depth: number, text: string) => ({ depth, slug: text, text });

test('h3 は直前の h2 のまとまりに入る', () => {
  const groups = groupTocHeadings([h(2, 'a'), h(3, 'a1'), h(3, 'a2'), h(2, 'b'), h(2, 'c'), h(3, 'c1')]);
  assert.deepEqual(groups, [
    { heading: h(2, 'a'), children: [h(3, 'a1'), h(3, 'a2')] },
    { heading: h(2, 'b'), children: [] },
    { heading: h(2, 'c'), children: [h(3, 'c1')] },
  ]);
});

test('h2 より前の h3 は、h2 なしのまとまりにする', () => {
  assert.deepEqual(groupTocHeadings([h(3, 'x'), h(2, 'a')]), [
    { children: [h(3, 'x')] },
    { heading: h(2, 'a'), children: [] },
  ]);
});

test('h2 と h3 以外の見出しは入れない', () => {
  assert.deepEqual(groupTocHeadings([h(1, 't'), h(2, 'a'), h(4, 'a-x')]), [{ heading: h(2, 'a'), children: [] }]);
});
