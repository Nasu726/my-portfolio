import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Blockquote, BlockContent, Root } from 'mdast';
import { remarkCallouts } from './callout.ts';

const transform = remarkCallouts();

function quote(firstLine: string, ...rest: BlockContent[]): Blockquote {
  return { type: 'blockquote', children: [{ type: 'paragraph', children: [{ type: 'text', value: firstLine }] }, ...rest] };
}

// hName / hProperties は mdast の型には無い（HTML への変換時に読まれる値）ので、型を緩めて読む
function dataOf(node: Blockquote) {
  return node.data as { hName?: string; hProperties?: unknown } | undefined;
}

function run(node: Blockquote): Blockquote {
  const tree: Root = { type: 'root', children: [node] };
  transform(tree);
  return tree.children[0] as Blockquote;
}

test('[!INFO] の引用は、アイコンと見出し付きの注意書きの箱になる', () => {
  const result = run(quote('[!INFO]\nビルド時は通信しません。'));
  assert.deepEqual(result.data, { hName: 'div', hProperties: { className: ['callout', 'callout-info'] } });

  const [title, body] = result.children;
  const titleData = title.data as { hProperties: unknown; hChildren: { tagName: string; children: unknown[] }[] };
  assert.deepEqual(titleData.hProperties, { className: ['callout-title'] });
  assert.deepEqual(titleData.hChildren.map((c) => c.tagName), ['svg', 'span']);
  assert.deepEqual(titleData.hChildren[1].children, [{ type: 'text', value: 'Info' }]);
  assert.deepEqual(body, { type: 'paragraph', children: [{ type: 'text', value: 'ビルド時は通信しません。' }] });
});

test('種類は大文字・小文字を区別せず、GitHub の名前も使える', () => {
  const kinds = { '[!warn]': 'warn', '[!Alert]': 'alert', '[!QUESTION]': 'question', '[!NOTE]': 'info', '[!WARNING]': 'warn', '[!CAUTION]': 'alert' };
  for (const [marker, kind] of Object.entries(kinds)) {
    const result = run(quote(`${marker}\n本文`));
    assert.deepEqual(dataOf(result)?.hProperties, { className: ['callout', `callout-${kind}`] }, marker);
  }
});

test('[!BOX] は見出しの無い枠になり、[!BOX] だけの行は消える', () => {
  const list: BlockContent = { type: 'list', children: [] };
  const result = run(quote('[!BOX]', list));
  assert.deepEqual(dataOf(result)?.hProperties, { className: ['callout', 'callout-box'] });
  assert.deepEqual(result.children, [list]);
});

test('普通の引用と、対応していない種類はそのまま', () => {
  for (const line of ['ただの引用', '[!UNKNOWN]\n本文', '文中の [!INFO] は対象外']) {
    const before = quote(line);
    const result = run(structuredClone(before));
    assert.deepEqual(result, before, line);
  }
});

test('リストの中など、入れ子の引用も変換する', () => {
  const inner = quote('[!INFO]\n本文');
  const tree: Root = {
    type: 'root',
    children: [{ type: 'list', children: [{ type: 'listItem', children: [inner] }] }],
  };
  transform(tree);
  assert.equal(dataOf(inner)?.hName, 'div');
});
