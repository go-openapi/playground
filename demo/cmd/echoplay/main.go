// SPDX-FileCopyrightText: Copyright 2015-2025 go-swagger maintainers
// SPDX-License-Identifier: Apache-2.0

// Command echoplay is the test command of @go-openapi/playground. It lists the files under a
// directory and writes them as an envelope, so the library's worker, run loop and status bar can
// be checked against a real wasip1 module.
//
//	go run ./demo/cmd/echoplay -root ./testdata
//	GOOS=wasip1 GOARCH=wasm go build -o web/demo/public/echoplay.wasm ./demo/cmd/echoplay
//
// In the browser the page mounts the user's files at /src, the default -root.
//
// The other flags make it misbehave on purpose:
//
//	-fail        exit 1 before writing anything
//	-truncate    write the first half of the envelope, then exit 0
//	-sleep 2s    wait before listing
//	-alloc 64    allocate and touch 64 MB before listing
package main

import (
	"bytes"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"os"
	"runtime"
	"time"

	"github.com/go-openapi/playground/envelope"
)

// result is echoplay's envelope.
type result struct {
	envelope.Base

	Args  []string `json:"args"`
	Files []file   `json:"files"`
}

// file describes one file under -root. Path is relative to -root and uses forward slashes.
type file struct {
	Path  string `json:"path"`
	Bytes int    `json:"bytes"`
	Lines int    `json:"lines"`
}

var errAsked = errors.New("echoplay: failing as asked by -fail")

const (
	exitUsage = 2  // the flag package's own convention for a bad command line
	mbShift   = 20 // 1 MB = 1 << 20 bytes
	pageSize  = 4096
)

func main() {
	os.Exit(run(os.Args[1:], os.Stdout, os.Stderr))
}

// run is main without the process: it returns the exit code.
func run(args []string, stdout, stderr io.Writer) int {
	flags := flag.NewFlagSet("echoplay", flag.ContinueOnError)
	flags.SetOutput(stderr)
	root := flags.String("root", "/src", "directory to list")
	fail := flags.Bool("fail", false, "exit 1 before writing anything")
	truncate := flags.Bool("truncate", false, "write half the envelope and exit 0")
	sleep := flags.Duration("sleep", 0, "wait this long before listing")
	alloc := flags.Int("alloc", 0, "allocate and touch this many MB before listing")
	if err := flags.Parse(args); err != nil {
		return exitUsage
	}

	if *fail {
		return envelope.Fail(stderr, errAsked)
	}

	var env result
	env.Args = args

	if *sleep > 0 {
		start := time.Now()
		time.Sleep(*sleep)
		env.Since("sleep", start)
	}

	var held []byte
	if *alloc > 0 {
		start := time.Now()
		held = touch(*alloc)
		env.Since("alloc", start)
	}

	start := time.Now()
	files, err := list(os.DirFS(*root))
	if err != nil {
		return envelope.Fail(stderr, fmt.Errorf("echoplay: listing %s: %w", *root, err))
	}
	env.Files = files
	env.Since("list", start)
	env.Runtime = envelope.Measure()
	runtime.KeepAlive(held)

	if !*truncate {
		if err := envelope.Write(stdout, env); err != nil {
			return envelope.Fail(stderr, err)
		}

		return 0
	}

	var whole bytes.Buffer
	if err := envelope.Write(&whole, env); err != nil {
		return envelope.Fail(stderr, err)
	}
	_, _ = stdout.Write(whole.Bytes()[:whole.Len()/2])

	return 0
}

// list walks fsys and describes every regular file in it, in lexical order.
func list(fsys fs.FS) ([]file, error) {
	files := []file{}
	err := fs.WalkDir(fsys, ".", func(path string, d fs.DirEntry, err error) error {
		if err != nil || !d.Type().IsRegular() {
			return err
		}

		data, err := fs.ReadFile(fsys, path)
		if err != nil {
			return err
		}
		files = append(files, file{Path: path, Bytes: len(data), Lines: lines(data)})

		return nil
	})

	return files, err
}

// lines counts lines the way an editor shows them: a last line without a newline still counts.
func lines(data []byte) int {
	if len(data) == 0 {
		return 0
	}
	n := bytes.Count(data, []byte("\n"))
	if !bytes.HasSuffix(data, []byte("\n")) {
		n++
	}

	return n
}

// touch allocates mb megabytes and writes one byte per page, so the memory is really used.
func touch(mb int) []byte {
	block := make([]byte, mb<<mbShift)
	for i := 0; i < len(block); i += pageSize {
		block[i] = 1
	}

	return block
}
