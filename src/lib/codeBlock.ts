// コードブロックの見た目を、ブロックごとに選べるようにする Shiki の transformer。
//   ```text wrap
//   とても長い1行……
//   ```
// のように、言語名の後ろに wrap と書いたブロックは、横にスクロールせず枠の幅で折り返す（global.css の pre.code-wrap）。
// 折り返しは見た目だけで、テキストは変えない。コピーしても改行は入らない。
import type { ShikiTransformer } from 'shiki';

/** 言語名の後ろ（meta）に、単語として wrap が書いてあるか */
export function hasWrapOption(meta: string | undefined): boolean {
  return (meta ?? '').trim().split(/\s+/).includes('wrap');
}

export function transformerCodeWrap(): ShikiTransformer {
  return {
    name: 'nasu:code-wrap',
    pre(node) {
      if (hasWrapOption(this.options.meta?.__raw)) this.addClassToHast(node, 'code-wrap');
    },
  };
}
