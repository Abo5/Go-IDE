package engine

import (
	"archive/zip"
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// makeModuleZip builds an in-memory module-proxy zip: every entry is prefixed
// with `<module>@<version>/`, exactly as proxy.golang.org serves them.
func makeModuleZip(t *testing.T, module, version string, files map[string]string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	prefix := module + "@" + version + "/"
	for name, body := range files {
		w, err := zw.Create(prefix + name)
		if err != nil {
			t.Fatalf("zip create: %v", err)
		}
		if _, err := w.Write([]byte(body)); err != nil {
			t.Fatalf("zip write: %v", err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("zip close: %v", err)
	}
	return buf.Bytes()
}

// proxyServer stands in for proxy.golang.org, serving one module zip at the
// canonical `/<module>/@v/<version>.zip` path.
func proxyServer(t *testing.T, module, version string, zipBytes []byte) *httptest.Server {
	t.Helper()
	want := "/" + escapeModulePath(module) + "/@v/" + escapeVersion(version) + ".zip"
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != want {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("content-type", "application/zip")
		_, _ = w.Write(zipBytes)
	}))
}

func TestModuleCache_DownloadExtractsSource(t *testing.T) {
	const mod, ver = "github.com/acme/widget", "v1.2.3"
	z := makeModuleZip(t, mod, ver, map[string]string{
		"go.mod":      "module github.com/acme/widget\n\ngo 1.22\n",
		"widget.go":   "package widget\n\nfunc Hello() string { return \"hi\" }\n",
		"sub/more.go": "package sub\n",
	})
	srv := proxyServer(t, mod, ver, z)
	defer srv.Close()

	cache := &ModuleCache{Root: t.TempDir(), ProxyBase: srv.URL, Client: srv.Client()}
	dir, err := cache.Download(context.Background(), mod, ver)
	if err != nil {
		t.Fatalf("Download failed: %v", err)
	}

	// The extracted dir must match the cache layout and contain the sources.
	wantDir := filepath.Join(cache.Root, "github.com/acme/widget@v1.2.3")
	if dir != wantDir {
		t.Errorf("extracted dir = %q, want %q", dir, wantDir)
	}
	got, err := os.ReadFile(filepath.Join(dir, "widget.go"))
	if err != nil {
		t.Fatalf("reading extracted source: %v", err)
	}
	if !strings.Contains(string(got), "func Hello()") {
		t.Errorf("extracted widget.go missing content, got:\n%s", got)
	}
	if _, err := os.Stat(filepath.Join(dir, "sub", "more.go")); err != nil {
		t.Errorf("expected nested sub/more.go extracted: %v", err)
	}
}

func TestModuleCache_DownloadIsIdempotent(t *testing.T) {
	const mod, ver = "github.com/acme/widget", "v1.0.0"
	z := makeModuleZip(t, mod, ver, map[string]string{"x.go": "package widget\n"})

	var hits int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits++
		w.Header().Set("content-type", "application/zip")
		_, _ = w.Write(z)
	}))
	defer srv.Close()

	cache := &ModuleCache{Root: t.TempDir(), ProxyBase: srv.URL, Client: srv.Client()}
	if _, err := cache.Download(context.Background(), mod, ver); err != nil {
		t.Fatalf("first download: %v", err)
	}
	if _, err := cache.Download(context.Background(), mod, ver); err != nil {
		t.Fatalf("second download: %v", err)
	}
	if hits != 1 {
		t.Errorf("expected the proxy to be hit once (cached after), got %d", hits)
	}
}

func TestModuleCache_UppercasePathIsProxyEscaped(t *testing.T) {
	// Masterminds has uppercase → proxy path must be github.com/!masterminds/...
	const mod, ver = "github.com/Masterminds/semver", "v3.2.1"
	z := makeModuleZip(t, mod, ver, map[string]string{"semver.go": "package semver\n"})

	var gotPath string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		w.Header().Set("content-type", "application/zip")
		_, _ = w.Write(z)
	}))
	defer srv.Close()

	cache := &ModuleCache{Root: t.TempDir(), ProxyBase: srv.URL, Client: srv.Client()}
	if _, err := cache.Download(context.Background(), mod, ver); err != nil {
		t.Fatalf("download: %v", err)
	}
	if !strings.Contains(gotPath, "!masterminds") {
		t.Errorf("expected escaped proxy path with !masterminds, got %q", gotPath)
	}
}

func TestModuleCache_ProxyNotFoundIsError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.NotFound(w, r)
	}))
	defer srv.Close()

	cache := &ModuleCache{Root: t.TempDir(), ProxyBase: srv.URL, Client: srv.Client()}
	if _, err := cache.Download(context.Background(), "github.com/acme/missing", "v9.9.9"); err == nil {
		t.Errorf("expected an error when the proxy returns 404")
	}
}

func TestModuleCache_EmptyInputs(t *testing.T) {
	cache := NewModuleCache(t.TempDir())
	if _, err := cache.Download(context.Background(), "", "v1.0.0"); err != ErrEmptyModule {
		t.Errorf("expected ErrEmptyModule, got %v", err)
	}
	if _, err := cache.Download(context.Background(), "github.com/a/b", ""); err != ErrEmptyVersion {
		t.Errorf("expected ErrEmptyVersion, got %v", err)
	}
}

func TestExtractModuleZip_RejectsZipSlip(t *testing.T) {
	// A malicious entry carrying the valid module prefix but escaping the dest
	// via `..` once the prefix is stripped.
	const prefix = "github.com/acme/widget@v1.0.0/"
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, _ := zw.Create(prefix + "../../evil.go")
	_, _ = w.Write([]byte("package evil\n"))
	_ = zw.Close()

	dest := filepath.Join(t.TempDir(), "mod")
	if err := extractModuleZip(buf.Bytes(), prefix, dest); err == nil {
		t.Errorf("expected zip-slip to be rejected")
	}
	// And nothing must have been written outside dest.
	if _, err := os.Stat(filepath.Join(filepath.Dir(filepath.Dir(dest)), "evil.go")); err == nil {
		t.Errorf("zip-slip wrote a file outside the cache root")
	}
}

func TestEscapeModulePath(t *testing.T) {
	cases := map[string]string{
		"github.com/acme/widget":        "github.com/acme/widget",
		"github.com/Masterminds/semver": "github.com/!masterminds/semver",
		"github.com/BurntSushi/toml":    "github.com/!burnt!sushi/toml",
	}
	for in, want := range cases {
		if got := escapeModulePath(in); got != want {
			t.Errorf("escapeModulePath(%q) = %q, want %q", in, got, want)
		}
	}
}
