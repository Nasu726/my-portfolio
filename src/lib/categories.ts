// ブログ記事のカテゴリ。記事の frontmatter に `category: 技術` のように1つだけ書く（必須）。
// 一覧のカードでは、左端の色のバーとカテゴリ名で区別する。
//
// 迷ったときの分け方
// - エッセイと雑記: 一番伝えたいのが自分の考えならエッセイ、出来事・紹介・ネタなら雑記。
//   一言でまとめて「〜と思う」になればエッセイ、「〜に行った」「〜してみた」になれば雑記
// - ゲームと制作: 遊ぶ・見る話はゲーム、作る話は制作
export const CATEGORIES = ['技術', '制作', '言語', '趣味', 'ゲーム', 'エッセイ', '雑記'] as const;

export type Category = (typeof CATEGORIES)[number];

/** カテゴリごとの、カード左端のバー（bar）とカテゴリ名（label）の色 */
export const CATEGORY_STYLES: Record<Category, { bar: string; label: string }> = {
  技術: { bar: 'bg-sky-500', label: 'bg-sky-50 text-sky-700' },
  制作: { bar: 'bg-violet-500', label: 'bg-violet-50 text-violet-700' },
  言語: { bar: 'bg-rose-500', label: 'bg-rose-50 text-rose-700' },
  趣味: { bar: 'bg-amber-500', label: 'bg-amber-50 text-amber-700' },
  ゲーム: { bar: 'bg-slate-700', label: 'bg-slate-100 text-slate-700' },
  エッセイ: { bar: 'bg-teal-500', label: 'bg-teal-50 text-teal-700' },
  雑記: { bar: 'bg-green-500', label: 'bg-green-50 text-green-700' },
};
