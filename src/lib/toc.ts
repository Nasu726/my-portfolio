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

export interface TocRow extends TocHeading {
  /** 目次の上から数えた行の番号（0 から）。h2 も h3 も 1 行と数える */
  row: number;
}

export interface TocRowGroup {
  heading?: TocRow;
  children: TocRow[];
}

/** まとまりの中の h2 と h3 に、目次の上から数えた行の番号を振る。スマホで上の何行かだけ出すときに使う */
export function numberTocRows(groups: TocGroup[]): { groups: TocRowGroup[]; rowCount: number } {
  let row = 0;
  const numbered = groups.map(({ heading, children }) => ({
    heading: heading && { ...heading, row: row++ },
    children: children.map((c) => ({ ...c, row: row++ })),
  }));
  return { groups: numbered, rowCount: row };
}
