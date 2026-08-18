// Module-aware importer — lets the Go type checker resolve imports of
// third-party modules whose source has been downloaded into the on-device
// cache (see modules.go), in addition to the standard library.
//
// The stdlib "source" importer (go/importer) is GOPATH-mode: it has no notion
// of the `module@version/` cache layout and cannot find a downloaded module by
// its import path. This importer bridges that gap: for an import path that
// belongs to an installed module it parses and type-checks the package's
// source straight from the cache; everything else (the standard library) is
// delegated to the shared source importer. With no modules installed it is a
// transparent pass-through, so behaviour is identical to before.
//
// Wiring: UseModules() records the cache root + installed module set; goImporter
// (diagnostics.go) returns a fresh moduleImporter per type-check when any module
// is installed. All access happens under typeCheckMu.
package engine

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"go/types"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// InstalledModule identifies a module whose source is present in the cache.
type InstalledModule struct {
	Path    string // module path, e.g. github.com/acme/widget
	Version string // version, e.g. v1.2.3
}

// Module configuration, read by goImporter under typeCheckMu.
var (
	moduleCacheRoot  string
	installedModules []InstalledModule // kept sorted by path length, longest first
)

// UseModules points the type checker at a module cache containing the given
// installed modules. Imports of those modules (and their packages/subpackages)
// then resolve from the cache. Passing no modules resets to stdlib-only.
// Safe to call concurrently with type-checking; it serialises on typeCheckMu.
func UseModules(cacheRoot string, mods []InstalledModule) {
	typeCheckMu.Lock()
	defer typeCheckMu.Unlock()
	moduleCacheRoot = cacheRoot
	installedModules = append([]InstalledModule(nil), mods...)
	// Longest module path first so locate() matches the most specific module
	// (e.g. github.com/a/b/c before github.com/a/b).
	sort.Slice(installedModules, func(i, j int) bool {
		return len(installedModules[i].Path) > len(installedModules[j].Path)
	})
}

// modulesConfigured reports whether any module is installed (caller holds
// typeCheckMu). When false, goImporter uses the plain shared source importer.
func modulesConfigured() bool { return len(installedModules) > 0 }

// moduleImporter resolves imports against the cache, delegating non-module
// paths to std. A fresh instance is used per type-check; its `seen` map both
// memoises and breaks import cycles within that check.
type moduleImporter struct {
	root string
	mods []InstalledModule
	std  types.Importer
	fset *token.FileSet
	seen map[string]*types.Package
}

func newModuleImporter(root string, mods []InstalledModule, std types.Importer) *moduleImporter {
	return &moduleImporter{
		root: root,
		mods: mods,
		std:  std,
		fset: token.NewFileSet(),
		seen: map[string]*types.Package{},
	}
}

func (m *moduleImporter) Import(path string) (*types.Package, error) {
	return m.ImportFrom(path, "", 0)
}

// ImportFrom satisfies types.ImporterFrom. The dir/mode are unused — module
// import paths are absolute, not relative to the importing file.
func (m *moduleImporter) ImportFrom(path, _ string, _ types.ImportMode) (*types.Package, error) {
	if path == "unsafe" {
		return types.Unsafe, nil
	}
	if p, ok := m.seen[path]; ok {
		return p, nil
	}

	entry, sub, ok := m.locate(path)
	if !ok {
		// Not an installed module — stdlib (or genuinely unknown) path.
		return m.std.Import(path)
	}

	pkgDir := filepath.Join(m.root, escapeModulePath(entry.Path)+"@"+entry.Version, filepath.FromSlash(sub))
	files, err := parsePackageDir(m.fset, pkgDir)
	if err != nil {
		// Phrase as "could not import" so isImportResolutionError treats it as
		// an environment issue, not a defect in the user's code.
		return nil, fmt.Errorf("could not import %s (%v)", path, err)
	}

	conf := types.Config{Importer: m, Error: func(error) {}}
	pkg, _ := conf.Check(path, m.fset, files, nil)
	if pkg == nil {
		return nil, fmt.Errorf("could not import %s", path)
	}
	m.seen[path] = pkg
	return pkg, nil
}

// locate finds the installed module that owns import path and returns it plus
// the package's subdirectory within the module (empty for the module root).
func (m *moduleImporter) locate(path string) (InstalledModule, string, bool) {
	for _, mod := range m.mods {
		if path == mod.Path {
			return mod, "", true
		}
		if strings.HasPrefix(path, mod.Path+"/") {
			return mod, strings.TrimPrefix(path, mod.Path+"/"), true
		}
	}
	return InstalledModule{}, "", false
}

// parsePackageDir parses the non-test Go files of a single package directory.
// Files are filtered to the first file's package name so stray `package main`
// examples or build-tagged alternates in the same dir don't fail the check.
func parsePackageDir(fset *token.FileSet, dir string) ([]*ast.File, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	var files []*ast.File
	pkgName := ""
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		name := e.Name()
		if !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		f, err := parser.ParseFile(fset, filepath.Join(dir, name), nil, parser.ParseComments)
		if err != nil {
			continue // skip an unparseable file rather than failing the whole dep
		}
		fp := ""
		if f.Name != nil {
			fp = f.Name.Name
		}
		if pkgName == "" {
			pkgName = fp
		}
		if fp != pkgName {
			continue // different package in the same dir (e.g. an example main)
		}
		files = append(files, f)
	}
	if len(files) == 0 {
		return nil, fmt.Errorf("no Go files in %s", dir)
	}
	return files, nil
}
