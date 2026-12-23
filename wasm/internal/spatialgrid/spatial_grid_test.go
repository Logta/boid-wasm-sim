package spatialgrid

import (
	"math"
	"testing"
	"time"

	"boid-wasm-sim/internal/vector"
)

func containsInt(haystack []int, needle int) bool {
	for _, v := range haystack {
		if v == needle {
			return true
		}
	}
	return false
}

// getCellCoordsはXをcol、Yをrowに対応させる。非正方形グリッドで
// row/colを取り違えると、GetNeighbors経由の間接テストでは
// insert/queryが同じ(誤った)変換を使うため自己矛盾せず気づけない。
// そのため座標変換そのものを直接検証する。
func TestGetCellCoords(t *testing.T) {
	grid := New(800.0, 200.0, 50.0) // cols=16, rows=4 (非正方形)

	tests := []struct {
		name    string
		pos     vector.Vector2
		wantRow int
		wantCol int
	}{
		{"origin", vector.Vector2{X: 0, Y: 0}, 0, 0},
		{"縦方向(小さいX・大きいY)", vector.Vector2{X: 10, Y: 150}, 3, 0},
		{"横方向(大きいX・小さいY)", vector.Vector2{X: 150, Y: 10}, 0, 3},
		{"セル境界ちょうど", vector.Vector2{X: 100, Y: 100}, 2, 2},
		{"境界の手前", vector.Vector2{X: 99.9, Y: 49.9}, 0, 1},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			row, col := grid.getCellCoords(tt.pos)
			if row != tt.wantRow || col != tt.wantCol {
				t.Errorf("getCellCoords(%v) = (row=%d, col=%d), want (row=%d, col=%d)",
					tt.pos, row, col, tt.wantRow, tt.wantCol)
			}
		})
	}
}

func TestIsValidCell(t *testing.T) {
	grid := New(800.0, 200.0, 50.0) // cols=16, rows=4

	tests := []struct {
		name     string
		row, col int
		want     bool
	}{
		{"左上端", 0, 0, true},
		{"右下端", 3, 15, true},
		{"row負", -1, 0, false},
		{"col負", 0, -1, false},
		{"rowが範囲外", 4, 0, false},
		{"colが範囲外", 0, 16, false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := grid.isValidCell(tt.row, tt.col)
			if got != tt.want {
				t.Errorf("isValidCell(%d, %d) = %v, want %v", tt.row, tt.col, got, tt.want)
			}
		})
	}
}

func TestInsertAndGetNeighbors(t *testing.T) {
	grid := New(800.0, 600.0, 75.0)
	grid.Insert(0, vector.Vector2{X: 10, Y: 10})
	grid.Insert(1, vector.Vector2{X: 500, Y: 500})

	near := grid.GetNeighbors(vector.Vector2{X: 15, Y: 15}, 30.0)
	if !containsInt(near, 0) {
		t.Errorf("expected boid 0 to be found near (15,15), got %v", near)
	}
	if containsInt(near, 1) {
		t.Errorf("boid 1 at (500,500) should not be a neighbor, got %v", near)
	}
}

// 幅(800)と高さ(200)が大きく異なる非正方形グリッドで、行方向の境界に近い
// 座標を使う。row/colを取り違えるとこの座標はグリッド範囲外と誤判定され、
// Insert/GetNeighborsが黙って対象boidを取りこぼす(パニックにはならない)。
func TestGetNeighbors_AsymmetricGridBoundary(t *testing.T) {
	grid := New(800.0, 200.0, 50.0)           // cols=16, rows=4
	pos := vector.Vector2{X: 750.0, Y: 190.0} // 正しくは row=3, col=15 (グリッド内)

	grid.Insert(0, pos)
	near := grid.GetNeighbors(pos, 10.0)

	if !containsInt(near, 0) {
		t.Errorf("expected boid 0 to be found near %v, got %v", pos, near)
	}
}

func TestGetNeighbors_OutOfBoundsPositionIsIgnored(t *testing.T) {
	grid := New(800.0, 600.0, 75.0)

	// グリッド範囲外(負の座標)へのInsertはパニックせず、単に無視される
	grid.Insert(0, vector.Vector2{X: -100, Y: -100})

	near := grid.GetNeighbors(vector.Vector2{X: 0, Y: 0}, 1000.0)
	if containsInt(near, 0) {
		t.Errorf("out-of-bounds boid should not appear as a neighbor, got %v", near)
	}
}

func TestGetNeighbors_ZeroRadiusOnlyChecksOwnCell(t *testing.T) {
	grid := New(800.0, 600.0, 75.0)

	// 同一セル内
	grid.Insert(0, vector.Vector2{X: 10, Y: 10})
	// 隣接セル(cellSize=75なので x=80はセルが1つ隣)だが、ユークリッド距離は小さい
	grid.Insert(1, vector.Vector2{X: 80, Y: 10})

	near := grid.GetNeighbors(vector.Vector2{X: 10, Y: 10}, 0.0)

	if !containsInt(near, 0) {
		t.Errorf("expected boid 0 in the same cell to be found, got %v", near)
	}
	if containsInt(near, 1) {
		t.Errorf("半径0では隣接セルのboid 1は対象にならないはず, got %v", near)
	}
}

func TestClear(t *testing.T) {
	grid := New(800.0, 600.0, 75.0)
	grid.Insert(0, vector.Vector2{X: 10, Y: 10})

	grid.Clear()

	near := grid.GetNeighbors(vector.Vector2{X: 10, Y: 10}, 30.0)
	if containsInt(near, 0) {
		t.Errorf("Clear()後はどのboidも見つからないはず, got %v", near)
	}
}

// 半径が非常に大きくても、走査はグリッド内のセルに限られ、すぐに終わる
// （範囲外のセルまでループすると JS から異常な値が渡ったときにタブが固まる）。
func TestGetNeighbors_HugeRadiusStaysWithinGrid(t *testing.T) {
	grid := New(800.0, 600.0, 75.0)
	grid.Insert(0, vector.Vector2{X: 10, Y: 10})
	grid.Insert(1, vector.Vector2{X: 790, Y: 590})

	done := make(chan []int, 1)
	go func() { done <- grid.GetNeighbors(vector.Vector2{X: 400, Y: 300}, 1e12) }()

	select {
	case neighbors := <-done:
		if len(neighbors) != 2 || !containsInt(neighbors, 0) || !containsInt(neighbors, 1) {
			t.Errorf("GetNeighbors(huge radius) = %v, want both boids exactly once", neighbors)
		}
	case <-time.After(time.Second):
		t.Fatal("GetNeighbors(huge radius) did not finish within 1s")
	}
}

func TestGetNeighbors_NonFiniteRadiusReturnsNothing(t *testing.T) {
	grid := New(800.0, 600.0, 75.0)
	grid.Insert(0, vector.Vector2{X: 400, Y: 300})

	for _, r := range []float64{math.NaN(), math.Inf(1), -1} {
		if got := grid.GetNeighbors(vector.Vector2{X: 400, Y: 300}, r); len(got) != 0 {
			t.Errorf("GetNeighbors(radius=%v) = %v, want none", r, got)
		}
	}
}

// グリッドは [0, width] x [0, height] を覆う。端を越えたboidは WrapAround で
// 反対側の端ちょうどに置かれるため、幅や高さがセルサイズで割り切れる場合も
// 端の座標を最後のセルに含める。
func TestInsert_FarEdgeIsFoundByNeighborSearch(t *testing.T) {
	grids := []struct {
		name          string
		width, height float64
	}{
		{"高さだけ割り切れる", 800.0, 600.0},
		{"幅だけ割り切れる", 600.0, 800.0},
		{"両方割り切れる", 750.0, 600.0},
	}

	for _, g := range grids {
		edges := []struct {
			name      string
			pos, near vector.Vector2
		}{
			{"下端", vector.Vector2{X: 100, Y: g.height}, vector.Vector2{X: 100, Y: g.height - 5}},
			{"右端", vector.Vector2{X: g.width, Y: 100}, vector.Vector2{X: g.width - 5, Y: 100}},
			{"右下の角", vector.Vector2{X: g.width, Y: g.height}, vector.Vector2{X: g.width - 5, Y: g.height - 5}},
		}
		for _, e := range edges {
			t.Run(g.name+"/"+e.name, func(t *testing.T) {
				grid := New(g.width, g.height, 75.0)
				grid.Insert(0, e.pos)

				if near := grid.GetNeighbors(e.near, 10.0); !containsInt(near, 0) {
					t.Errorf("boid at %v should be found from %v, got %v", e.pos, e.near, near)
				}
				// 端にいるboid自身から探しても、同じセルとして扱われる
				if own := grid.GetNeighbors(e.pos, 0.0); !containsInt(own, 0) {
					t.Errorf("boid at %v should be found from its own position, got %v", e.pos, own)
				}
			})
		}
	}
}

func TestInsert_BeyondFarEdgeIsIgnored(t *testing.T) {
	grid := New(750.0, 600.0, 75.0)
	grid.Insert(0, vector.Vector2{X: 100, Y: 600.1})
	grid.Insert(1, vector.Vector2{X: 750.1, Y: 100})

	if near := grid.GetNeighbors(vector.Vector2{X: 400, Y: 300}, 1000.0); len(near) != 0 {
		t.Errorf("boids beyond the far edge should be ignored, got %v", near)
	}
}
