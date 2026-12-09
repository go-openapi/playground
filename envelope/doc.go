// SPDX-FileCopyrightText: Copyright 2015-2025 go-swagger maintainers
// SPDX-License-Identifier: Apache-2.0

// Package envelope holds the parts of a playground's JSON result that every playground shares:
// the Go runtime's memory figures and the steps the command timed itself.
//
// A playground runs a Go command compiled to wasip1 in the browser. The command writes one JSON
// object on stdout, its envelope, and the page draws it. Embed [Base] in that envelope, without a
// tag, so its fields sit at the top level:
//
//	type result struct {
//		envelope.Base
//		Spec any `json:"spec"`
//	}
//
// The TypeScript side of @go-openapi/playground reads the same fields as BaseEnvelope. Both sides
// test against the files in testdata/envelope.
//
// # Exit codes
//
// Once [Write] has written the envelope, exit 0, even when the user's input failed: report that
// failure inside the envelope. Exit non-zero only when no envelope could be written, and say why
// in one line on stderr with [Fail]. The page reads a non-zero exit as a failure of the
// playground itself.
//
// The package imports nothing outside the standard library.
package envelope
