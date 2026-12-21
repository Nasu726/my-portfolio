/**
 * タグ名をURLパスセグメントとして安全な「スラグ」に変換する。
 *
 * `+` のような記号はURL/クエリ文字列のデコード処理の過程でスペースとして
 * 誤解釈されたり、ルーティングの正規表現マッチングで特殊文字として扱われたりして
 * 404の原因になりやすい（例: "C++" タグ）。該当する記号だけを安全な文字に置き換える。
 * 日本語などのUnicode文字はAstroが内部で適切にエンコード/デコードするため、そのまま使う。
 */
export function tagToSlug(tag: string): string {
  return tag
    .replace(/\+/g, '-plus')
    .replace(/[#?/%&]/g, '-');
}

/** 記事ごとのタグの一覧から、[タグ, 付いている記事の数] を多い順に返す。同じ数なら名前順 */
export function countTags(tagLists: string[][]): [tag: string, count: number][] {
  const tags = tagLists.flat();
  return [...new Set(tags)]
    .map((tag): [string, number] => [tag, tags.filter((t) => t === tag).length])
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, 'ja'));
}
