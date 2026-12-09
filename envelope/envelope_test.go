// SPDX-FileCopyrightText: Copyright 2015-2025 go-swagger maintainers
// SPDX-License-Identifier: Apache-2.0

package envelope

import (
	"bytes"
	"errors"
	"flag"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// Run "go test ./envelope -update" to rewrite the golden files after an intended change. The
// TypeScript tests in web/ read the same files, so run them too.
var update = flag.Bool( //nolint:gochecknoglobals // a test flag is package state by construction
	"update", false, "rewrite testdata/envelope from the fixtures")

// appResult stands for a playground's own envelope, with Base embedded.
type appResult struct {
	Base

	Spec  any      `json:"spec"`
	Notes []string `json:"notes,omitempty"`
}

func fixtures() map[string]any {
	rt := &Runtime{Sys: 33554432, HeapAlloc: 4194304, TotalAlloc: 16777216, Collections: 3}
	timings := []Timing{{Name: "load", Ms: 12.5}, {Name: "run", Ms: 0.042}}

	return map[string]any{
		"empty":    Base{},
		"runtime":  Base{Runtime: rt},
		"timings":  Base{Timings: timings},
		"both":     Base{Runtime: rt, Timings: timings},
		"embedded": appResult{Base: Base{Runtime: rt, Timings: timings}, Spec: map[string]any{"swagger": "2.0"}, Notes: []string{"a < b & c"}},
	}
}

func TestGolden(t *testing.T) {
	for name, value := range fixtures() {
		t.Run(name, func(t *testing.T) {
			var got bytes.Buffer
			if err := Write(&got, value); err != nil {
				t.Fatal(err)
			}

			path := filepath.Join("..", "testdata", "envelope", name+".json")
			if *update {
				if err := os.WriteFile(path, got.Bytes(), 0o600); err != nil {
					t.Fatal(err)
				}

				return
			}

			want, err := os.ReadFile(path)
			if err != nil {
				t.Fatalf("%v (run go test ./envelope -update to create it)", err)
			}
			if !bytes.Equal(got.Bytes(), want) {
				t.Errorf("%s differs from the fixture\n got: %s\nwant: %s", path, got.Bytes(), want)
			}
		})
	}
}

func TestWriteKeepsHTML(t *testing.T) {
	var out bytes.Buffer
	if err := Write(&out, map[string]string{"code": "a < b && c > d"}); err != nil {
		t.Fatal(err)
	}

	if want := `{"code":"a < b && c > d"}` + "\n"; out.String() != want {
		t.Errorf("got %q, want %q", out.String(), want)
	}
}

func TestSince(t *testing.T) {
	var b Base
	b.Since("load", time.Now().Add(-5*time.Millisecond))
	b.Since("run", time.Now())

	if len(b.Timings) != 2 || b.Timings[0].Name != "load" || b.Timings[1].Name != "run" {
		t.Fatalf("got %+v, want load then run", b.Timings)
	}
	if b.Timings[0].Ms < 5 {
		t.Errorf("load took %vms, want at least 5", b.Timings[0].Ms)
	}
	if b.Timings[1].Ms < 0 {
		t.Errorf("run took %vms, want a non-negative time", b.Timings[1].Ms)
	}
}

func TestMeasure(t *testing.T) {
	rt := Measure()

	if rt.Sys == 0 || rt.TotalAlloc == 0 {
		t.Errorf("got %+v, want non-zero Sys and TotalAlloc", rt)
	}
}

var errUnreadable = errors.New("cannot read /src")

func TestFail(t *testing.T) {
	var out bytes.Buffer

	if code := Fail(&out, errUnreadable); code != 1 {
		t.Errorf("got exit code %d, want 1", code)
	}
	if out.String() != "cannot read /src\n" {
		t.Errorf("got %q, want one line", out.String())
	}
}
