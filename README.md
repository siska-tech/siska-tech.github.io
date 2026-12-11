# SISKA TECH website

GitHub Pages 向けの静的サイト。英語は `/`、日本語は `/ja/`。Node.js 24 でプレビューと再生成ができる。

```sh
node scripts/build.mjs
node scripts/preview.mjs
```

[ローカルプレビュー](http://127.0.0.1:4173/)を開く。公開する HTML、CSS、JavaScript と素材はリポジトリに含まれる。

## 更新

- `data/projects.json` にプロジェクトの原稿と公開情報のリンクを登録する。
- `data/site.json` に日英の UI 文言、技術体系、分類と Playground を登録する。
- `node scripts/build.mjs` で日英の HTML、sitemap、robots.txt を生成する。旧デモは各ディレクトリで管理する。
- `node scripts/github-metadata.mjs` は Star 数と最終 push 日だけを `data/github-metadata.json` に取得する。失敗時は既存のスナップショットで生成できる。
- Actions は PR で生成差分を検査し、週次と手動実行で最新スナップショットと HTML を成果物に保存する。更新を公開版に採用する際は成果物を確認し、スナップショットと生成済みファイルを通常の変更と同じ手順で取り込む。

[監査](docs/SITE_AUDIT.md) · [情報設計](docs/INFORMATION_ARCHITECTURE.md) · [コンテンツと素材](docs/CONTENT_INVENTORY.md) · [デザイン](docs/DESIGN_SYSTEM.md)
