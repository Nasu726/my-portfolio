// 記事本文の HTML（Markdown を変換した結果）を整える rehype プラグイン。
import type { Element, ElementContent, Root, RootContent } from 'hast';

type Parent = Root | Element;

function isWhitespace(node: RootContent): boolean {
  return node.type === 'text' && node.value.trim() === '';
}

/** href が、このサイト以外を指す http(s) のURLか。サイト内リンクや #見出し は対象外 */
function isExternal(href: string, site: URL): boolean {
  try {
    const url = new URL(href, site);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== site.hostname;
  } catch {
    return false;
  }
}

/** 外部サイトへのリンクを新しいタブで開く。
 *  rel="noopener" で、開いた先のページから元のタブを別のページへ移動させられないようにし
 *  （リバースタブナビング対策）、noreferrer でどのページから来たかも相手に伝えない */
export function rehypeExternalLinks({ site }: { site: string }) {
  const siteUrl = new URL(site);

  const visit = (node: Parent) => {
    for (const child of node.children) {
      if (child.type !== 'element') continue;
      if (child.tagName === 'a' && isExternal(String(child.properties.href ?? ''), siteUrl)) {
        // 既に付いている rel（nofollow など）は残す
        const rel = child.properties.rel;
        const current = Array.isArray(rel) ? rel.map(String) : String(rel ?? '').split(/\s+/);
        child.properties.target = '_blank';
        child.properties.rel = [...new Set([...current.filter(Boolean), 'noopener', 'noreferrer'])];
      }
      visit(child);
    }
  };

  return (tree: Root) => visit(tree);
}

function isImage(node: RootContent): node is Element {
  return node.type === 'element' && node.tagName === 'img';
}

/** 段落の中身が画像だけなら、その img 要素を返す（画像の間の改行は無視）。文中の画像は対象外 */
function imagesOnly(node: RootContent): Element[] | null {
  if (node.type !== 'element' || node.tagName !== 'p') return null;
  const content = node.children.filter(
    (child) => !isWhitespace(child) && !(child.type === 'element' && child.tagName === 'br'),
  );
  return content.length > 0 && content.every(isImage) ? content : null;
}

/** alt の末尾の `|50%`（記事の幅に対する画像の幅）を取り出し、残りを alt として返す。
 *  1〜100% 以外は指定とみなさず、alt のまま */
export function parseImageSize(rawAlt: string): { alt: string; width?: number } {
  const match = /^(.*?)\s*\|\s*(\d+(?:\.\d+)?)%$/.exec(rawAlt.trim());
  const width = match ? Number(match[2]) : 0;
  return match && width > 0 && width <= 100 ? { alt: match[1], width } : { alt: rawAlt.trim() };
}

function element(tagName: string, properties: Element['properties'], children: ElementContent[]): Element {
  return { type: 'element', tagName, properties, children };
}

/** 画像を <figure> にし、alt を画像の下のキャプションにも出す。幅の指定は CSS 変数で渡す（global.css） */
function figureOf(img: Element): Element {
  const { alt, width } = parseImageSize(String(img.properties.alt ?? ''));
  const caption = alt ? [element('figcaption', {}, [{ type: 'text', value: alt }])] : [];
  const properties = width ? { className: ['image-sized'], style: `--image-width: ${width}%` } : {};
  return element('figure', properties, [{ ...img, properties: { ...img.properties, alt } }, ...caption]);
}

/** 画像だけの段落を整える。
 *  - 1枚なら、alt か幅の指定があるときに <figure> にする
 *  - 改行だけで続けて書いた2枚以上は、横に並べる（.image-row） */
export function rehypeImageCaptions() {
  const visit = (node: Parent) => {
    node.children = node.children.map((child) => {
      const images = imagesOnly(child);
      if (images && images.length > 1) {
        return element('div', { className: ['image-row'] }, images.map(figureOf));
      }
      if (images) {
        const figure = figureOf(images[0]);
        return figure.children.length > 1 || figure.properties.style ? figure : child;
      }
      if (child.type === 'element') visit(child);
      return child;
    }) as ElementContent[];
  };

  return (tree: Root) => visit(tree);
}
