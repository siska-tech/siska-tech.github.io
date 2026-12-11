# SISKA TECH サイト監査

監査日 2026-12-11 JST。対象は siska-tech/siska-tech.github.io の main、開始点は `39f6048d3cd927dff6bbfde1cfb53bdfc92bb26b`。初期フォルダは空だったため公開リポジトリを取得し、変更のないチェックアウトを確認した。公開ルートの HTML とチェックアウトの HTML は SHA-256 が一致した。

## 現行サイト

ルートは単一の HTML とインライン CSS。ビルド設定・サイト用パッケージ・Actions ワークフロー・ルート LICENSE はない。レトロ系ツールと xlsxzero に偏り、分野横断の設計思想や KAGURA・KotoOS の活動、確認済み機能と研究段階の区別が見えづらい。ルートには言語切り替え、検索、技術関係図、OG、サイトマップがない。公開 HTML の一致は確認済み。Pages の管理設定 API は未認証のレート制限により未確認。現行の静的配信で動く成果物をコミット対象とする。

## 公開範囲

公開アカウントの users API は 30 件を返した。Organization 用のエンドポイントでは一覧を取得できなかった。公開プロフィールと Pages 自体を除いた 28 件（フォーク 3 件を含む）をカタログに掲載する。一覧にない LittleDOS、LittleDOʳS、LittleFS、Littwren はサイト用の根拠が不足しているため掲載保留。ローカル作業の内容・履歴を掲載用に転記していない。kagura-desktop の Wren 研究アーカイブはそれ自体を独立した Littwren の公開根拠にしない。

## 公開技術と関連資料

- KAGURA-9 は Tang Nano 9K 上の映像・音源回路。SDK は RP2040 等のホスト側インターフェースで、kagura-desktop は SDK を使う。公開 README が分離経緯と接続を記録する。
- KAGURA-HD は KAGURA-9 を基盤にしたフレームバッファ型。公式 README・検証資料は Tang Nano 9K と RP2040 の基板で HDMI・ステレオ音声・MicroPython の有限試験を記録する。条件外の動作は一般化しない。
- KAGURA-6502 は実 W65C02S を使う設計。公開 RC の統合シミュレーションと静的タイミング検証は記録済み。CPU 起動・PSRAM・映像・音声の実機照合は未確認、USB キー入力には追加実装が必要。KiCad 画像は基板レンダリング。
- KotoOS v0.2 は PicoCalc の RP2040 / RP2350A プロファイルで実機動作を報告。Koto の小型アプリ実行系を搭載する。この接続は LittleDOʳS や Littwren の統合を意味しない。
- LVB-Sim は Lumen65 向けの音源モデル。シミュレーション対象であり、実機接続の根拠にはしない。TORII は README 上の USB HID-to-UART 提案。
- pure-onnx-ocr の WASM と xlsxzero の WASM は公開サイトにバンドル済み。アカウントの tract フォークと upstream 依存の関係は区別する。
- 公開素材候補は KAGURA-9 のロゴと HDMI デモ画像、KAGURA-HD の実機記録と動画、KAGURA-6502 の基板レンダリング、DividedKanaKeyboard の実機画像、HienMark/Tiemora の画面。プロフィールの note リンクも確認対象。採用素材と出典はコンテンツ台帳に記録する。

## 保全対象

- 既存アンカー `#projects`、`#profile`、`#features`。
- `/xlsxzero/`、`/naginata-config/`、`/naginata-trainer/`、`/prompter/` と付随ファイル。
- `/pure-onnx-ocr/`、`/pure-onnx-ocr/v0.2.0/`、`v0.3.0/`、`v0.3.1/`、`coi-poc/`、モデル・サービスワーカー・ライセンス通知。
- 既存の公開 GitHub リンク群と [note プロフィール](https://note.com/siskatech)、[既存の紹介記事](https://note.com/siskatech/n/na4370e14f31d)。実名や職歴をランディングの中心に置かない。
- 旧アプリは独自の依存を維持する。プロンプターは Marked CDN を使用し、OCR は版によってモデルの読み込みとクロスオリジン分離が必要。

## 監査根拠

公開リポジトリ別台帳は下記。ライセンスとリリース欄の「未確認」はライセンスや配布物が存在しないことを断定しない。README、公開ツリー、最新リリース API を照合した。一部の公開ツリー・リリース API はレート制限に達した。日付による成熟度推定は行わない。

| リポジトリ | 種別 | README | ライセンス | 最新 GitHub リリース | 公開素材例 |
| --- | --- | --- | --- | --- | --- |
| [CSD_renderer](https://github.com/siska-tech/CSD_renderer) | original | 確認 | MIT | 最新なし |  |
| [DividedKanaKeyboard](https://github.com/siska-tech/DividedKanaKeyboard) | original | 確認 | MIT OR Apache-2.0 | 最新なし | Documents/image.jpg |
| [hienmark](https://github.com/siska-tech/hienmark) | original | 確認 | MIT | v0.2.0 | docs/HienMark.png |
| [kagura](https://github.com/siska-tech/kagura) | original | 確認 | Apache-2.0 | abi0.6-2026-11-12 | docs/images/demo-720p.png |
| [kagura-6502](https://github.com/siska-tech/kagura-6502) | original | 確認 | 未確認 | 最新なし | board/rev-a-3d.png |
| [kagura-desktop](https://github.com/siska-tech/kagura-desktop) | original | 確認 | Apache-2.0 | wren-research-archive-v1 | docs/hardware/hdmi-01-desktop.png |
| [kagura-hd](https://github.com/siska-tech/kagura-hd) | original | 確認 | Apache-2.0 | v2026.11.23-micropython.1 | docs/evidence/gpu-completion-abab/baseline-1/00.png |
| [kagura-sdk](https://github.com/siska-tech/kagura-sdk) | original | 確認 | Apache-2.0 | 最新なし | docs/images/kagura-studio-sprite-editor-hdmi.png |
| [KazeNhanh](https://github.com/siska-tech/KazeNhanh) | original | 確認 | MIT | 最新なし | docs/img/KazeNhanh.png |
| [KazeNhanh-WindLog-Demo](https://github.com/siska-tech/KazeNhanh-WindLog-Demo) | original | 確認 | 未確認 | 最新なし |  |
| [koto-psram](https://github.com/siska-tech/koto-psram) | original | 確認 | MIT OR Apache-2.0 | 最新なし |  |
| [koto-tls](https://github.com/siska-tech/koto-tls) | fork | 確認 | Apache-2.0 | 最新なし |  |
| [KotoOS](https://github.com/siska-tech/KotoOS) | original | 確認 | MIT OR Apache-2.0 | v0.2.0 | apps/samples/full_color_tile_image/art/autumn.png |
| [lumen65](https://github.com/siska-tech/lumen65) | original | 確認 | 未確認 | 最新なし | cover.png |
| [LVB-Sim](https://github.com/siska-tech/LVB-Sim) | original | 確認 | MIT | 最新なし |  |
| [micropython](https://github.com/siska-tech/micropython) | fork | 確認 | MIT（同梱物は個別） | 最新なし | docs/develop/img/bitmap.png |
| [pure-jeff](https://github.com/siska-tech/pure-jeff) | original | 確認 | Apache-2.0 | v0.2.0 | docs/research/wasm-demo/deploy-2026-10-12/chrome/01-initial.png |
| [pure-onnx-ocr](https://github.com/siska-tech/pure-onnx-ocr) | original | 確認 | 未確認 | 最新なし |  |
| [py6502emu](https://github.com/siska-tech/py6502emu) | original | 確認 | MIT | 最新なし |  |
| [pyasm6502](https://github.com/siska-tech/pyasm6502) | original | 確認 | MIT | 最新なし |  |
| [pypsgemu](https://github.com/siska-tech/pypsgemu) | original | 確認 | MIT | 最新なし |  |
| [pyYMplay](https://github.com/siska-tech/pyYMplay) | original | 確認 | MIT | 最新なし |  |
| [siska-tech](https://github.com/siska-tech/siska-tech) | original | 確認 | 未確認 | 最新なし |  |
| [siska-tech.github.io](https://github.com/siska-tech/siska-tech.github.io) | original | ルート README なし | 未確認 | 最新なし |  |
| [tiemora](https://github.com/siska-tech/tiemora) | original | 確認 | MIT | 最新なし | docs/logo.png |
| [torii-usb](https://github.com/siska-tech/torii-usb) | original | 確認 | MIT | 最新なし |  |
| [tract](https://github.com/siska-tech/tract) | fork | 確認 | MIT OR Apache-2.0 | 最新なし | assets/tract-logo/PNG/PNG_body/tract-body-black.png |
| [xlsxzero](https://github.com/siska-tech/xlsxzero) | original | 確認 | MIT OR Apache-2.0 | 最新なし |  |
| [ym_parser](https://github.com/siska-tech/ym_parser) | original | 確認 | MIT | 最新なし |  |
| [zerogit](https://github.com/siska-tech/zerogit) | original | 確認 | Apache-2.0 | v0.10.0 |  |

## ローカル差分と実装根拠

関連チェックアウトは公開既定ブランチの live ref と HEAD を読み取り専用で比較した。公開 HEAD と一致する例（KAGURA-HD、SDK、OCR、zerogit）と一致しない例（KAGURA-9、KAGURA-6502、desktop、pure-jeff 等）があり、差分やローカルファイルは採用していない。LittleDOS 系と Littwren は公開一覧に存在せず、匿名で対応 ref を取得できなかった。公開済みの KotoOS Cargo ワークスペースで VM とコンパイラの構成を確認し、xlsxzero Cargo マニフェストで WASM 機能とデュアルライセンスを確認した。
