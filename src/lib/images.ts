// 記事の画像をコミット前に縮める処理（scripts/optimize-images.mjs）のうち、ファイルを触らない判定。
// パスはすべて / 区切りのリポジトリからの相対パスで扱う。
import { posix } from 'node:path';

/** heic: iPhone の写真（読み込みに別のデコーダーが要る）、photo: 写真（不可逆 WebP にする）、
 *  graphic: 図・スクショ・透過（ロスレス WebP にする）、webp: 変換済みかもしれない WebP */
export type ImageKind = 'heic' | 'photo' | 'graphic' | 'webp';

const KIND_BY_EXT: Record<string, ImageKind> = {
  '.heic': 'heic',
  '.heif': 'heic',
  '.jpg': 'photo',
  '.jpeg': 'photo',
  '.png': 'graphic',
  '.webp': 'webp',
};

/** 画像の種類。対象外（GIF・SVG・AVIF など、ファイル名に `.keep.` を含む画像）は undefined */
export function imageKind(path: string): ImageKind | undefined {
  const name = posix.basename(path);
  if (name.includes('.keep.')) return undefined;
  return KIND_BY_EXT[posix.extname(name).toLowerCase()];
}

export interface ImageInfo {
  /** 向きを直したあとの幅 */
  width: number;
  /** EXIF・XMP・IPTC・ICC プロファイルのどれかがある */
  hasMetadata: boolean;
  /** アニメーション（複数フレーム）の画像。作り直すと1枚目だけになるので触らない */
  animated?: boolean;
}

export type Reason = 'heic' | 'too-wide' | 'metadata' | 'not-webp';

/** 処理が要る理由。空なら最適化済みとみなして触らない（何度実行しても変わらないように） */
export function optimizationReasons(path: string, info: ImageInfo | undefined, maxWidth: number): Reason[] {
  const kind = imageKind(path);
  if (kind === undefined) return [];
  if (kind === 'heic' || info === undefined) return ['heic'];
  if (info.animated) return [];
  const reasons: Reason[] = [];
  if (info.width > maxWidth) reasons.push('too-wide');
  if (info.hasMetadata) reasons.push('metadata');
  if (kind !== 'webp') reasons.push('not-webp');
  return reasons;
}

/** 拡張子だけを .webp にしたパス */
export function toWebpPath(path: string): string {
  return path.slice(0, path.length - posix.extname(path).length) + '.webp';
}

export interface Ref {
  /** 参照の文字列（`./images/a.jpg` など） */
  ref: string;
  /** Markdown の中での ref の開始位置 */
  index: number;
}

// `](パス)`・`](<パス> "title")`、HTML の src="パス"、参照の定義 `[id]: パス`
const REF_PATTERN =
  /\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)|\bsrc\s*=\s*["']([^"']+)["']|^ {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*(?:<([^>\n]+)>|(\S+))/dgm;
// https: や data: などのスキーム付き、//、/ 始まり（public）、# だけのリンクは、記事の隣の画像ではない
const NOT_LOCAL = /^(?:[a-z][a-z\d+.-]*:|\/|#)/i;
// コードブロックとインラインコード。書き方の例なので参照とみなさない
const CODE = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[^\n]*$|`[^`\n]+`/gm;

/** 記事の中の相対パスの参照。HTML コメントの中は見るが、コードの中は見ない */
export function localRefs(markdown: string): Ref[] {
  // 位置がずれないよう、コードは同じ長さの空白に置き換えてから探す
  const text = markdown.replace(CODE, (code) => code.replace(/[^\r\n]/g, ' '));
  const refs: Ref[] = [];
  for (const m of text.matchAll(REF_PATTERN)) {
    const group = [1, 2, 3, 4, 5].find((i) => m[i] !== undefined);
    if (group === undefined) continue;
    const ref = m[group];
    if (!NOT_LOCAL.test(ref)) refs.push({ ref, index: m.indices![group][0] });
  }
  return refs;
}

/** 記事のあるフォルダから見た参照を、リポジトリからのパスにする */
export function resolveRef(mdDir: string, ref: string): string {
  let decoded = ref;
  try {
    decoded = decodeURI(ref);
  } catch {
    // % の使い方がおかしい参照はそのまま扱う
  }
  return posix.normalize(posix.join(mdDir, decoded));
}

/** renamed（元のパス → 新しいパス）の画像を指す参照の拡張子を書き換える。
 *  `./` の有無やエンコードなど、参照の書き方はそのまま残す */
export function rewriteRefs(
  markdown: string,
  mdDir: string,
  renamed: ReadonlyMap<string, string>,
): { markdown: string; count: number } {
  let out = '';
  let last = 0;
  let count = 0;
  for (const { ref, index } of localRefs(markdown)) {
    const target = renamed.get(resolveRef(mdDir, ref));
    if (target === undefined) continue;
    const newRef = ref.slice(0, ref.length - posix.extname(ref).length) + posix.extname(target);
    out += markdown.slice(last, index) + newRef;
    last = index + ref.length;
    count++;
  }
  return { markdown: out + markdown.slice(last), count };
}
