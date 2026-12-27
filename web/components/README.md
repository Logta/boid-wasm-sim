# @boid-wasm-sim/components

ボイドシミュレーションアプリで使用するシンプルなUIコンポーネント集です。

## 概要

必要最小限の機能に絞ったReactコンポーネントを提供します。t-wadaのTDD原則に従い、価値のあるコンポーネントのみを実装しています。

## 主要コンポーネント

### メインコンポーネント
- `Header` - アプリケーションヘッダー
- `Sidebar` - パラメータ調整サイドバー  
- `BoidRenderer` - Canvas描画エンジン

### 基本UIコンポーネント
- `Select` - セレクトボックス
- `Label` - 入力欄のラベル
- `Separator` - 区切り線

ボタン・スライダー・バッジ・カードは、[@logta/lzt](https://github.com/Logta/lzt) の試用版を使っています。色は `web/main/src/index.css` の `--lzt-color-*` でアプリに合わせています。

lzt は Web Components なので、中のボタンや入力欄は Testing Library の `getByRole` では見つかりません。テストでは `lzt-button` などの要素を探して操作します（`Sidebar.test.tsx` を参照）。

## 使用例

```tsx
import { Sidebar, BoidRenderer, Header } from "@boid-wasm-sim/components"

function App() {
  return (
    <div className="flex h-screen">
      <Sidebar
        boidCount={boidCount}
        isPlaying={isPlaying}
        parameters={parameters}
        onBoidCountChange={setBoidCount}
        onPlayPause={togglePlayPause}
        onReset={reset}
        onParameterChange={updateParameter}
      />
      
      <main className="flex-1 flex flex-col">
        <Header />
        <BoidRenderer
          width={800}
          height={600}
          boids={boids}
          fps={fps}
          onMouseMove={setMousePosition}
          onMouseLeave={clearMousePosition}
        />
      </main>
    </div>
  )
}
```

## 開発

```bash
# ビルド
pnpm build

# 開発モード（TypeScript監視）
pnpm dev
```

## 技術構成

- React 19 + TypeScript
- Tailwind CSS（スタイリング）
- Radix UI / @logta/lzt（部品）
- Vite（ビルドツール）
