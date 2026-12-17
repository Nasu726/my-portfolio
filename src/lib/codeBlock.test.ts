import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeToHtml } from 'shiki';
import { hasWrapOption, transformerCodeWrap } from './codeBlock.ts';

test('wrap は単語として書いたときだけ折り返しの指定になる', () => {
  assert.equal(hasWrapOption('wrap'), true);
  assert.equal(hasWrapOption('  title="a" wrap  '), true);
  assert.equal(hasWrapOption(undefined), false);
  assert.equal(hasWrapOption(''), false);
  assert.equal(hasWrapOption('nowrap'), false);
  assert.equal(hasWrapOption('wrapper'), false);
});

async function render(code: string, meta?: string) {
  return codeToHtml(code, {
    lang: 'text',
    theme: 'github-dark',
    meta: meta ? { __raw: meta } : undefined,
    transformers: [transformerCodeWrap()],
  });
}

test('wrap を付けたブロックの pre にだけ code-wrap を付ける', async () => {
  assert.match(await render('abc', 'wrap'), /<pre class="[^"]*\bcode-wrap\b/);
  assert.doesNotMatch(await render('abc'), /code-wrap/);
});

test('折り返しを付けても、コードの中身（絵文字・⏎を含む）は変えない', async () => {
  const code = 'a🍆b⏎c'.repeat(50);
  const plain = await render(code);
  const wrapped = await render(code, 'wrap');
  assert.equal(wrapped.replace(' code-wrap', ''), plain);
});
