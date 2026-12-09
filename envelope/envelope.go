// SPDX-FileCopyrightText: Copyright 2015-2025 go-swagger maintainers
// SPDX-License-Identifier: Apache-2.0

package envelope

import (
	"encoding/json"
	"fmt"
	"io"
	"runtime"
	"time"
)

// Runtime holds the Go runtime's memory figures, read after the work.
//
// Under WebAssembly the linear memory never shrinks, so Sys is the high-water mark of the run.
type Runtime struct {
	// Sys is the memory obtained from the host.
	Sys uint64 `json:"sys"`
	// HeapAlloc counts the heap still live when [Measure] ran.
	HeapAlloc uint64 `json:"heapAlloc"`
	// TotalAlloc counts every heap allocation of the run, garbage included.
	TotalAlloc uint64 `json:"totalAlloc"`
	// Collections counts the garbage collections of the run.
	Collections uint32 `json:"collections"`
}

// Measure reads the runtime's memory figures.
//
// It does not call [runtime.GC] first: a forced collection would report a smaller heap than the
// one the work ran with.
func Measure() *Runtime {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)

	return &Runtime{
		Sys:         m.Sys,
		HeapAlloc:   m.HeapAlloc,
		TotalAlloc:  m.TotalAlloc,
		Collections: m.NumGC,
	}
}

// Timing is one step the command timed itself, such as "load", "typecheck" or "generate".
type Timing struct {
	Name string  `json:"name"`
	Ms   float64 `json:"ms"`
}

// Base holds the fields every envelope carries. Embed it without a tag.
type Base struct {
	// Runtime is usually set from [Measure] just before [Write].
	Runtime *Runtime `json:"runtime,omitempty"`
	// Timings lists the command's own steps, in the order they ran.
	Timings []Timing `json:"timings,omitempty"`
}

// Since appends the time elapsed since start to b.Timings, under name, in milliseconds with
// microsecond precision.
//
//	start := time.Now()
//	pkgs, err := load(dir)
//	env.Since("load", start)
func (b *Base) Since(name string, start time.Time) {
	b.Timings = append(b.Timings, Timing{
		Name: name,
		Ms:   float64(time.Since(start).Round(time.Microsecond)) / float64(time.Millisecond),
	})
}

// Write encodes v to w as one JSON object followed by a newline.
//
// HTML escaping is off, so "<", ">" and "&" in generated code or messages reach the page as they
// are.
func Write(w io.Writer, v any) error {
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(false)

	return enc.Encode(v)
}

// Fail writes err to w as one line and returns 1, the exit code for a command that could not
// write its envelope.
//
//	if err := run(); err != nil {
//		os.Exit(envelope.Fail(os.Stderr, err))
//	}
//
// Do not call Fail after [Write] succeeded: see the package documentation on exit codes.
func Fail(w io.Writer, err error) int {
	_, _ = fmt.Fprintln(w, err)

	return 1
}
