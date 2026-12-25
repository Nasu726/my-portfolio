import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Category } from './categories';

// 記事ストア。Qiita APIから取得した記事を表示用フォーマットのままリポジトリに
// コミットして保持する。ビルド時はこのファイルを読むだけでネットワーク通信は発生しない。
// 新しい記事を反映したい時は `npm run qiita:update` を実行し、更新されたファイルをコミットする。
const STORE_PATH = path.join(process.cwd(), 'src/data/qiita-posts.json');

export type UnifiedPost = {
  title: string;
  description: string;
  pubDate: Date;
  tags: string[];
  href: string;
  external: boolean;
  badge?: string;
  /** 自分のブログ記事だけに付く。Qiita の記事と作品には付かない */
  category?: Category;
};

// 日本時間は UTC+9
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** Qiita の投稿日時を、カードに出す日付に直す。カードの日付は UTC で表示する（format.ts）ので、
 *  そのまま渡すと日本時間の朝9時より前の投稿が前日になる。UTC で読むと日本時間になるようにずらす */
export function qiitaDate(createdAt: string): Date {
  return new Date(new Date(createdAt).valueOf() + JST_OFFSET_MS);
}

/** Qiita の本文（Markdown）から、カードに出す説明文を作る */
export function excerptFromMarkdown(body: string, length = 100): string {
  const plain = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]+`/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    // Qiita の囲み記法（:::note warn ～ :::）は、囲みの行だけ消して中身は残す
    .replace(/^:::.*$/gm, '')
    // 見出し・箇条書き・引用・区切り線の記号。語の中のハイフン（Burrows-Wheeler など）は残す
    .replace(/^[\s#>-]+/gm, '')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > length ? `${plain.slice(0, length)}…` : plain;
}

type StoredPost = Omit<UnifiedPost, 'pubDate'> & { pubDate: string };

// ファイルが無い・JSONが壊れている場合はそのまま例外を投げてビルドを止める。
// 黙って空にすると、記事が消えたことに気付けないため
async function readStore(): Promise<UnifiedPost[]> {
  const raw = await readFile(STORE_PATH, 'utf-8');
  const posts = JSON.parse(raw) as StoredPost[];
  return posts.map((p) => ({ ...p, pubDate: qiitaDate(p.pubDate) }));
}

/** ストア済みのQiita記事のうち、minYear年以降のものをブログカード形式で返す。
 *  ストアが空の場合のみ、Qiitaのプロフィールページへ飛べるカードを1件返す。
 *  タグは出さない。タグページはこのサイトの記事と作品のタグだけで作るので、
 *  Qiita のタグを出すと /tags/ へのリンクが404になる。ストアにはタグを残しておく。 */
export async function fetchQiitaPosts(minYear = 2026): Promise<UnifiedPost[]> {
  const stored = await readStore();

  if (stored.length === 0) {
    return [
      {
        title: 'Qiitaで記事を読む',
        description: '記事ストアが空です。`npm run qiita:update` を実行してください。',
        pubDate: new Date(),
        tags: [],
        href: 'https://qiita.com/nasu726',
        external: true,
        badge: 'Qiita',
      },
    ];
  }

  return stored
    .filter((post) => post.pubDate.getUTCFullYear() >= minYear)
    .map((post) => ({ ...post, tags: [] }));
}
