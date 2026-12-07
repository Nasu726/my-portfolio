[nasu.uk](https://nasu.uk)

## 開発

clone したら、一度だけコミット前のフック（`.githooks/pre-commit`）を有効にする。

```sh
git config core.hooksPath .githooks
```

記事の画像か Markdown をコミットするとき、フックが次のことをする。

- **画像を縮めて WebP にする**（`src/content/` の画像だけ。`scripts/optimize-images.mjs`）
  - 写真（JPEG・iPhone の HEIC）は不可逆、図・スクショ（PNG）はロスレス。幅 1600px を超える画像は縮める。EXIF・GPS などは消し、色は sRGB にする。
  - 拡張子が変わった画像は、記事の中の参照も書き換える。
  - 元画像は `.image-originals/`（Git の対象外）に同じパスで移す。
  - 最適化済みの画像は触らない（何度実行しても変わらない）。ファイル名に `.keep.` を含む画像（`diagram.keep.png` など）と GIF・SVG・AVIF も触らない。
- 記事が指している画像がコミットに含まれていなければ、コミットを止めて理由を表示する。
- リンクカードと X の投稿の情報を取得して、同じコミットに入れる（`scripts/update-link-cards.mjs`）。

コミットせずに縮めるときは `npm run images:optimize -- <ファイルかフォルダ>`。判定のテストは `npm test`（`src/lib/images.test.ts`）。

## ライセンス

| 対象 | 扱い |
|---|---|
| サイトのソースコード | [MIT License](LICENSE) |
| 記事中のコード片（コードブロック） | [MIT License](LICENSE) |
| 記事・作品の文章や画像（`src/content/blog/`、`src/content/works/`）、アイコン画像（`public/nasucat.webp`） | © 2026 nasu. All rights reserved. 無断転載を禁じます |
| フォント（`src/assets/fonts/Noto_Sans_JP/`、npm パッケージの `@fontsource-variable/noto-sans-jp`） | SIL Open Font License 1.1 |
| リンクカード・埋め込みに表示される外部ページの内容 | 各権利者に帰属 |
