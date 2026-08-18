// Real go-to-definition — resolves the identifier under the cursor with the Go
// type checker and reports the location of its declaration.
//
// The TypeScript client already calls `textDocument/definition` (see
// src/cloud/lspClient.ts) but the server previously had no handler, so it
// silently returned nothing. This wires it up.
//
// Scope: definitions that live in the open document — locals, parameters,
// package-level declarations in the same file. Symbols declared in an imported
// package (stdlib, third-party) resolve to a real types.Object, but its source
// position belongs to a file the service never read (the importer is
// type-only, no on-disk workspace), so no in-document Location can be produced.
// We therefore return a result only when the declaration's position maps back
// into the open file — mirroring the honest constraint hover already follows.
//
// Like hover/completion/diagnostics this reuses the shared source importer and
// is serialised by typeCheckMu (see diagnostics.go).
package engine

import (
	"go/ast"
	"go/parser"
	"go/token"
	"go/types"
)

// RealDefinition resolves the identifier at (line, character) — both 0-based —
// and returns the LSP Location of its declaration within the same document.
// ok is false when there is no resolvable identifier at that position, or when
// the declaration lives outside the open file (e.g. an stdlib symbol).
func RealDefinition(uri, text string, line, character int) (location map[string]any, ok bool) {
	offset := indexFromLineCol(text, line, character)
	if offset < 0 {
		return nil, false
	}

	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, "main.go", text, parser.ParseComments)
	if err != nil {
		// Only run on a cleanly-parsing file; a broken AST yields unreliable
		// object positions.
		return nil, false
	}

	info := &types.Info{
		Defs: map[*ast.Ident]types.Object{},
		Uses: map[*ast.Ident]types.Object{},
	}
	typeCheckMu.Lock()
	conf := types.Config{
		Importer: goImporter(),
		Error:    func(error) {}, // tolerate type errors elsewhere in the file
	}
	func() {
		defer func() { _ = recover() }()
		_, _ = conf.Check("main", fset, []*ast.File{file}, info)
	}()
	typeCheckMu.Unlock()

	tf := fset.File(file.Pos())
	if tf == nil || offset > tf.Size() {
		return nil, false
	}
	target := tf.Pos(offset)

	ident := identAt(file, target)
	if ident == nil {
		return nil, false
	}

	// Prefer the object the ident *uses*; if the cursor is already on the
	// declaring ident, Defs holds it and the declaration is itself.
	obj := info.Uses[ident]
	if obj == nil {
		obj = info.Defs[ident]
	}
	if obj == nil || !obj.Pos().IsValid() {
		return nil, false
	}

	// The declaration position must map back into the file we parsed. Objects
	// from imported packages carry positions in another token.File and are
	// skipped (declPos.Filename != our file, or Pos out of range).
	declPos := fset.Position(obj.Pos())
	if !declPos.IsValid() || declPos.Filename != tf.Name() {
		return nil, false
	}

	// Range spans the declared name only (len(obj.Name()) bytes from the decl
	// position), so the client can highlight the identifier precisely.
	startLine := declPos.Line - 1
	startChar := declPos.Column - 1
	endChar := startChar + len(obj.Name())
	return map[string]any{
		"uri":   uri,
		"range": lspRange(startLine, startChar, startLine, endChar),
	}, true
}
