import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pagePath } from './site.ts';

test('ビルド時の .html 付きのパスを、公開される URL のパスに直す', () => {
  assert.equal(pagePath('/index.html'), '/');
  assert.equal(pagePath('/Blog.html'), '/Blog');
  assert.equal(pagePath('/Blog/advent-calendar-2026/02.html'), '/Blog/advent-calendar-2026/02');
});

test('開発サーバーの .html なしのパスはそのまま', () => {
  assert.equal(pagePath('/'), '/');
  assert.equal(pagePath('/Blog/hello-world'), '/Blog/hello-world');
});
