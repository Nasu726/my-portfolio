import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imageKind, localRefs, optimizationReasons, rewriteRefs, toWebpPath } from './images.ts';

test('画像の種類は拡張子で決め、大文字小文字は区別しない', () => {
  assert.equal(imageKind('a/IMG_1.HEIC'), 'heic');
  assert.equal(imageKind('a/IMG_1.heif'), 'heic');
  assert.equal(imageKind('a/x.JPG'), 'photo');
  assert.equal(imageKind('a/x.jpeg'), 'photo');
  assert.equal(imageKind('a/x.png'), 'graphic');
  assert.equal(imageKind('a/x.webp'), 'webp');
});

test('GIF・SVG・AVIF と、ファイル名に .keep. を含む画像は対象外', () => {
  assert.equal(imageKind('a/x.gif'), undefined);
  assert.equal(imageKind('a/x.svg'), undefined);
  assert.equal(imageKind('a/x.avif'), undefined);
  assert.equal(imageKind('a/diagram.keep.png'), undefined);
  // フォルダ名の .keep. は関係ない
  assert.equal(imageKind('a.keep.b/x.png'), 'graphic');
});

test('処理が要る理由を返す。最適化済みの WebP には何も返さない', () => {
  const max = 1600;
  assert.deepEqual(optimizationReasons('a.heic', undefined, max), ['heic']);
  assert.deepEqual(optimizationReasons('a.webp', { width: 1600, hasMetadata: false }, max), []);
  assert.deepEqual(optimizationReasons('a.webp', { width: 1601, hasMetadata: false }, max), ['too-wide']);
  assert.deepEqual(optimizationReasons('a.webp', { width: 800, hasMetadata: true }, max), ['metadata']);
  assert.deepEqual(optimizationReasons('a.jpg', { width: 800, hasMetadata: false }, max), ['not-webp']);
  assert.deepEqual(optimizationReasons('a.png', { width: 3000, hasMetadata: true }, max), [
    'too-wide',
    'metadata',
    'not-webp',
  ]);
  assert.deepEqual(optimizationReasons('a.keep.png', { width: 3000, hasMetadata: true }, max), []);
});

test('アニメーションする画像は、作り直すと止まってしまうので触らない', () => {
  assert.deepEqual(optimizationReasons('a.png', { width: 3000, hasMetadata: true, animated: true }, 1600), []);
  assert.deepEqual(optimizationReasons('a.webp', { width: 3000, hasMetadata: true, animated: true }, 1600), []);
});

test('コードブロックとインラインコードの中は参照とみなさず、参照の定義（[id]: パス）は拾う', () => {
  const md = [
    '```md',
    '![例](./images/example.png)',
    '```',
    '書き方は `![説明](./images/inline.png)` です。',
    '![本物](./images/real.png)',
    '[ref]: ./images/defined.jpg "title"',
  ].join('\n');
  assert.deepEqual(
    localRefs(md).map((r) => r.ref),
    ['./images/real.png', './images/defined.jpg'],
  );
  const renamed = new Map([['src/a/images/defined.jpg', 'src/a/images/defined.webp']]);
  assert.match(rewriteRefs(md, 'src/a', renamed).markdown, /^\[ref\]: \.\/images\/defined\.webp "title"$/m);
});

test('変換後のパスは拡張子だけを .webp にする', () => {
  assert.equal(toWebpPath('src/a/IMG_1.JPG'), 'src/a/IMG_1.webp');
  assert.equal(toWebpPath('src/a/x.tar.png'), 'src/a/x.tar.webp');
  assert.equal(toWebpPath('src/a/x.webp'), 'src/a/x.webp');
});

test('記事の中の相対パスの参照だけを集める', () => {
  const md = [
    '![a|40%](./images/a.jpg)',
    '![b](<./images/b c.png> "title")',
    '<img src="images/d.png" alt="">',
    '![url](https://example.com/e.jpg) ![proto](//cdn.example.com/f.jpg)',
    '![abs](/g.png) [anchor](#h) ![data](data:image/png;base64,AAAA)',
  ].join('\n');
  assert.deepEqual(
    localRefs(md).map((r) => r.ref),
    ['./images/a.jpg', './images/b c.png', 'images/d.png'],
  );
});

test('改名した画像を指す参照だけを書き換え、書き方（./ の有無など）は保つ', () => {
  const md = [
    '![写真|40%](./images/c3.jpeg)',
    '![写真](images/c3.jpeg)',
    '<!-- ![コメントの中](./images/c3.jpeg) -->',
    '<img src="./images/c3.jpeg">',
    '![同じ画像を別の書き方で](../a/images/skewb.JPG)',
    '![別のフォルダの同名画像](../b/images/c3.jpeg)',
    '![URL](https://example.com/images/c3.jpeg)',
  ].join('\n');
  const renamed = new Map([
    ['src/content/blog/a/images/c3.jpeg', 'src/content/blog/a/images/c3.webp'],
    ['src/content/blog/a/images/skewb.JPG', 'src/content/blog/a/images/skewb.webp'],
  ]);
  const result = rewriteRefs(md, 'src/content/blog/a', renamed);
  assert.equal(result.count, 5);
  assert.equal(
    result.markdown,
    [
      '![写真|40%](./images/c3.webp)',
      '![写真](images/c3.webp)',
      '<!-- ![コメントの中](./images/c3.webp) -->',
      '<img src="./images/c3.webp">',
      '![同じ画像を別の書き方で](../a/images/skewb.webp)',
      '![別のフォルダの同名画像](../b/images/c3.jpeg)',
      '![URL](https://example.com/images/c3.jpeg)',
    ].join('\n'),
  );
});

test('パーセントエンコードされた参照も、指している画像で判定する', () => {
  const renamed = new Map([['src/a/写真 1.jpg', 'src/a/写真 1.webp']]);
  const result = rewriteRefs('![x](./%E5%86%99%E7%9C%9F%201.jpg)', 'src/a', renamed);
  assert.equal(result.markdown, '![x](./%E5%86%99%E7%9C%9F%201.webp)');
});
