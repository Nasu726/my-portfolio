// GitHub と同じ書き方の注意書き・枠を作る remark プラグイン。
//   > [!INFO]
//   > 本文
// のように、引用の1行目が [!種類] のものを、引用ではなく注意書きの箱にする。
// 種類は info / warn / alert / question / box（枠だけ）。GitHub の名前（NOTE など）も使える。
// 大文字・小文字は区別しない。1行目の [!種類] の後ろに続く文字は本文として残す。
import type { Blockquote, Paragraph, Parent, Root } from 'mdast';

export type CalloutKind = 'info' | 'warn' | 'alert' | 'question' | 'box';

const KINDS: Record<string, CalloutKind> = {
  info: 'info',
  warn: 'warn',
  alert: 'alert',
  question: 'question',
  box: 'box',
  // GitHub の名前
  note: 'info',
  tip: 'info',
  important: 'info',
  warning: 'warn',
  caution: 'alert',
};

type TitledKind = Exclude<CalloutKind, 'box'>;

// 箱の上に出す見出し。枠（box）には見出しを付けない
const TITLES: Record<TitledKind, string> = {
  info: 'Info',
  warn: 'Warning',
  alert: 'Alert',
  question: 'Question',
};

// 見出しの前に出すアイコン（24x24、線で描く）の path
const ICONS: Record<TitledKind, string[]> = {
  info: ['M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20Z', 'M12 16v-4', 'M12 8h.01'],
  warn: ['M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z', 'M12 9v4', 'M12 17h.01'],
  alert: ['M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9Z', 'M12 8v4', 'M12 16h.01'],
  question: ['M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20Z', 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3', 'M12 17h.01'],
};

function icon(kind: TitledKind) {
  return {
    type: 'element',
    tagName: 'svg',
    properties: {
      className: ['callout-icon'],
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      ariaHidden: 'true',
    },
    children: ICONS[kind].map((d) => ({ type: 'element', tagName: 'path', properties: { d }, children: [] })),
  };
}

/** 見出しの段落。中身はアイコンと見出しの文字（HTML への変換時に hChildren が使われる） */
function titleNode(kind: TitledKind): Paragraph {
  const label = { type: 'element', tagName: 'span', properties: { className: ['callout-label'] }, children: [{ type: 'text', value: TITLES[kind] }] };
  return {
    type: 'paragraph',
    children: [],
    data: { hProperties: { className: ['callout-title'] }, hChildren: [icon(kind), label] } as Paragraph['data'],
  };
}

const MARKER = /^\[!(\w+)\][ \t]*(?:\r?\n)?/;

/** 引用の1行目が [!種類] なら、その種類を返す。対応していない種類や普通の引用は null */
export function calloutKind(quote: Blockquote): CalloutKind | null {
  const [first] = quote.children;
  if (first?.type !== 'paragraph') return null;
  const [text] = first.children;
  if (text?.type !== 'text') return null;
  const name = text.value.match(MARKER)?.[1];
  return name ? (KINDS[name.toLowerCase()] ?? null) : null;
}

/** 1行目の [!種類] を取り除く。その段落が空になったら段落ごと消す */
function removeMarker(quote: Blockquote): void {
  const first = quote.children[0] as Paragraph;
  const text = first.children[0] as { value: string };
  text.value = text.value.replace(MARKER, '');
  if (text.value === '') first.children.shift();
  if (first.children.length === 0) quote.children.shift();
}

function toCallout(quote: Blockquote, kind: CalloutKind): void {
  removeMarker(quote);
  if (kind !== 'box') quote.children.unshift(titleNode(kind));
  quote.data = { ...quote.data, hName: 'div', hProperties: { className: ['callout', `callout-${kind}`] } };
}

function visit(node: Parent): void {
  for (const child of node.children) {
    if (child.type === 'blockquote') {
      const kind = calloutKind(child);
      if (kind) toCallout(child, kind);
    }
    if ('children' in child) visit(child);
  }
}

export function remarkCallouts() {
  return (tree: Root) => visit(tree);
}
