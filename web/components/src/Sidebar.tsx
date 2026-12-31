import type { SimulationParameters } from "@boid-wasm-sim/hooks"
import { Button } from "@logta/lzt/react/button"
import { Card } from "@logta/lzt/react/card"
import { Icon } from "@logta/lzt/react/icon"
import { Option } from "@logta/lzt/react/option"
import { Select } from "@logta/lzt/react/select"
import { Slider } from "@logta/lzt/react/slider"
import type { CSSProperties } from "react"
import { Separator } from "./ui/separator"

type SidebarProps = {
  boidCount: number
  isPlaying: boolean
  parameters: SimulationParameters
  onBoidCountChange: (count: number) => void
  onPlayPause: () => void
  onReset: () => void
  onParameterChange: (key: keyof SimulationParameters, value: number) => void
}

type ParameterSliderProps = {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  labelColor: string
}

function ParameterSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  labelColor,
}: ParameterSliderProps) {
  return (
    <Slider
      label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      onInput={(event) => onChange(Number(event.currentTarget.value))}
      style={{ "--lzt-color-fg": labelColor } as CSSProperties}
    />
  )
}

export function Sidebar({
  boidCount,
  isPlaying,
  parameters,
  onBoidCountChange,
  onPlayPause,
  onReset,
  onParameterChange,
}: SidebarProps) {
  return (
    <aside className="w-80 border-r bg-background p-6 overflow-y-auto">
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
            操作パネル
          </h2>
          <Separator className="mt-2" />
        </div>

        {/* ボイド数設定 */}
        <Card padding="lg">
          <h3 slot="header" className="flex items-center gap-2">
            <Icon name="users" className="text-blue-500" />
            ボイド数
          </h3>
          <Select
            label="個体数"
            value={boidCount.toString()}
            onChange={(event) => onBoidCountChange(Number(event.currentTarget.value))}
          >
            <Option value="100">100匹</Option>
            <Option value="500">500匹</Option>
            <Option value="1000">1000匹</Option>
          </Select>
        </Card>

        {/* シミュレーション制御 */}
        <Card padding="lg">
          <h3 slot="header" className="flex items-center gap-2">
            <Icon name="zap" className="text-yellow-500" />
            シミュレーション制御
          </h3>
          <div className="grid grid-cols-2 gap-2 whitespace-nowrap">
            <Button
              onClick={onPlayPause}
              variant="solid"
              tone={isPlaying ? "neutral" : "accent"}
              size="sm"
            >
              <Icon slot="prefix" name={isPlaying ? "pause" : "play"} />
              {isPlaying ? "停止" : "再生"}
            </Button>
            <Button onClick={onReset} size="sm">
              <Icon slot="prefix" name="rotate-ccw" />
              リセット
            </Button>
          </div>
        </Card>

        {/* パラメータ設定 */}
        <Card padding="lg">
          <h3 slot="header" className="flex items-center gap-2">
            <Icon name="settings" className="text-gray-500" />
            パラメータ
          </h3>
          <div className="space-y-6">
            {/* 分離行動 */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold flex items-center gap-2 text-red-500">
                <Icon name="divide" />
                分離行動
              </h4>
              <ParameterSlider
                label="半径"
                value={parameters.separationRadius}
                min={10}
                max={100}
                step={5}
                onChange={(value) => onParameterChange("separationRadius", value)}
                labelColor="var(--color-red-400)"
              />
              <ParameterSlider
                label="強度"
                value={parameters.separationStrength}
                min={0}
                max={3}
                step={0.1}
                onChange={(value) => onParameterChange("separationStrength", value)}
                labelColor="var(--color-red-400)"
              />
            </div>

            <Separator />

            {/* 整列行動 */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold flex items-center gap-2 text-yellow-500">
                <Icon name="arrow-up-down" />
                整列行動
              </h4>
              <ParameterSlider
                label="半径"
                value={parameters.alignmentRadius}
                min={20}
                max={150}
                step={10}
                onChange={(value) => onParameterChange("alignmentRadius", value)}
                labelColor="var(--color-yellow-400)"
              />
              <ParameterSlider
                label="強度"
                value={parameters.alignmentStrength}
                min={0}
                max={3}
                step={0.1}
                onChange={(value) => onParameterChange("alignmentStrength", value)}
                labelColor="var(--color-yellow-400)"
              />
            </div>

            <Separator />

            {/* 結合行動 */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold flex items-center gap-2 text-green-500">
                <Icon name="magnet" />
                結合行動
              </h4>
              <ParameterSlider
                label="半径"
                value={parameters.cohesionRadius}
                min={20}
                max={150}
                step={10}
                onChange={(value) => onParameterChange("cohesionRadius", value)}
                labelColor="var(--color-green-400)"
              />
              <ParameterSlider
                label="強度"
                value={parameters.cohesionStrength}
                min={0}
                max={3}
                step={0.1}
                onChange={(value) => onParameterChange("cohesionStrength", value)}
                labelColor="var(--color-green-400)"
              />
            </div>

            <Separator />

            {/* マウス回避 */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold flex items-center gap-2 text-blue-500">
                <Icon name="mouse-pointer" />
                マウス回避
              </h4>
              <ParameterSlider
                label="回避距離"
                value={parameters.mouseAvoidanceDistance}
                min={50}
                max={200}
                step={10}
                onChange={(value) => onParameterChange("mouseAvoidanceDistance", value)}
                labelColor="var(--color-blue-400)"
              />
            </div>
          </div>
        </Card>
      </div>
    </aside>
  )
}
