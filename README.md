# boid-wasm-sim

Craig ReynoldsのBoidモデルを参考に、群れシミュレーションを学習目的で実装してみました。

## 概要

基本的な群れの動きをWebブラウザで表示できるシンプルなアプリケーションです。GoのWebAssemblyとReactで構成されています。

## 特徴

- Go WebAssemblyによる計算処理（空間分割アルゴリズムで最適化）
- 必要最小限のテストによる品質保証
- リアルタイムパラメータ調整
- シンプルなUI設計
- pnpm workspaceによるモノレポ構成

## 必要環境

- [mise](https://github.com/jdx/mise) - 開発環境管理
- Go / Node.js / pnpm（mise で管理。バージョンは [.mise.toml](.mise.toml) を参照）

## セットアップ

```bash
# リポジトリのクローン
git clone <repository-url>
cd boid-wasm-sim

# mise の設定を信頼
mise trust

# Go / Node.js / pnpm のインストール
mise install

# 依存関係のインストール
mise run install

# 全パッケージのビルド（hooks → components → wasm → web）
mise run build
```

アプリは `web/hooks` と `web/components` のビルド結果（`dist`）と `boid.wasm` を読み込むため、開発サーバーを起動する前に一度ビルドが必要です。

## 開発

```bash
# 開発サーバーの起動
mise run dev-web

# 変更したパッケージの再ビルド
mise run build-wasm        # wasm/
mise run build-hooks       # web/hooks/
mise run build-components  # web/components/
```

開発サーバーは http://localhost:5173/ で起動します。

## ビルド

```bash
# 全パッケージのビルド（出力先は web/main/dist）
mise run build
```

## テスト

```bash
# WASMコアロジックのテスト（最も重要）
pnpm --filter @boid-wasm-sim/wasm test

# カスタムフックのテスト
pnpm --filter @boid-wasm-sim/hooks test

# UIコンポーネントのテスト
pnpm --filter @boid-wasm-sim/components test

# 基本統合テスト（先に mise run build が必要）
pnpm --filter @boid-wasm-sim/web test
```

### Mutation testing

テストの検出力を確かめるために、手動で実行します（重いので CI には入れていません）。

```bash
# Go（gremlins。設定は wasm/.gremlins.yaml）と TS（Stryker。web/hooks・web/components の stryker.config.json）
mise run mutation

# 片方だけ
mise run mutation-go
mise run mutation-ts
```

Stryker のレポートは `web/*/reports/mutation/index.html` に出力されます。

## プロジェクト構成

```
boid-wasm-sim/
├── web/
│   ├── hooks/              # カスタムフック
│   ├── components/         # UIコンポーネント
│   └── main/              # メインアプリ
├── wasm/                  # Go WebAssemblyモジュール
│   ├── main.go            # JavaScript連携（エクスポート関数の登録のみ）
│   ├── internal/          # 群れ行動のコアロジック（詳細はwasm/README.md）
│   └── package.json
├── CLAUDE.md              # 開発指針
└── .mise.toml            # 環境設定
```

## 機能

### 基本動作
- **分離**: 近すぎる個体から離れる
- **整列**: 周囲の個体と速度を合わせる
- **結合**: 群れの中心に向かう
- **回避**: マウスカーソルを避ける

### パフォーマンス
- 空間分割アルゴリズムによりO(n²)→O(n)に最適化
- 100匹: 安定した60fps以上
- 500匹: 50-60fps
- 1000匹: 30-40fps程度

### 調整可能なパラメータ
- 各行動の影響半径と強度
- マウス回避距離
- ボイド数（100・500・1000匹）

## 技術的な工夫

### アーキテクチャ
- **WASM**: 計算集約的な処理をGoで実装
- **React**: UI状態管理とレンダリング
- **バッチAPI**: 全ボイドの位置と速度を1つの型付き配列にまとめ、1回のコピーでJSへ渡す

### 最適化
- 距離計算で平方根を回避（二乗距離で比較）
- 背景の事前レンダリング
- グラデーションの再利用
- デバッグログの削除

## GitHub Actions

### CI/CD
- **CI**: プッシュ・プルリクエスト時にテスト・リント・ビルドを自動実行
- **Deploy**: mainブランチのCIが成功するとGitHub Pagesに自動デプロイ

### 手動実行
```bash
# GitHub Actions相当のローカルテスト
mise run gh-test

# GitHub Actions相当のローカルビルド
mise run gh-build

# GitHub Pages用ビルド
mise run gh-deploy
```

## ライセンス

MIT
