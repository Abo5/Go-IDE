// Real hover — resolves the identifier under the cursor with the Go type
// checker and reports its kind, type/signature, and (for documented
// declarations) its doc comment.
//
// This upgrades the previous canned hover (a hard-coded map of 8 idents): any
// identifier the type checker can resolve — locals, parameters, package-level
// declarations, imported package members, builtins — now gets a real answer
// derived from `go/types`. handleHover (lsp.go) tries this first and only falls
// back to the canned map for keywords (`package`, `import`, `func`), which are
// not identifiers and so have no type object.
//
// Like the type-checking diagnostics, this reuses the shared source importer
// and is serialised by typeCheckMu (see diagnostics.go).
package engine

import (
	"go/ast"
	"go/parser"
	"go/token"
	"go/types"
	"strings"
)

// RealHover resolves the identifier at (line, character) — both 0-based — and
// returns markdown hover content plus the identifier's LSP range. ok is false
// when there is no resolvable identifier at that position (the caller then
// falls back to the canned hover).
func RealHover(text string, line, character int) (contents string, hoverRange map[string]any, ok bool) {
	offset := indexFromLineCol(text, line, character)
	if offset < 0 {
		return "", nil, false
	}

	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, "main.go", text, parser.ParseComments)
	if err != nil {
		// Real hover only runs on a cleanly-parsing file; a broken AST yields
		// unreliable objects. Syntax-error state is the caller's concern.
		return "", nil, false
	}

	info := &types.Info{
		Defs: map[*ast.Ident]types.Object{},
		Uses: map[*ast.Ident]types.Object{},
	}
	typeCheckMu.Lock()
	conf := types.Config{
		Importer: goImporter(),
		Error:    func(error) {}, // hover tolerates type errors elsewhere in the file
	}
	func() {
		defer func() { _ = recover() }()
		_, _ = conf.Check("main", fset, []*ast.File{file}, info)
	}()
	typeCheckMu.Unlock()

	tf := fset.File(file.Pos())
	if tf == nil || offset > tf.Size() {
		return "", nil, false
	}
	target := tf.Pos(offset)

	ident := identAt(file, target)
	if ident == nil {
		return "", nil, false
	}
	obj := info.Uses[ident]
	if obj == nil {
		obj = info.Defs[ident]
	}
	if obj == nil {
		return "", nil, false
	}

	var b strings.Builder
	b.WriteString("```go\n")
	b.WriteString(obj.String())
	b.WriteString("\n```")
	if doc := docComment(file, fset, obj); doc != "" {
		b.WriteString("\n\n")
		b.WriteString(doc)
	}

	start := fset.Position(ident.Pos())
	end := fset.Position(ident.End())
	hoverRange = lspRange(start.Line-1, start.Column-1, end.Line-1, end.Column-1)
	return b.String(), hoverRange, true
}

// identAt returns the innermost *ast.Ident whose source range contains pos, or
// nil if pos is not on an identifier.
func identAt(file *ast.File, pos token.Pos) *ast.Ident {
	var found *ast.Ident
	ast.Inspect(file, func(n ast.Node) bool {
		if n == nil || pos < n.Pos() || pos >= n.End() {
			return false
		}
		if id, isIdent := n.(*ast.Ident); isIdent {
			found = id
		}
		return true
	})
	return found
}

// docComment returns the doc comment for an object declared in this file, if
// the declaration carries one. Objects from other packages (e.g. stdlib) are
// not chased here — their signature via obj.String() is the useful part.
func docComment(file *ast.File, fset *token.FileSet, obj types.Object) string {
	if obj.Pkg() == nil || !obj.Pos().IsValid() {
		return ""
	}
	objPos := fset.Position(obj.Pos())
	var text string
	ast.Inspect(file, func(n ast.Node) bool {
		switch d := n.(type) {
		case *ast.FuncDecl:
			if d.Name != nil && fset.Position(d.Name.Pos()) == objPos && d.Doc != nil {
				text = strings.TrimSpace(d.Doc.Text())
			}
		case *ast.GenDecl:
			if d.Doc == nil {
				return true
			}
			for _, spec := range d.Specs {
				if matchesSpec(spec, fset, objPos) {
					text = strings.TrimSpace(d.Doc.Text())
				}
			}
		}
		return text == ""
	})
	return text
}

// matchesSpec reports whether a declaration spec declares the name positioned
// at objPos (a type spec, or any name in a var/const/import spec).
func matchesSpec(spec ast.Spec, fset *token.FileSet, objPos token.Position) bool {
	switch s := spec.(type) {
	case *ast.TypeSpec:
		return s.Name != nil && fset.Position(s.Name.Pos()) == objPos
	case *ast.ValueSpec:
		for _, name := range s.Names {
			if fset.Position(name.Pos()) == objPos {
				return true
			}
		}
	}
	return false
}

// indexFromLineCol converts a 0-based (line, column) position into a byte
// offset within text, or -1 if the position is out of range.
func indexFromLineCol(text string, line, col int) int {
	if line < 0 || col < 0 {
		return -1
	}
	cur := 0
	for l := 0; l < line; l++ {
		nl := strings.IndexByte(text[cur:], '\n')
		if nl < 0 {
			return -1
		}
		cur += nl + 1
	}
	lineLen := len(text) - cur
	if nl := strings.IndexByte(text[cur:], '\n'); nl >= 0 {
		lineLen = nl
	}
	if col > lineLen {
		return -1
	}
	return cur + col
}
