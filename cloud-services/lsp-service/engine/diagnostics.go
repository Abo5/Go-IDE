// Real Go diagnostics — replaces the synthetic "TODO marker" stub.
//
// Diagnostics now come from three real sources:
//
//  1. The Go standard-library parser (`go/parser`). Any `.go` document is
//     parsed in-memory and every syntax error the compiler front-end would
//     report is surfaced as an LSP Error diagnostic at the exact position.
//
//  2. The Go type checker (`go/types`). When a document parses cleanly we
//     type-check it with a source-based importer, surfacing undefined names,
//     type mismatches, unused imports/variables, etc. — the same errors
//     `go build` would print. Hard errors map to Error severity, the
//     checker's "soft" errors (unused import/var) to Warning.
//
//  3. Lightweight comment markers (`TODO` / `FIXME`) surfaced as
//     Information diagnostics. Language-agnostic and intentionally cheap.
//
// Single-file caveat: the service type-checks only the one open document, so
// for a file that is part of a *multi-file* package it can report false
// "undefined" errors for symbols declared in sibling files. The app's primary
// use case is single-file `package main` programs, where this is exact. Full
// multi-file / `gopls`-backed semantics (completion, hover, go-to-def) remain
// the next step.
package engine

import (
	"go/ast"
	"go/importer"
	"go/parser"
	"go/scanner"
	"go/token"
	"go/types"
	"strings"
	"sync"
)

// diagnostic source labels (LSP `diagnostic.source`).
const (
	sourceGo      = "codex-go"
	sourceGoTypes = "codex-go-types"
	sourceMarkers = "codex-markers"
)

// LSP DiagnosticSeverity values.
const (
	severityError       = 1
	severityWarning     = 2
	severityInformation = 3
)

// commentMarkers are scanned for in every document, regardless of language.
var commentMarkers = []string{"TODO", "FIXME"}

// ComputeDiagnostics is the single entry point: given a document URI and its
// current text, it returns the full diagnostic set to publish. The result is
// always a non-nil slice so it marshals to a JSON `[]` (clients rely on an
// empty array to clear previously-published diagnostics).
func ComputeDiagnostics(uri, text string) []map[string]any {
	diags := []map[string]any{}
	if isGoFile(uri) {
		diags = append(diags, goDiagnostics(text)...)
	}
	diags = append(diags, markerDiagnostics(text)...)
	return diags
}

// goDiagnostics is the Go analysis pipeline: parse, and if the file is
// syntactically valid, type-check it. Syntax errors short-circuit type
// checking because go/types on a broken AST produces noise rather than signal.
func goDiagnostics(text string) []map[string]any {
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, "main.go", text, parser.AllErrors|parser.ParseComments)
	if err != nil {
		return syntaxDiagnostics(err)
	}
	return goTypeDiagnostics(fset, file)
}

// isGoFile reports whether the URI names a Go source file. We only run the Go
// parser on `.go` documents so the service stays language-neutral for other
// file types a client might open over the same connection.
func isGoFile(uri string) bool {
	return strings.HasSuffix(uri, ".go")
}

// goSyntaxDiagnostics parses text as a Go source file and returns one
// diagnostic per syntax error. A clean file returns nil. (Type checking is
// handled separately by goTypeDiagnostics via goDiagnostics.)
func goSyntaxDiagnostics(text string) []map[string]any {
	fset := token.NewFileSet()
	// parser.AllErrors disables the default "stop after 10 errors" cap so the
	// editor sees every problem at once. ParseComments keeps comment-only
	// files (and their positions) intact.
	_, err := parser.ParseFile(fset, "main.go", text, parser.AllErrors|parser.ParseComments)
	if err == nil {
		return nil
	}
	return syntaxDiagnostics(err)
}

// syntaxDiagnostics converts a go/parser error into LSP diagnostics.
func syntaxDiagnostics(err error) []map[string]any {
	if list, ok := err.(scanner.ErrorList); ok {
		out := make([]map[string]any, 0, len(list))
		for _, e := range list {
			out = append(out, diagFromScanError(e))
		}
		return out
	}

	// Non-ErrorList error (rare — e.g. an I/O-shaped failure). Surface it as a
	// single document-level diagnostic at the top of the file rather than
	// dropping it silently.
	return []map[string]any{{
		"range":    lspRange(0, 0, 0, 1),
		"severity": severityError,
		"source":   sourceGo,
		"message":  err.Error(),
	}}
}

// Shared source-based importer. The "source" importer type-checks imported
// packages from their Go source (the gc importer needs precompiled archives
// the modern toolchain no longer ships for std), so it resolves the standard
// library with zero setup. Parsing std from source is slow the FIRST time a
// package is imported (~seconds for fmt's dependency tree); the importer
// caches every package it loads, so we keep one shared instance and warm it
// once. It is not safe for concurrent use, so typeCheckMu serialises access.
var (
	typeCheckMu    sync.Mutex
	sharedImporter types.Importer
)

func goImporter() types.Importer {
	if sharedImporter == nil {
		sharedImporter = importer.ForCompiler(token.NewFileSet(), "source", nil)
	}
	// When third-party modules have been installed (UseModules), wrap the shared
	// stdlib importer in a module-aware one that resolves those modules from the
	// on-device cache. With none installed this returns the plain importer, so
	// behaviour is unchanged. Caller holds typeCheckMu.
	if modulesConfigured() {
		return newModuleImporter(moduleCacheRoot, installedModules, sharedImporter)
	}
	return sharedImporter
}

// goTypeDiagnostics type-checks an already-parsed file and returns one
// diagnostic per type error. A clean file returns an empty slice.
func goTypeDiagnostics(fset *token.FileSet, file *ast.File) []map[string]any {
	typeCheckMu.Lock()
	defer typeCheckMu.Unlock()

	// go/types panics are not expected on a well-formed AST, but this runs
	// inside a long-lived server: recover so one pathological document can
	// never take the connection (or process) down.
	defer func() { _ = recover() }()

	var diags []map[string]any
	conf := types.Config{
		Importer: goImporter(),
		// A non-nil Error handler makes the checker report ALL errors through
		// the callback (and keep going) instead of stopping at the first.
		Error: func(err error) {
			terr, ok := err.(types.Error)
			if !ok {
				return
			}
			// Import-resolution failures mean the server can't reach GOROOT/src
			// (or a third-party dep), which is an environment problem, not a
			// bug in the user's code. Surfacing them as red squiggles on the
			// user's `import` line would be misleading, so drop them and let
			// type checking degrade gracefully.
			if isImportResolutionError(terr) {
				return
			}
			diags = append(diags, diagFromTypesError(terr))
		},
	}
	pkgName := "main"
	if file.Name != nil && file.Name.Name != "" {
		pkgName = file.Name.Name
	}
	// Return value ignored: every error is already collected via conf.Error.
	_, _ = conf.Check(pkgName, fset, []*ast.File{file}, nil)
	return diags
}

// isImportResolutionError reports whether a type error is the checker failing
// to load an imported package (rather than a real defect in the user's code).
func isImportResolutionError(terr types.Error) bool {
	return strings.Contains(terr.Msg, "could not import")
}

// diagFromTypesError converts a go/types error (1-based line/column via its
// own FileSet) into an LSP diagnostic (0-based). "Soft" errors — unused
// imports and variables — map to Warning; everything else to Error.
func diagFromTypesError(terr types.Error) map[string]any {
	pos := terr.Fset.Position(terr.Pos)
	line := pos.Line - 1
	if line < 0 {
		line = 0
	}
	col := pos.Column - 1
	if col < 0 {
		col = 0
	}
	severity := severityError
	if terr.Soft {
		severity = severityWarning
	}
	return map[string]any{
		"range":    lspRange(line, col, line, col+1),
		"severity": severity,
		"source":   sourceGoTypes,
		"message":  terr.Msg,
	}
}

// diagFromScanError converts a go/scanner error (1-based line/column) into an
// LSP diagnostic (0-based positions). The error end is approximated as the
// next character since the scanner does not report token length.
func diagFromScanError(e *scanner.Error) map[string]any {
	line := e.Pos.Line - 1
	if line < 0 {
		line = 0
	}
	col := e.Pos.Column - 1
	if col < 0 {
		col = 0
	}
	return map[string]any{
		"range":    lspRange(line, col, line, col+1),
		"severity": severityError,
		"source":   sourceGo,
		"message":  e.Msg,
	}
}

// markerDiagnostics returns an Information diagnostic for every TODO / FIXME
// occurrence in text.
func markerDiagnostics(text string) []map[string]any {
	var out []map[string]any
	for _, marker := range commentMarkers {
		from := 0
		for {
			rel := strings.Index(text[from:], marker)
			if rel < 0 {
				break
			}
			idx := from + rel
			line, col := lineColFromIndex(text, idx)
			out = append(out, map[string]any{
				"range":    lspRange(line, col, line, col+len(marker)),
				"severity": severityInformation,
				"source":   sourceMarkers,
				"message":  marker + " marker present",
			})
			from = idx + len(marker)
		}
	}
	return out
}

// lineColFromIndex converts a byte offset within text into a 0-based
// (line, column) position.
func lineColFromIndex(text string, idx int) (line, col int) {
	line = strings.Count(text[:idx], "\n")
	lineStart := strings.LastIndex(text[:idx], "\n") + 1
	col = idx - lineStart
	return line, col
}

// lspRange builds an LSP Range object from 0-based coordinates.
func lspRange(startLine, startChar, endLine, endChar int) map[string]any {
	return map[string]any{
		"start": map[string]any{"line": startLine, "character": startChar},
		"end":   map[string]any{"line": endLine, "character": endChar},
	}
}
