// Package spatialgrid implements a uniform grid for spatial partitioning,
// letting the simulation find nearby boids in roughly O(1) instead of
// scanning every boid on every query.
package spatialgrid

import (
	"math"

	"boid-wasm-sim/internal/vector"
)

// SpatialGrid represents a spatial partitioning grid for efficient neighbor searching.
type SpatialGrid struct {
	cellSize float64
	width    float64
	height   float64
	cols     int
	rows     int
	cells    [][]int // 1D array of cells, each containing boid indices
}

// New creates a new spatial grid covering [0, width] x [0, height], divided
// into square cells of the given size.
func New(width, height, cellSize float64) *SpatialGrid {
	cols := int(math.Ceil(width / cellSize))
	rows := int(math.Ceil(height / cellSize))
	totalCells := rows * cols

	cells := make([][]int, totalCells)
	for i := range cells {
		cells[i] = make([]int, 0, 10) // pre-allocate capacity
	}

	return &SpatialGrid{
		cellSize: cellSize,
		width:    width,
		height:   height,
		cols:     cols,
		rows:     rows,
		cells:    cells,
	}
}

// Clear resets all cells.
func (sg *SpatialGrid) Clear() {
	for i := range sg.cells {
		sg.cells[i] = sg.cells[i][:0] // reset slice but keep capacity
	}
}

// Insert adds a boid to the grid. Positions outside the grid bounds are
// silently ignored.
func (sg *SpatialGrid) Insert(boidIndex int, position vector.Vector2) {
	row, col := sg.getCellCoords(position)
	if sg.isValidCell(row, col) {
		cellIndex := row*sg.cols + col
		sg.cells[cellIndex] = append(sg.cells[cellIndex], boidIndex)
	}
}

// GetNeighbors returns all boid indices in cells within the given radius.
// A negative or non-finite radius matches nothing.
func (sg *SpatialGrid) GetNeighbors(position vector.Vector2, radius float64) []int {
	neighbors := make([]int, 0, 20) // pre-allocate
	if radius < 0 || math.IsNaN(radius) || math.IsInf(radius, 0) {
		return neighbors
	}

	// Calculate cell range to check. The range is clamped to the grid so a
	// huge radius cannot turn into a loop over billions of nonexistent cells.
	cellRadius := int(math.Min(math.Ceil(radius/sg.cellSize), float64(max(sg.rows, sg.cols))))
	centerRow, centerCol := sg.getCellCoords(position)

	rowStart, rowEnd := max(centerRow-cellRadius, 0), min(centerRow+cellRadius, sg.rows-1)
	colStart, colEnd := max(centerCol-cellRadius, 0), min(centerCol+cellRadius, sg.cols-1)
	for row := rowStart; row <= rowEnd; row++ {
		for col := colStart; col <= colEnd; col++ {
			cellIndex := row*sg.cols + col
			neighbors = append(neighbors, sg.cells[cellIndex]...)
		}
	}

	return neighbors
}

// getCellCoords converts a world position to grid coordinates (row, col).
// The grid includes its far edges, so a position at exactly x = width or
// y = height belongs to the last column or row even when the size is a
// multiple of the cell size (boids land there when they wrap around).
func (sg *SpatialGrid) getCellCoords(position vector.Vector2) (int, int) {
	col := int(position.X / sg.cellSize)
	row := int(position.Y / sg.cellSize)
	if position.X <= sg.width {
		col = min(col, sg.cols-1)
	}
	if position.Y <= sg.height {
		row = min(row, sg.rows-1)
	}
	return row, col
}

// isValidCell checks if cell coordinates are within grid bounds.
func (sg *SpatialGrid) isValidCell(row, col int) bool {
	return row >= 0 && row < sg.rows && col >= 0 && col < sg.cols
}
