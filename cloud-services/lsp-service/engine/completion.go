// Real context-aware completion — replaces the canned 8-item list.
//
// Two contexts are handled:
//
//   - Selector (`recv.partial`): the members reachable through the value or
//     package named to the left of the dot. For an imported package that's its
//     exported declarations; for a value/type it's the type's fields and
//     method set.
//
//   - Scope (a bare partial identifier): everything visible at the cursor —
//     locals, parameters, package-level declarations, imported package names,
//     and the predeclared universe (builtins, `int`, `true`, `nil`, …) — plus
//     Go keywords. Innermost scopes shadow outer ones.
//
// Completing genuinely-incomplete source (`fmt.` does not parse) is made
// reliable by inserting a dummy identifier at the cursor so the file parses
// and type-checks, then resolving the receiver BY NAME through the scope
// rather than through the (broken) selector AST. handleCompletion in lsp.go
// falls back to the canned list when nothing resolves.
//
// Like hover/diagnostics this reuses the shared source importer and is
// serialised by typeCheckMu (see diagnostics.go).
package engine

import (
	"go/ast"
	"go/parser"
	"go/token"
	"go/types"
	"strings"
)

// dummyIdent is spliced in at the cursor so incomplete source parses. It is
// deliberately unlikely to collide with real identifiers and is never offered
// back as a completion.
const dummyIdent = "CODEXCOMPLETE"

// completionCap bounds the payload — scope completion near the universe can
// otherwise return ~150 names; clients filter further anyway.
const completionCap = 200

// LSP CompletionItemKind values used here.
const (
	kindMethod   = 2
	kindFunction = 3
	kindField    = 5
	kindVariable = 6
	kindClass    = 7
	kindModule   = 9
	kindKeyword  = 14
	kindConstant = 21
)

// goKeywords are not stored in any type-checker scope (they are syntax), so we
// offer them explicitly for scope completion.
var goKeywords = []string{
	"break", "case", "chan", "const", "continue", "default", "defer", "else",
	"fallthrough", "for", "func", "go", "goto", "if", "import", "interface",
	"map", "package", "range", "return", "select", "struct", "switch", "type", "var",
}

// RealCompletion returns completion items for the cursor at (line, character)
// — both 0-based — and ok=false when it cannot offer anything useful (the
// caller then falls back to the canned list).
func RealCompletion(text string, line, character int) (items []map[string]any, ok bool) {
	off := indexFromLineCol(text, line, character)
	if off < 0 {
		return nil, false
	}

	// Partial identifier currently being typed (the chars just before cursor).
	ps := off
	for ps > 0 && isIdentByte(text[ps-1]) {
		ps--
	}
	partial := text[ps:off]

	selector := false
	recvWord := ""
	if ps > 0 && text[ps-1] == '.' {
		dot := ps - 1
		rs := dot
		for rs > 0 && isIdentByte(text[rs-1]) {
			rs--
		}
		recvWord = text[rs:dot]
		if recvWord == "" {
			// Dot not preceded by a plain identifier (e.g. `).` or `1.`) —
			// out of scope for this resolver.
			return nil, false
		}
		selector = true
	}

	// Splice a parseable dummy identifier in place of the partial so the file
	// type-checks; the receiver to the left is untouched.
	mtext := text[:ps] + dummyIdent + text[off:]
	moff := ps

	fset := token.NewFileSet()
	file, perr := parser.ParseFile(fset, "main.go", mtext, parser.ParseComments)
	if perr != nil && file == nil {
		return nil, false
	}

	info := &types.Info{
		Defs:   map[*ast.Ident]types.Object{},
		Uses:   map[*ast.Ident]types.Object{},
		Scopes: map[ast.Node]*types.Scope{},
	}
	typeCheckMu.Lock()
	conf := types.Config{Importer: goImporter(), Error: func(error) {}}
	var pkg *types.Package
	func() {
		defer func() { _ = recover() }()
		pkg, _ = conf.Check("main", fset, []*ast.File{file}, info)
	}()
	typeCheckMu.Unlock()
	if pkg == nil {
		return nil, false
	}

	tf := fset.File(file.Pos())
	if tf == nil || moff > tf.Size() {
		return nil, false
	}
	cursor := tf.Pos(moff)
	scope := pkg.Scope().Innermost(cursor)
	if scope == nil {
		scope = pkg.Scope()
	}

	if selector {
		items, ok = selectorItems(scope, cursor, recvWord, partial, pkg)
	} else {
		items = scopeItems(scope, cursor, partial, pkg)
		ok = true
	}
	if !ok || len(items) == 0 {
		return nil, false
	}
	if len(items) > completionCap {
		items = items[:completionCap]
	}
	return items, true
}

// selectorItems resolves `recvWord` through the scope and lists the members
// reachable via a dot: a package's exported declarations, or a type's fields
// and methods.
func selectorItems(scope *types.Scope, cursor token.Pos, recvWord, partial string, pkg *types.Package) ([]map[string]any, bool) {
	_, obj := scope.LookupParent(recvWord, cursor)
	if obj == nil {
		return nil, false
	}

	if pkgName, isPkg := obj.(*types.PkgName); isPkg {
		imported := pkgName.Imported()
		var items []map[string]any
		for _, name := range imported.Scope().Names() {
			if !token.IsExported(name) || !matchesPrefix(name, partial) {
				continue
			}
			items = append(items, itemFor(imported.Scope().Lookup(name)))
		}
		return items, true
	}

	// Value, variable, constant, parameter, or named type → its members.
	typ := obj.Type()
	if typ == nil {
		return nil, false
	}
	return typeMemberItems(typ, partial, pkg), true
}

// typeMemberItems lists the exported (or same-package) fields and methods of a
// type, filtered by partial.
func typeMemberItems(typ types.Type, partial string, pkg *types.Package) []map[string]any {
	var items []map[string]any
	seen := map[string]bool{}

	add := func(obj types.Object, kind int) {
		name := obj.Name()
		if seen[name] || !visible(obj, pkg) || !matchesPrefix(name, partial) {
			return
		}
		seen[name] = true
		items = append(items, map[string]any{
			"label":  name,
			"kind":   kind,
			"detail": typ2str(obj.Type()),
		})
	}

	// Method set: build on the pointer for a named non-interface type so both
	// value- and pointer-receiver methods are included.
	mset := types.NewMethodSet(typ)
	if _, isPtr := typ.(*types.Pointer); !isPtr {
		if _, isIface := typ.Underlying().(*types.Interface); !isIface {
			mset = types.NewMethodSet(types.NewPointer(typ))
		}
	}
	for i := 0; i < mset.Len(); i++ {
		if fn, isFn := mset.At(i).Obj().(*types.Func); isFn {
			add(fn, kindMethod)
		}
	}

	// Struct fields.
	under := typ.Underlying()
	if ptr, isPtr := under.(*types.Pointer); isPtr {
		under = ptr.Elem().Underlying()
	}
	if st, isStruct := under.(*types.Struct); isStruct {
		for i := 0; i < st.NumFields(); i++ {
			add(st.Field(i), kindField)
		}
	}
	return items
}

// scopeItems collects every name visible at the cursor (walking the innermost
// scope out through the universe) plus Go keywords, filtered by partial.
func scopeItems(scope *types.Scope, cursor token.Pos, partial string, pkg *types.Package) []map[string]any {
	var items []map[string]any
	seen := map[string]bool{}

	for s := scope; s != nil; s = s.Parent() {
		for _, name := range s.Names() {
			if name == dummyIdent || seen[name] || !matchesPrefix(name, partial) {
				continue
			}
			_, obj := scope.LookupParent(name, cursor)
			if obj == nil {
				continue
			}
			seen[name] = true
			items = append(items, itemFor(obj))
		}
	}

	for _, kw := range goKeywords {
		if seen[kw] || !matchesPrefix(kw, partial) {
			continue
		}
		seen[kw] = true
		items = append(items, map[string]any{"label": kw, "kind": kindKeyword})
	}
	return items
}

// itemFor builds a completion item for a resolved object.
func itemFor(obj types.Object) map[string]any {
	item := map[string]any{"label": obj.Name(), "kind": kindFor(obj)}
	switch obj.(type) {
	case *types.PkgName:
		// detail is the import path, not a Go type.
		if pn, ok := obj.(*types.PkgName); ok {
			item["detail"] = pn.Imported().Path()
		}
	case *types.Builtin, *types.Nil:
		// no useful type detail
	default:
		if t := obj.Type(); t != nil {
			item["detail"] = typ2str(t)
		}
	}
	return item
}

// kindFor maps a types.Object to an LSP CompletionItemKind.
func kindFor(obj types.Object) int {
	switch o := obj.(type) {
	case *types.Func:
		if sig, ok := o.Type().(*types.Signature); ok && sig.Recv() != nil {
			return kindMethod
		}
		return kindFunction
	case *types.Var:
		if o.IsField() {
			return kindField
		}
		return kindVariable
	case *types.Const:
		return kindConstant
	case *types.TypeName:
		return kindClass
	case *types.PkgName:
		return kindModule
	case *types.Builtin:
		return kindFunction
	default:
		return kindVariable
	}
}

// visible reports whether a member should be offered: exported names always,
// unexported only when they belong to the user's own package.
func visible(obj types.Object, pkg *types.Package) bool {
	if obj.Exported() {
		return true
	}
	return obj.Pkg() != nil && pkg != nil && obj.Pkg().Path() == pkg.Path()
}

// typ2str renders a type for the `detail` field (e.g. a func object yields
// "func(a ...any) (n int, err error)").
func typ2str(t types.Type) string {
	return t.String()
}

func matchesPrefix(name, partial string) bool {
	if partial == "" {
		return true
	}
	return strings.HasPrefix(strings.ToLower(name), strings.ToLower(partial))
}

func isIdentByte(b byte) bool {
	return b == '_' ||
		(b >= 'a' && b <= 'z') ||
		(b >= 'A' && b <= 'Z') ||
		(b >= '0' && b <= '9')
}
