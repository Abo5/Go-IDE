package engine

import (
	"context"
	"testing"
)

// installFakeModule downloads a fake module (served from an in-memory proxy)
// into a fresh cache and configures the engine to use it. It returns the cache
// root and registers cleanup that resets the engine to stdlib-only.
func installFakeModule(t *testing.T, mod, ver string, files map[string]string) {
	t.Helper()
	z := makeModuleZip(t, mod, ver, files)
	srv := proxyServer(t, mod, ver, z)
	t.Cleanup(srv.Close)

	root := t.TempDir()
	cache := &ModuleCache{Root: root, ProxyBase: srv.URL, Client: srv.Client()}
	if _, err := cache.Download(context.Background(), mod, ver); err != nil {
		t.Fatalf("download fake module: %v", err)
	}
	UseModules(root, []InstalledModule{{Path: mod, Version: ver}})
	t.Cleanup(func() { UseModules("", nil) })
}

func TestEngine_DownloadedModuleResolvesInDiagnostics(t *testing.T) {
	installFakeModule(t, "github.com/acme/mathx", "v1.0.0", map[string]string{
		"go.mod":   "module github.com/acme/mathx\n\ngo 1.22\n",
		"mathx.go": "package mathx\n\n// Double returns n*2.\nfunc Double(n int) int { return n * 2 }\n",
	})

	// Correct usage of the downloaded module must type-check cleanly.
	ok := "package main\nimport \"github.com/acme/mathx\"\nfunc main() { _ = mathx.Double(21) }\n"
	if diags := ComputeDiagnostics("codex://ws/main.go", ok); len(diags) != 0 {
		t.Fatalf("expected clean diagnostics using a downloaded module, got %v", diags)
	}

	// Calling a symbol the module does NOT export is a real type error,
	// proving the checker actually read the module's source.
	bad := "package main\nimport \"github.com/acme/mathx\"\nfunc main() { _ = mathx.Triple(21) }\n"
	diags := ComputeDiagnostics("codex://ws/main.go", bad)
	found := false
	for _, d := range diags {
		if d["source"] == sourceGoTypes {
			found = true
		}
	}
	if !found {
		t.Errorf("expected a type error for mathx.Triple (undefined), got %v", diags)
	}
}

func TestEngine_DownloadedModuleResolvesInCompletion(t *testing.T) {
	installFakeModule(t, "github.com/acme/mathx", "v1.0.0", map[string]string{
		"go.mod": "module github.com/acme/mathx\n\ngo 1.22\n",
		"mathx.go": "package mathx\n\n" +
			"func Double(n int) int { return n * 2 }\n" +
			"func Triple(n int) int { return n * 3 }\n",
	})

	src := "package main\nimport \"github.com/acme/mathx\"\nfunc main() { _ = mathx.D }\n"
	line, col := posOf(t, src, "mathx.D")
	col += len("mathx.D") // cursor right after the partial `D`
	items, ok := RealCompletion(src, line, col)
	if !ok {
		t.Fatalf("expected completion on a downloaded module's selector")
	}
	var hasDouble bool
	for _, it := range items {
		if it["label"] == "Double" {
			hasDouble = true
		}
		if it["label"] == "Triple" {
			t.Errorf("Triple does not match prefix `D` but was offered")
		}
	}
	if !hasDouble {
		t.Errorf("expected Double from the downloaded module, got %v", items)
	}
}

// With no module installed, an unknown third-party import must NOT surface a
// red error on the user's import line (import-resolution failures degrade
// gracefully) — guarding that module support didn't change the default.
func TestEngine_UnknownImportStillDegradesGracefully(t *testing.T) {
	UseModules("", nil) // ensure stdlib-only
	src := "package main\nimport \"github.com/nobody/nothere\"\nfunc main() {}\n"
	for _, d := range ComputeDiagnostics("codex://ws/main.go", src) {
		if d["source"] == sourceGoTypes {
			t.Errorf("unexpected type diagnostic for an unresolved import: %v", d)
		}
	}
}
