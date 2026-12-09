// SPDX-FileCopyrightText: Copyright 2015-2025 go-swagger maintainers
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"
)

func TestList(t *testing.T) {
	var stdout, stderr bytes.Buffer

	if code := run([]string{"-root", "testdata/tree"}, &stdout, &stderr); code != 0 {
		t.Fatalf("exit %d: %s", code, stderr.String())
	}

	var got result
	if err := json.Unmarshal(stdout.Bytes(), &got); err != nil {
		t.Fatalf("%v in %s", err, stdout.String())
	}

	want := []file{
		{Path: "main.go", Bytes: 29, Lines: 3},
		{Path: "pkg/notes.txt", Bytes: 17, Lines: 1},
	}
	if len(got.Files) != len(want) {
		t.Fatalf("got %+v, want %+v", got.Files, want)
	}
	for i := range want {
		if got.Files[i] != want[i] {
			t.Errorf("file %d: got %+v, want %+v", i, got.Files[i], want[i])
		}
	}
	if got.Runtime == nil || len(got.Timings) != 1 || got.Timings[0].Name != "list" {
		t.Errorf("got runtime %+v and timings %+v, want both set", got.Runtime, got.Timings)
	}
}

func TestFail(t *testing.T) {
	var stdout, stderr bytes.Buffer

	if code := run([]string{"-fail"}, &stdout, &stderr); code != 1 {
		t.Errorf("got exit %d, want 1", code)
	}
	if stdout.Len() != 0 {
		t.Errorf("wrote %q on stdout, want nothing", stdout.String())
	}
	if !strings.Contains(stderr.String(), "-fail") {
		t.Errorf("got %q on stderr, want the reason", stderr.String())
	}
}

func TestTruncate(t *testing.T) {
	var stdout, stderr bytes.Buffer

	if code := run([]string{"-root", "testdata/tree", "-truncate"}, &stdout, &stderr); code != 0 {
		t.Fatalf("exit %d: %s", code, stderr.String())
	}

	var got result
	if err := json.Unmarshal(stdout.Bytes(), &got); err == nil {
		t.Errorf("got a complete envelope %s, want a truncated one", stdout.String())
	}
}

func TestMissingRoot(t *testing.T) {
	var stdout, stderr bytes.Buffer

	if code := run([]string{"-root", "testdata/nowhere"}, &stdout, &stderr); code != 1 {
		t.Errorf("got exit %d, want 1", code)
	}
}

func TestLines(t *testing.T) {
	for _, c := range []struct {
		in   string
		want int
	}{{"", 0}, {"a", 1}, {"a\n", 1}, {"a\nb", 2}, {"\n\n", 2}} {
		if got := lines([]byte(c.in)); got != c.want {
			t.Errorf("lines(%q) = %d, want %d", c.in, got, c.want)
		}
	}
}
