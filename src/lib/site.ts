// 複数のページ・OG画像・RSS で使うサイトの説明文。

export const SITE_DESCRIPTION =
  'nasuのポートフォリオサイト。アルゴリズムやプログラミングに関するブログと作品を公開しています。';
export const BLOG_DESCRIPTION = 'アルゴリズム、プログラミング、日々の学びを書いています。';
export const WORKS_DESCRIPTION = '個人開発・制作物を公開しています。';

/** ページの URL のパス。build.format: 'file' だとビルド時の Astro.url.pathname が
 *  /Blog/foo.html や /index.html になるので、公開される URL（/Blog/foo、/）に直す。 */
export function pagePath(pathname: string): string {
  return pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
}
