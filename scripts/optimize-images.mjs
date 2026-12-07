// 記事の画像をコミット前に縮めて WebP にし、記事の中の参照も書き換えるスクリプト。
// Git は一度コミットした画像を履歴に残し続けるので、大きな元画像はコミットする前に縮める。
//   npm run images:optimize               stage 済みの画像（.githooks/pre-commit から呼ぶ）。結果も stage する
//   npm run images:optimize -- <パス>...  指定したファイル・フォルダの中の画像。stage はしない
// 元画像は .image-originals/（Git の対象外）に同じパスで移す。判定の詳細は src/lib/images.ts。
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { posix, relative, resolve } from 'node:path';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import zlib from 'node:zlib';
import decodeHeic from 'heic-decode';
import sharp from 'sharp';
import { imageKind, localRefs, optimizationReasons, resolveRef, rewriteRefs, toWebpPath } from '../src/lib/images.ts';

// 本文の最大幅 672 CSS px × DPR2 = 1344px に、拡大して見るときや DPR の高い画面のための余裕を足した幅。
// 2026-12-07 に記事の写真・スクショ・透過画像で 1344/1600/2016 を比べ、見た目と容量から決めた
const MAX_WIDTH = 1600;
// Astro がビルド時に WebP の既定の画質（80）で圧縮し直すので、劣化が重ならないよう少し上にする（同上）
const QUALITY = 85;
const CONTENT_DIR = 'src/content';
const ORIGINALS_DIR = '.image-originals';
const IMAGE_REF = /\.(?:heic|heif|jpe?g|png|webp|gif|svg|avif)$/i;

sharp.cache(false); // Windows で元画像を消すときに、開いたままで失敗しないように
// git に渡すパスの [ ] * ? をワイルドカードとして扱わせない（photo[1].jpg など）
process.env.GIT_LITERAL_PATHSPECS = '1';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const toPosix = (p) => p.replaceAll('\\', '/').replace(/^\.\//, '');

/** 作業ツリーと stage の内容が同じか（stage していない変更がないか） */
function isClean(file) {
  try {
    execFileSync('git', ['diff', '--quiet', '--', file]);
    return true;
  } catch {
    return false;
  }
}

/** stage した追加・変更のファイル。移動（git mv）も追加として数える */
function stagedFiles(pattern) {
  return git('diff', '--cached', '--name-only', '--no-renames', '--diff-filter=AM', '-z')
    .split('\0')
    .filter((f) => f.startsWith(`${CONTENT_DIR}/`) && pattern.test(f));
}

/** 指定したファイルと、フォルダの中の画像。src/content/ の外は扱わない（.image-originals/ や dist/ を含めないため） */
function listImages(paths) {
  return paths.flatMap((p) => {
    const path = toPosix(relative(process.cwd(), resolve(p)));
    if (path !== CONTENT_DIR && !path.startsWith(`${CONTENT_DIR}/`)) {
      console.error(`${p}: ${CONTENT_DIR}/ の中のファイルかフォルダを指定してください`);
      process.exit(1);
    }
    if (!statSync(path).isDirectory()) return [path];
    return readdirSync(path, { recursive: true }).map((f) => posix.join(path, toPosix(String(f))));
  }).filter((f) => imageKind(f) !== undefined);
}

// ---- 画像の変換 ----

/** HEIC の colr ボックスにある ICC プロファイル（iPhone は Display P3）。
 *  ponytail: ファイルの先頭から最初に見つかったものを主画像のものとみなす。違う画像が出てきたら box を順にたどる */
function heicIccProfile(buf) {
  const i = buf.indexOf('colrprof');
  return i < 4 ? undefined : buf.subarray(i + 8, i - 4 + buf.readUInt32BE(i - 4));
}

/** PNG の IHDR の直後に iCCP（ICC プロファイル）を差し込む。sharp は raw の画素に色空間を指定できないため */
function pngWithIcc(png, icc) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([head, body, crc]);
  };
  const IHDR_END = 8 + 4 + 4 + 13 + 4; // シグネチャ + IHDR（長さ・種類・データ・CRC）
  const iccp = chunk('iCCP', Buffer.concat([Buffer.from('icc\0\0'), zlib.deflateSync(icc)]));
  return Buffer.concat([png.subarray(0, IHDR_END), iccp, png.subarray(IHDR_END)]);
}

/** HEIC を、色空間の情報付きの PNG にする。向きは libheif が直したものが返る（EXIF で回し直さない） */
async function heicToPng(buf) {
  const { width, height, data } = await decodeHeic({ buffer: buf });
  let opaque = true;
  for (let i = 3; i < data.length && opaque; i += 4) opaque = data[i] === 255;
  let img = sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 } });
  if (opaque) img = img.removeAlpha();
  // 4800万画素のまま PNG にすると遅いので、先に縮める
  const png = await img.resize({ width: MAX_WIDTH, withoutEnlargement: true }).png({ compressionLevel: 1 }).toBuffer();
  const icc = heicIccProfile(buf);
  return icc ? pngWithIcc(png, icc) : png;
}

async function inspect(file) {
  if (imageKind(file) === 'heic') return undefined;
  const m = await sharp(readFileSync(file)).metadata();
  return {
    width: m.autoOrient?.width ?? m.width,
    hasMetadata: Boolean(m.exif || m.xmp || m.iptc || m.icc),
    animated: (m.pages ?? 1) > 1,
  };
}

/** 画像のチャンクが VP8L（ロスレス）か。不可逆なら VP8 のチャンクが先に来る（画素のデータの中の偶然の一致を拾わない） */
function isLosslessWebp(buf) {
  const lossless = buf.indexOf('VP8L');
  const lossy = buf.indexOf('VP8 ');
  return lossless >= 0 && (lossy < 0 || lossless < lossy);
}

/** WebP にする。図・スクショ（PNG）とロスレスの WebP はロスレスのまま。
 *  向きを直して、sRGB にして、メタデータ（EXIF・GPS など）は残さない（sharp の既定） */
async function encode(file) {
  const kind = imageKind(file);
  const buf = readFileSync(file);
  const input = kind === 'heic' ? await heicToPng(buf) : buf;
  const lossless = kind === 'graphic' || (kind === 'webp' && isLosslessWebp(buf));
  const img = sharp(input).rotate().resize({ width: MAX_WIDTH, withoutEnlargement: true });
  const out = await (lossless ? img.webp({ lossless: true }) : img.webp({ quality: QUALITY })).toBuffer();
  const meta = await sharp(out).metadata(); // 読み直せることを確かめてから使う
  if (!meta.width) throw new Error('変換した画像を読み込めませんでした');
  return { out, before: buf.length, width: meta.width };
}

// ---- 記事の参照 ----

function markdownFiles() {
  return readdirSync(CONTENT_DIR, { recursive: true })
    .map((f) => posix.join(CONTENT_DIR, toPosix(String(f))))
    .filter((f) => f.endsWith('.md'));
}

/** 改名した画像を指す参照を書き換えた記事。変わらない記事は含めない */
function rewriteMarkdown(renamed) {
  const changed = new Map();
  if (renamed.size === 0) return changed;
  for (const md of markdownFiles()) {
    const { markdown, count } = rewriteRefs(readFileSync(md, 'utf8'), posix.dirname(md), renamed);
    if (count > 0) changed.set(md, markdown);
  }
  return changed;
}

/** 記事が指している画像のうち、コミット後（手動実行なら変換後）に存在しないもの */
function brokenRefs(mdFiles, rewritten, renamed, staged) {
  const index = staged ? new Set(git('ls-files', '-z', CONTENT_DIR).split('\0')) : undefined;
  const newPaths = new Set(renamed.values());
  const exists = (p) => newPaths.has(p) || (!renamed.has(p) && (index ? index.has(p) : existsSync(p)));
  return mdFiles.flatMap((md) => {
    const text = rewritten.get(md) ?? readFileSync(md, 'utf8');
    return localRefs(text)
      .filter(({ ref }) => IMAGE_REF.test(ref) && !exists(resolveRef(posix.dirname(md), ref)))
      .map(({ ref }) => `${md}: ${ref} が見つかりません${staged ? '（画像を git add しましたか？）' : ''}`);
  });
}

// ---- 実行 ----

/** 元画像を .image-originals/ にコピーする。同じ名前が既にあれば時刻を付ける */
function backup(file) {
  let dest = posix.join(ORIGINALS_DIR, file);
  if (existsSync(dest)) dest = dest.replace(/(\.[^./]+)$/, `.${Date.now()}$1`);
  mkdirSync(posix.dirname(dest), { recursive: true });
  copyFileSync(file, dest);
}

/** worker に1枚変換させる */
function encodeIn(worker, file) {
  return new Promise((resolve, reject) => {
    const settle = (fn) => (value) => {
      worker.off('message', onMessage);
      worker.off('error', onError);
      fn(value);
    };
    const onMessage = settle(resolve);
    const onError = settle(reject);
    worker.on('message', onMessage);
    worker.on('error', onError);
    worker.postMessage(file);
  });
}

/** CPU の数だけ worker を立てて並列に変換する。HEIC のデコード（wasm）は JS のスレッドを占有するため。
 *  ponytail: 4800万画素の HEIC は 1 worker あたり 0.5GB ほど使う。メモリが足りなくなったら worker の数を絞る */
async function encodeAll(files) {
  const results = new Array(files.length);
  let next = 0;
  const run = async () => {
    const worker = new Worker(new URL(import.meta.url));
    try {
      for (let i = next++; i < files.length; i = next++) results[i] = await encodeIn(worker, files[i]);
    } finally {
      await worker.terminate();
    }
  };
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), files.length) }, run));
  return results;
}

/** 処理が要る画像を変換する。問題があれば problems に理由を集める（ここではファイルを変えない） */
async function plan(files, staged) {
  const problems = [];
  const todo = [];
  for (const file of files) {
    try {
      const reasons = optimizationReasons(file, await inspect(file), MAX_WIDTH);
      if (reasons.length === 0) continue;
      if (staged && !isClean(file)) problems.push(`${file}: stage していない変更があります。git add してからコミットしてください`);
      else todo.push({ file, reasons });
    } catch (e) {
      problems.push(`${file}: 画像を読み込めませんでした（${e.message}）`);
    }
  }
  const encoded = await encodeAll(todo.map((t) => t.file));
  const results = [];
  todo.forEach(({ file, reasons }, i) => {
    const { ok, error, out, before, width } = encoded[i];
    if (!ok) problems.push(`${file}: 変換できませんでした（${error}）`);
    // 形式を変えるだけで大きくなるなら、元のまま残す
    else if (!(reasons.length === 1 && reasons[0] === 'not-webp' && out.length >= before)) {
      results.push({ file, dest: toWebpPath(file), out, before, width, reasons });
    }
  });
  const dests = results.map((r) => r.dest);
  for (const r of results) {
    if (r.dest !== r.file && existsSync(r.dest)) problems.push(`${r.file}: ${r.dest} が既にあります`);
    else if (dests.indexOf(r.dest) !== dests.lastIndexOf(r.dest)) problems.push(`${r.file}: 変換後の名前 ${r.dest} が他の画像と重なります`);
  }
  return { results, problems };
}

/** 元画像は先にコピーしてから消すので、途中で失敗しても必ずどこかに残る */
function apply(results, rewritten, staged) {
  try {
    for (const { file, dest, out, before, width, reasons } of results) {
      backup(file);
      writeFileSync(dest, out);
      if (dest !== file) unlinkSync(file);
      if (staged) {
        if (dest !== file) git('rm', '--cached', '--quiet', '--', file);
        git('add', '--', dest);
      }
      const kb = (n) => `${Math.round(n / 1024)}KB`;
      console.log(`${file} → ${dest}（${kb(before)} → ${kb(out.length)}、幅 ${width}px、理由: ${reasons.join(', ')}）`);
    }
    const tracked = new Set(git('ls-files', '-z', CONTENT_DIR).split('\0'));
    for (const [md, text] of rewritten) {
      writeFileSync(md, text);
      if (staged && tracked.has(md)) git('add', '--', md);
      console.log(`${md}: 画像の参照を書き換えました${staged && !tracked.has(md) ? '（Git の対象外なので stage していません）' : ''}`);
    }
  } catch (e) {
    console.error(`途中で失敗しました（${e.message}）。元画像は ${ORIGINALS_DIR}/ に同じパスで残っています。git status で状態を確かめてください`);
    process.exit(1);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const staged = args.length === 0;
  const files = staged ? stagedFiles(IMAGE_REF).filter((f) => imageKind(f) !== undefined) : listImages(args);
  const { results, problems } = await plan(files, staged);
  const renamed = new Map(results.filter((r) => r.dest !== r.file).map((r) => [r.file, r.dest]));
  const rewritten = rewriteMarkdown(renamed);
  // `git commit <パス>` は一時的な index でコミットするので、ここで stage し直すと本来の index と食い違う
  const partialCommit = /next-index/.test(posix.basename(toPosix(process.env.GIT_INDEX_FILE ?? '')));
  if (staged && partialCommit && (results.length > 0 || rewritten.size > 0)) {
    problems.push('`git commit <パス>` では画像を変換できません。git add してから、パスを付けずに git commit してください');
  }
  if (staged) {
    for (const md of rewritten.keys()) {
      if (!isClean(md)) problems.push(`${md}: 画像の参照を書き換える必要がありますが、stage していない変更があります。git add してからコミットしてください`);
    }
  }
  const checked = new Set([...(staged ? stagedFiles(/\.md$/) : []), ...rewritten.keys()]);
  problems.push(...brokenRefs([...checked], rewritten, renamed, staged));
  if (problems.length > 0) {
    console.error(['画像の確認で問題が見つかったので、何も変更していません:', ...problems.map((p) => `  - ${p}`)].join('\n'));
    process.exit(1);
  }
  apply(results, rewritten, staged);
}

if (isMainThread) {
  await main();
} else {
  // worker: 受け取ったパスの画像を変換して返す（encodeAll から使う）
  parentPort.on('message', async (file) => {
    try {
      parentPort.postMessage({ ok: true, ...(await encode(file)) });
    } catch (e) {
      parentPort.postMessage({ ok: false, error: e.message });
    }
  });
}
