// 記事の目次の組み立て。h2 ごとに、その下の h3 をまとめる。

export interface TocHeading {
  depth: number;
  slug: string;
  text: string;
}

export interface TocGroup {
  /** まとまりの h2。記事が h2 より先に h3 で始まるときだけ、最初のまとまりは h2 なし */
  heading?: TocHeading;
  children: TocHeading[];
}

/** h2 と h3 を、h2 ごとのまとまりに分ける。h2 と h3 以外の見出しは入れない */
export function groupTocHeadings(headings: TocHeading[]): TocGroup[] {
  const groups: TocGroup[] = [];
  for (const h of headings) {
    if (h.depth === 2) {
      groups.push({ heading: h, children: [] });
    } else if (h.depth === 3) {
      if (groups.length === 0) groups.push({ children: [] });
      groups[groups.length - 1].children.push(h);
    }
  }
  return groups;
}
