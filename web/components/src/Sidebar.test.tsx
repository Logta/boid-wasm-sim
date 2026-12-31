import type { SimulationParameters } from "@boid-wasm-sim/hooks"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { expect, test, vi } from "vitest"
import { Sidebar } from "./Sidebar"

const DEFAULT_PARAMETERS: SimulationParameters = {
  separationRadius: 25,
  separationStrength: 1.5,
  alignmentRadius: 50,
  alignmentStrength: 1.0,
  cohesionRadius: 50,
  cohesionStrength: 1.0,
  mouseAvoidanceDistance: 100,
}

// lztの部品は中身をShadow DOMに持つため、getByRoleでは見つからない。
// 部品の要素を探し、必要なら中のネイティブの入力欄を操作する
function getButton(text: RegExp) {
  const button = screen.getByText(text).closest("lzt-button")
  if (!button) throw new Error(`${text} のボタンが無い`)
  return button
}

function getSliders() {
  return [...document.querySelectorAll("lzt-slider")]
}

function getRange(slider: Element) {
  const range = slider.shadowRoot?.querySelector("input")
  if (!range) throw new Error("スライダーの入力欄が無い")
  return range
}

async function renderSidebar(overrides: Partial<React.ComponentProps<typeof Sidebar>> = {}) {
  const onBoidCountChange = vi.fn()
  const onPlayPause = vi.fn()
  const onReset = vi.fn()
  const onParameterChange = vi.fn()

  render(
    <Sidebar
      boidCount={100}
      isPlaying={false}
      parameters={DEFAULT_PARAMETERS}
      onBoidCountChange={onBoidCountChange}
      onPlayPause={onPlayPause}
      onReset={onReset}
      onParameterChange={onParameterChange}
      {...overrides}
    />
  )

  // Litの部品は描画が非同期なので、中身ができるまで待つ
  await act(async () => {
    await Promise.all([
      ...getSliders().map((slider) => slider.updateComplete),
      ...Array.from(document.querySelectorAll("lzt-select"), (select) => select.updateComplete),
    ])
  })

  return { onBoidCountChange, onPlayPause, onReset, onParameterChange }
}

test("再生ボタンを押すとonPlayPauseが呼ばれる", async () => {
  const { onPlayPause } = await renderSidebar()

  fireEvent.click(getButton(/再生/))

  expect(onPlayPause).toHaveBeenCalledTimes(1)
})

test("再生中は停止ボタンが表示され、押すとonPlayPauseが呼ばれる", async () => {
  const { onPlayPause } = await renderSidebar({ isPlaying: true })

  fireEvent.click(getButton(/停止/))

  expect(onPlayPause).toHaveBeenCalledTimes(1)
})

test("リセットボタンを押すとonResetが呼ばれる", async () => {
  const { onReset } = await renderSidebar()

  fireEvent.click(getButton(/リセット/))

  expect(onReset).toHaveBeenCalledTimes(1)
})

test("各パラメータの現在値がスライダーに表示される", async () => {
  await renderSidebar({
    parameters: { ...DEFAULT_PARAMETERS, separationRadius: 40, cohesionStrength: 2.2 },
  })

  const values = getSliders().map((slider) => slider.shadowRoot?.querySelector("#number"))
  expect(values.map((value) => value?.textContent)).toEqual([
    "40",
    "1.5",
    "50",
    "1",
    "50",
    "2.2",
    "100",
  ])
})

test("スライダーに、読み上げでも使われる名前がある", async () => {
  await renderSidebar()

  expect(getSliders().map((slider) => getRange(slider).labels?.[0]?.textContent?.trim())).toEqual([
    "半径",
    "強度",
    "半径",
    "強度",
    "半径",
    "強度",
    "回避距離",
  ])
})

test.each([
  [0, "separationRadius", 30],
  [1, "separationStrength", 1.6],
  [2, "alignmentRadius", 60],
  [3, "alignmentStrength", 1.1],
  [4, "cohesionRadius", 60],
  [5, "cohesionStrength", 1.1],
  [6, "mouseAvoidanceDistance", 110],
] as const)(
  "%i番目のスライダーを1ステップ上げると%sが%sで通知される",
  async (index, key, expected) => {
    const { onParameterChange } = await renderSidebar()

    // jsdomのrangeはキー操作で値が変わらないため、stepUpで1ステップ上げる
    const range = getRange(getSliders()[index])
    range.stepUp()
    fireEvent.input(range)

    expect(onParameterChange).toHaveBeenCalledTimes(1)
    const [calledKey, calledValue] = onParameterChange.mock.calls[0]
    expect(calledKey).toBe(key)
    expect(calledValue).toBeCloseTo(expected, 5)
  }
)

test("ボイド数を選択するとonBoidCountChangeに数値で通知される", async () => {
  const { onBoidCountChange } = await renderSidebar()

  const select = document.querySelector("lzt-select")
  if (!select) throw new Error("ボイド数のセレクトが無い")
  const options = [...(select.shadowRoot?.querySelectorAll<HTMLElement>("[role=option]") ?? [])]
  const option500 = options.find((option) => option.textContent?.trim() === "500匹")
  if (!option500) throw new Error("500匹の選択肢が無い")

  fireEvent.click(option500)

  expect(onBoidCountChange).toHaveBeenCalledWith(500)
})
