// 予約投稿の記事を公開するため、毎日 日本時間 0:00 に Cloudflare Pages を再ビルドする Worker。
// 記事を出すかどうかはビルド時に公開日時で判定している（src/lib/posts.ts）ので、ここでは毎日ビルドを起こすだけ。
// 起こし方は Pages の Deploy Hook（URL に POST するとビルドが始まる）。URL は秘密の値なので
// リポジトリには書かず、Worker の secret（DEPLOY_HOOK_URL）に入れる。手順は README.md。
export default {
  async scheduled(_controller, env) {
    if (!env.DEPLOY_HOOK_URL) {
      throw new Error('DEPLOY_HOOK_URL が設定されていません（npx wrangler secret put DEPLOY_HOOK_URL）');
    }
    const res = await fetch(env.DEPLOY_HOOK_URL, { method: 'POST' });
    // 失敗したら投げて、ダッシュボードの Cron の実行履歴にエラーとして残す
    if (!res.ok) {
      throw new Error(`Deploy Hook の呼び出しに失敗しました: HTTP ${res.status} ${await res.text()}`);
    }
  },
};
