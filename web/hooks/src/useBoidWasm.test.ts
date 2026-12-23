import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { useBoidWasm } from "./useBoidWasm"

// 注記: vitestのjsdom環境では、動的<script>タグが実行するグローバル代入は
// テストから見える window(=populateGlobalによるNode globalのエイリアス)には
// 反映されない(jsdomの実windowとテスト側windowが別オブジェクトになるため)。
// そのため、wasm_exec.js自体の内容は素通しの文字列としてfetchをモックしつつ、
// 「Goプログラムが実際に行うこと」であるwindow.Goの定義そのものは
// vi.stubGlobalで直接差し込む。これによりuseBoidWasm.tsの実装コードは
// 一切変更せず、実際のフックロジック(fetch→WebAssembly.instantiate→
// go.run→グローバル関数の読み取り→getBoidsの変換)を本物のまま検証できる。

function mockWasmExports() {
  return {
    initializeSimulation: vi.fn(),
    updateSimulation: vi.fn(),
    setMousePosition: vi.fn(),
    clearMousePosition: vi.fn(),
    getBoidCount: vi.fn(() => 2),
    // 1匹につき x, y, vx, vy の順
    getAllBoidData: vi.fn(() => Float64Array.of(10, 20, 1, 2, 30, 40, -1, -2)),
    updateSeparationParams: vi.fn(),
    updateAlignmentParams: vi.fn(),
    updateCohesionParams: vi.fn(),
    updateMouseAvoidanceDistance: vi.fn(),
  }
}

type MockExports = ReturnType<typeof mockWasmExports>

/** window.Goのモック実装。実際のGoプログラムはブロックする直前に
 * グローバル関数を同期的に登録してから、通常は解決しないPromiseを返す。 */
function stubGo(onRun: (instance: unknown) => Promise<void>) {
  vi.stubGlobal(
    "Go",
    class {
      importObject: WebAssembly.Imports = {}
      run(instance: unknown) {
        return onRun(instance)
      }
    }
  )
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn(async (url: string) => {
    if (url === "./wasm_exec.js") {
      return { ok: true, status: 200, text: async () => "/* wasm_exec.js stub */" } as Response
    }
    if (url === "./boid.wasm") {
      return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) } as Response
    }
    throw new Error(`unexpected fetch: ${url}`)
  })
  vi.stubGlobal("fetch", fetchMock)
  // instantiate()には複数のオーバーロードがあり型推論が曖昧になるため、
  // モック対象はテストでのみ使う戻り値の形にキャストする
  const instantiateSpy = vi.spyOn(WebAssembly, "instantiate") as unknown as {
    mockResolvedValue: (value: WebAssembly.WebAssemblyInstantiatedSource) => void
  }
  instantiateSpy.mockResolvedValue({
    instance: {} as WebAssembly.Instance,
    module: {} as WebAssembly.Module,
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  // Object.assign(window, exports)によるテスト間の汚染を防ぐ
  for (const key of Object.keys(mockWasmExports()) as (keyof MockExports)[]) {
    delete (window as unknown as Record<string, unknown>)[key]
  }
})

test("WASMロードに成功するとisLoadingがfalseになりwasmModuleが使えるようになる", async () => {
  const exports = mockWasmExports()
  stubGo((_instance) => {
    Object.assign(window, exports)
    return new Promise(() => {
      // 実運用同様、Goプログラムの実行中は解決しない
    })
  })

  const { result } = renderHook(() => useBoidWasm())

  expect(result.current.isLoading).toBe(true)

  await waitFor(() => expect(result.current.isLoading).toBe(false))

  expect(result.current.error).toBeNull()
  expect(result.current.wasmModule).not.toBeNull()
})

test("getBoidsがGoのバッチデータをBoid配列に正しく変換する", async () => {
  const exports = mockWasmExports()
  stubGo(() => {
    Object.assign(window, exports)
    return new Promise(() => {
      // 実運用同様、Goプログラムの実行中は解決しない
    })
  })

  const { result } = renderHook(() => useBoidWasm())
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  const boids = result.current.getBoids()

  expect(boids).toEqual([
    { id: 0, position: { x: 10, y: 20 }, velocity: { x: 1, y: 2 } },
    { id: 1, position: { x: 30, y: 40 }, velocity: { x: -1, y: -2 } },
  ])
  expect(exports.getAllBoidData).toHaveBeenCalledTimes(1)
})

test("Goが同じ配列を次のフレームで上書きしても、取得済みのBoid配列は変わらない", async () => {
  const exports = mockWasmExports()
  const shared = Float64Array.of(10, 20, 1, 2)
  exports.getAllBoidData.mockReturnValue(shared)
  stubGoRegistering(exports)

  const { result } = renderHook(() => useBoidWasm())
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  const previous = result.current.getBoids()
  shared.set([11, 21, 3, 4])
  const current = result.current.getBoids()

  expect(previous).toEqual([{ id: 0, position: { x: 10, y: 20 }, velocity: { x: 1, y: 2 } }])
  expect(current).toEqual([{ id: 0, position: { x: 11, y: 21 }, velocity: { x: 3, y: 4 } }])
})

test("initializeSimulation等のラッパーがGoの対応する関数に引数をそのまま渡す", async () => {
  const exports = mockWasmExports()
  stubGo(() => {
    Object.assign(window, exports)
    return new Promise(() => {
      // 実運用同様、Goプログラムの実行中は解決しない
    })
  })

  const { result } = renderHook(() => useBoidWasm())
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  act(() => {
    result.current.initializeSimulation(100, 800, 600)
    result.current.updateSeparationParams(25, 1.5)
  })

  expect(exports.initializeSimulation).toHaveBeenCalledWith(100, 800, 600)
  expect(exports.updateSeparationParams).toHaveBeenCalledWith(25, 1.5)
})

test("fetchが失敗するとerrorがセットされwasmModuleはnullのままになる", async () => {
  fetchMock.mockImplementation(async () => {
    throw new Error("network error")
  })

  const { result } = renderHook(() => useBoidWasm())

  await waitFor(() => expect(result.current.isLoading).toBe(false))

  expect(result.current.error).not.toBeNull()
  expect(result.current.error?.message).toBe("network error")
  expect(result.current.wasmModule).toBeNull()
})

test("Goプログラムの起動が同期的に失敗するとerrorがセットされる", async () => {
  stubGo(() => {
    throw new Error("go runtime panic")
  })

  const { result } = renderHook(() => useBoidWasm())

  await waitFor(() => expect(result.current.isLoading).toBe(false))

  expect(result.current.error).not.toBeNull()
  expect(result.current.wasmModule).toBeNull()
})

test("Goプログラムが登録すべき関数を登録せずに終了した場合、破損したwasmModuleを公開しない", async () => {
  stubGo(() => {
    // 関数を一切登録しない(ビルド不整合・関数名変更等を想定)
    return new Promise(() => {
      // 実運用同様、Goプログラムの実行中は解決しない
    })
  })

  const { result } = renderHook(() => useBoidWasm())

  await waitFor(() => expect(result.current.isLoading).toBe(false))

  // window.initializeSimulation等がundefinedのまま正常系として扱われてはいけない
  expect(result.current.wasmModule).toBeNull()
  expect(result.current.error).not.toBeNull()
})

test("go.run()が非同期に失敗(reject)した場合もerrorがセットされる", async () => {
  const exports = mockWasmExports()
  let rejectRun: (err: Error) => void = () => {
    // stubGo内で実体が差し替えられるまでのプレースホルダー
  }
  stubGo(() => {
    // 実際のGoプログラム同様、まず関数を同期登録してから実行を継続する
    Object.assign(window, exports)
    return new Promise((_resolve, reject) => {
      rejectRun = reject
    })
  })

  const { result } = renderHook(() => useBoidWasm())
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  // ロード完了時点では正常
  expect(result.current.error).toBeNull()
  expect(result.current.wasmModule).not.toBeNull()

  // 実行中にGo側が非同期にクラッシュした場合、それを検知できる
  await act(async () => {
    rejectRun(new Error("go runtime crashed during execution"))
    await Promise.resolve()
  })

  await waitFor(() => expect(result.current.error).not.toBeNull())
  expect(result.current.wasmModule).toBeNull()
})

function stubGoRegistering(exports: MockExports) {
  stubGo(() => {
    Object.assign(window, exports)
    return new Promise(() => {
      // 実運用同様、Goプログラムの実行中は解決しない
    })
  })
}

test("全てのラッパーがロード後のGo関数へ引数をそのまま渡す", async () => {
  const exports = mockWasmExports()
  stubGoRegistering(exports)

  const { result } = renderHook(() => useBoidWasm())
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  act(() => {
    result.current.updateSimulation()
    result.current.setMousePosition(12, 34)
    result.current.clearMousePosition()
    result.current.updateAlignmentParams(50, 1.2)
    result.current.updateCohesionParams(60, 0.8)
    result.current.updateMouseAvoidanceDistance(120)
  })

  expect(exports.updateSimulation).toHaveBeenCalledTimes(1)
  expect(exports.setMousePosition).toHaveBeenCalledWith(12, 34)
  expect(exports.clearMousePosition).toHaveBeenCalledTimes(1)
  expect(exports.updateAlignmentParams).toHaveBeenCalledWith(50, 1.2)
  expect(exports.updateCohesionParams).toHaveBeenCalledWith(60, 0.8)
  expect(exports.updateMouseAvoidanceDistance).toHaveBeenCalledWith(120)
})

test("ロード完了前はラッパーを呼んでも何もせず、getBoidsは空配列を返す", () => {
  // Goプログラムを起動させず、ロード中のままにする
  const pending = () =>
    new Promise<never>(() => {
      // 解決しないPromiseでロード中の状態を保つ
    })
  stubGo(pending)
  fetchMock.mockImplementation(pending)

  const { result } = renderHook(() => useBoidWasm())

  expect(result.current.wasmModule).toBeNull()
  expect(() => {
    result.current.initializeSimulation(10, 100, 100)
    result.current.updateSimulation()
    result.current.setMousePosition(1, 2)
    result.current.clearMousePosition()
    result.current.updateSeparationParams(1, 1)
    result.current.updateAlignmentParams(1, 1)
    result.current.updateCohesionParams(1, 1)
    result.current.updateMouseAvoidanceDistance(1)
  }).not.toThrow()
  expect(result.current.getBoids()).toEqual([])
})

test("未登録の関数があるとき、エラーメッセージにその関数名を含める", async () => {
  const { updateCohesionParams: _omitted, ...partialExports } = mockWasmExports()
  stubGo(() => {
    Object.assign(window, partialExports)
    return new Promise(() => {
      // 実運用同様、Goプログラムの実行中は解決しない
    })
  })

  const { result } = renderHook(() => useBoidWasm())
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  expect(result.current.error?.message).toContain("updateCohesionParams")
  expect(result.current.error?.message).not.toContain("initializeSimulation")
})

test("ロード完了後、wasm_exec.jsを実行するために挿入した<script>を取り除く", async () => {
  stubGoRegistering(mockWasmExports())
  const scriptsBefore = document.head.querySelectorAll("script").length

  const { result } = renderHook(() => useBoidWasm())
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  expect(document.head.querySelectorAll("script").length).toBe(scriptsBefore)
})

test("未登録の関数が複数あるときは、カンマ区切りで列挙する", async () => {
  const {
    updateCohesionParams: _a,
    updateMouseAvoidanceDistance: _b,
    ...partialExports
  } = mockWasmExports()
  stubGo(() => {
    Object.assign(window, partialExports)
    return new Promise(() => {
      // 実運用同様、Goプログラムの実行中は解決しない
    })
  })

  const { result } = renderHook(() => useBoidWasm())
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  expect(result.current.error?.message).toContain(
    "updateCohesionParams, updateMouseAvoidanceDistance"
  )
})

test("Error以外の値で失敗した場合も、既定のメッセージを持つErrorにする", async () => {
  fetchMock.mockImplementation(async () => {
    throw "plain string failure"
  })

  const { result } = renderHook(() => useBoidWasm())
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  expect(result.current.error).toBeInstanceOf(Error)
  expect(result.current.error?.message).toBe("Unknown WASM load error")
})

test("go.run()がError以外の値でrejectした場合も、既定のメッセージを持つErrorにする", async () => {
  const exports = mockWasmExports()
  let rejectRun: (reason: unknown) => void = () => {
    // stubGo内で実体が差し替えられるまでのプレースホルダー
  }
  stubGo(() => {
    Object.assign(window, exports)
    return new Promise((_resolve, reject) => {
      rejectRun = reject
    })
  })

  const { result } = renderHook(() => useBoidWasm())
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  await act(async () => {
    rejectRun("exit code 2")
    await Promise.resolve()
  })

  await waitFor(() =>
    expect(result.current.error?.message).toBe("WASM実行中に予期しないエラーが発生しました")
  )
})

test.each([["./wasm_exec.js"], ["./boid.wasm"]])(
  "%sの取得がHTTPエラーなら、その内容を実行せずエラーにする",
  async (failingUrl) => {
    const exports = mockWasmExports()
    stubGoRegistering(exports)
    fetchMock.mockImplementation(async (url: string) => {
      if (url === failingUrl) {
        // GitHub Pages の 404 ページ等。HTML を JS/WASM として扱ってはいけない
        return {
          ok: false,
          status: 404,
          text: async () => "<!doctype html><title>404</title>",
          arrayBuffer: async () => new ArrayBuffer(0),
        } as Response
      }
      if (url === "./wasm_exec.js") {
        return { ok: true, status: 200, text: async () => "/* wasm_exec.js stub */" } as Response
      }
      return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) } as Response
    })
    const scriptsBefore = document.head.querySelectorAll("script").length

    const { result } = renderHook(() => useBoidWasm())
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.wasmModule).toBeNull()
    expect(result.current.error?.message).toContain(failingUrl)
    expect(result.current.error?.message).toContain("404")
    expect(WebAssembly.instantiate).not.toHaveBeenCalled()
    expect(document.head.querySelectorAll("script").length).toBe(scriptsBefore)
  }
)
