import { Icon } from "@logta/lzt/react/icon"

export function Header() {
  return (
    <header className="bg-card border-b p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Icon name="bird" className="text-2xl text-primary" />
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
              ボイド群れシミュレーション
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              リアルタイム群れ行動シミュレーション
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <span
            className="inline-block h-2 w-2 rounded-full bg-green-500 animate-pulse"
            aria-hidden="true"
          />
          <span className="text-sm text-muted-foreground">動作中</span>
        </div>
      </div>
    </header>
  )
}
