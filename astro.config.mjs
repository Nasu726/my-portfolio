import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { remarkEmbed } from './src/lib/embed.ts';
import { remarkCallouts } from './src/lib/callout.ts';
import { rehypeExternalLinks, rehypeImageCaptions } from './src/lib/articleHtml.ts';
import { transformerCodeWrap } from './src/lib/codeBlock.ts';

const site = 'https://nasu.uk';

export default defineConfig({
  site,
  // URL は末尾の / なしにそろえる（開発サーバーと同じ）。ページを Blog/foo.html の形で出力すると、
  // Cloudflare Pages が /Blog/foo で配信し、以前の /Blog/foo/ は /Blog/foo へ 308 リダイレクトする。
  trailingSlash: 'never',
  build: { format: 'file' },
  // サイト内のリンクは、マウスを乗せた時点で先に読み込んでおく
  prefetch: { prefetchAll: true },
  // ひみつの部屋（404 の「それとも...」から入る）は、サイトマップに載せない
  integrations: [sitemap({ filter: (page) => !page.includes('/secret-room') })],
  vite: {
    plugins: [tailwindcss()],
  },
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath, [remarkEmbed, { site }], remarkCallouts],
      rehypePlugins: [rehypeKatex, [rehypeExternalLinks, { site }], rehypeImageCaptions],
    }),
    // ```text wrap のように wrap を付けたコードブロックは折り返す（src/lib/codeBlock.ts）
    shikiConfig: { transformers: [transformerCodeWrap()] },
  },
});
