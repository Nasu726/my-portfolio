# publish-cron

予約投稿の記事を公開するため、毎日 日本時間 0:00 に Cloudflare Pages を再ビルドする Worker です。
Pages の Deploy Hook（URL に POST するとビルドが始まる）を呼ぶだけで、サイト本体とは別にデプロイします。

## 初回の設定

コマンドはすべて、このフォルダ（`workers/publish-cron`）で実行します。

1. Cloudflare にログインする

   ```
   npx wrangler login
   ```

2. Worker をデプロイする

   ```
   npx wrangler deploy
   ```

3. Deploy Hook の URL を secret に登録する（URL は貼り付けて入力。リポジトリには書かない）

   ```
   npx wrangler secret put DEPLOY_HOOK_URL
   ```

## 動作の確認

- Cloudflare のダッシュボードで Workers & Pages → `nasu-uk-publish-cron` → Settings → Triggers に `0 15 * * *` があること。
- 翌日 0:00 過ぎに、Pages のデプロイ一覧に Deploy Hook から始まったビルドが増えていること。
- 失敗したときは、Worker の Logs（Cron の実行履歴）にエラーが出ます。

## Deploy Hook の URL が漏れたら

Pages の Settings → Builds で、その Deploy Hook を削除して作り直し、手順 3 で登録し直します。
