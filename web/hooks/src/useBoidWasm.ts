import { useCallback, useEffect, useState } from "react"
import type { Boid } from "./types"

// getAllBoidDataの配列で1匹が占める要素数。x, y, vx, vy の順に並ぶ
// （wasm/internal/simulation の ValuesPerBoid と揃える）
const VALUES_PER_BOID = 4

declare global {
  interface Window {
    Go: new () => {
      // Goランタイムはプログラムが終了するまで解決しないPromiseを返す
      run: (instance: WebAssembly.Instance) => Promise<void>
      importObject: WebAssembly.Imports
    }
    initializeSimulation: (count: number, width: number, height: number) => void
    updateSimulation: () => void
    setMousePosition: (x: number, y: number) => void
    clearMousePosition: () => void
    getBoidCount: () => number
    getAllBoidData: () => Float64Array
    updateSeparationParams: (radius: number, strength: number) => void
    updateAlignmentParams: (radius: number, strength: number) => void
    updateCohesionParams: (radius: number, strength: number) => void
    updateMouseAvoidanceDistance: (distance: number) => void
  }
}

type WasmExports = {
  initializeSimulation: (count: number, width: number, height: number) => void
  updateSimulation: () => void
  setMousePosition: (x: number, y: number) => void
  clearMousePosition: () => void
  getBoidCount: () => number
  getAllBoidData: () => Float64Array
  updateSeparationParams: (radius: number, strength: number) => void
  updateAlignmentParams: (radius: number, strength: number) => void
  updateCohesionParams: (radius: number, strength: number) => void
  updateMouseAvoidanceDistance: (distance: number) => void
}

const WASM_EXPORT_KEYS: (keyof WasmExports)[] = [
  "initializeSimulation",
  "updateSimulation",
  "setMousePosition",
  "clearMousePosition",
  "getBoidCount",
  "getAllBoidData",
  "updateSeparationParams",
  "updateAlignmentParams",
  "updateCohesionParams",
  "updateMouseAvoidanceDistance",
]

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`${url} の取得に失敗しました（HTTP ${response.status}）`)
  }
  return response
}

export function useBoidWasm() {
  const [wasmModule, setWasmModule] = useState<WasmExports | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    let isMounted = true

    async function loadWasm() {
      try {
        setIsLoading(true)
        setError(null)

        // Go WASMランタイムとWASM本体を取得する（相対パスを使用）。
        // 404 ページ等の HTML をスクリプトや WASM として扱わないよう、HTTP エラーはここで止める
        const wasmExecText = await (await fetchOk("./wasm_exec.js")).text()
        const wasmBytes = await (await fetchOk("./boid.wasm")).arrayBuffer()

        // wasm_exec.jsを実行してGoオブジェクトを作成する。
        // インラインスクリプトは追加時に同期実行されるので、実行後すぐに取り除く
        const script = document.createElement("script")
        script.textContent = wasmExecText
        document.head.appendChild(script)
        document.head.removeChild(script)

        // GoのWASMインスタンスを作成
        const go = new window.Go()
        const wasmModule = await WebAssembly.instantiate(wasmBytes, go.importObject)

        // WASMを実行。go.run()はGoプログラムが終了するまで解決しないため
        // awaitはしないが、実行中の異常終了(reject)は非同期に検知してエラー状態へ反映する。
        go.run(wasmModule.instance).catch((runErr: unknown) => {
          if (!isMounted) return
          setError(
            runErr instanceof Error
              ? runErr
              : new Error("WASM実行中に予期しないエラーが発生しました")
          )
          setWasmModule(null)
        })

        // グローバル関数をラップ
        const wasmExports: WasmExports = {
          initializeSimulation: window.initializeSimulation,
          updateSimulation: window.updateSimulation,
          setMousePosition: window.setMousePosition,
          clearMousePosition: window.clearMousePosition,
          getBoidCount: window.getBoidCount,
          getAllBoidData: window.getAllBoidData,
          updateSeparationParams: window.updateSeparationParams,
          updateAlignmentParams: window.updateAlignmentParams,
          updateCohesionParams: window.updateCohesionParams,
          updateMouseAvoidanceDistance: window.updateMouseAvoidanceDistance,
        }

        // Goプログラムが期待する関数を登録し終える前に読み取ってしまうと
        // 一見「ロード成功」に見えたまま後続の呼び出しで初めて壊れるため、
        // ここで必ず検証してから公開する。
        const missingExports = WASM_EXPORT_KEYS.filter(
          (key) => typeof wasmExports[key] !== "function"
        )
        if (missingExports.length > 0) {
          throw new Error(
            `WASMモジュールの初期化に失敗しました（未登録の関数: ${missingExports.join(", ")}）`
          )
        }

        if (isMounted) {
          setWasmModule(wasmExports)
        }
      } catch (err) {
        if (!isMounted) return
        setError(err instanceof Error ? err : new Error("Unknown WASM load error"))
        setWasmModule(null)
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    loadWasm()

    return () => {
      isMounted = false
    }
  }, [])

  const initializeSimulation = useCallback(
    (count: number, width: number, height: number) => {
      if (wasmModule) {
        wasmModule.initializeSimulation(count, width, height)
      }
    },
    [wasmModule]
  )

  const updateSimulation = useCallback(() => {
    if (wasmModule) {
      wasmModule.updateSimulation()
    }
  }, [wasmModule])

  const setMousePosition = useCallback(
    (x: number, y: number) => {
      if (wasmModule) {
        wasmModule.setMousePosition(x, y)
      }
    },
    [wasmModule]
  )

  const clearMousePosition = useCallback(() => {
    if (wasmModule) {
      wasmModule.clearMousePosition()
    }
  }, [wasmModule])

  const getBoids = useCallback((): Boid[] => {
    if (!wasmModule) return []

    // 配列はGo側が次の呼び出しで上書きするため、ここで値を取り出しきる
    const values = wasmModule.getAllBoidData()
    const boids: Boid[] = []

    for (let offset = 0; offset < values.length; offset += VALUES_PER_BOID) {
      boids.push({
        id: offset / VALUES_PER_BOID,
        position: {
          x: values[offset],
          y: values[offset + 1],
        },
        velocity: {
          x: values[offset + 2],
          y: values[offset + 3],
        },
      })
    }

    return boids
  }, [wasmModule])

  const updateSeparationParams = useCallback(
    (radius: number, strength: number) => {
      if (wasmModule) {
        wasmModule.updateSeparationParams(radius, strength)
      }
    },
    [wasmModule]
  )

  const updateAlignmentParams = useCallback(
    (radius: number, strength: number) => {
      if (wasmModule) {
        wasmModule.updateAlignmentParams(radius, strength)
      }
    },
    [wasmModule]
  )

  const updateCohesionParams = useCallback(
    (radius: number, strength: number) => {
      if (wasmModule) {
        wasmModule.updateCohesionParams(radius, strength)
      }
    },
    [wasmModule]
  )

  const updateMouseAvoidanceDistance = useCallback(
    (distance: number) => {
      if (wasmModule) {
        wasmModule.updateMouseAvoidanceDistance(distance)
      }
    },
    [wasmModule]
  )

  return {
    wasmModule,
    isLoading,
    error,
    initializeSimulation,
    updateSimulation,
    setMousePosition,
    clearMousePosition,
    getBoids,
    updateSeparationParams,
    updateAlignmentParams,
    updateCohesionParams,
    updateMouseAvoidanceDistance,
  }
}
