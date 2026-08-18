// On-device module download — fetches a Go module's source from the module
// proxy protocol over HTTPS and extracts it into a local cache directory laid
// out exactly like the standard Go module cache (`<root>/<module>@<version>/`).
//
// This is what lets the IDE "download a library from GitHub and use it" with
// NO cloud backend of our own and NO `go` toolchain on the device: the device
// itself speaks the public module-proxy protocol (the same one `go get` uses),
// which serves immutable, versioned, checksummed zips for any public module —
// including GitHub-hosted ones (`github.com/...`). It is pure Go
// (`net/http` + `archive/zip`), so it is gomobile-bindable.
//
// Once a module's source sits in the cache, the engine's module-aware importer
// (see importer wiring) resolves its packages, so completion/hover/diagnostics/
// definition understand third-party imports the same way they do the stdlib.
package engine

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

// DefaultProxyBase is the public Go module proxy. It mirrors GitHub (and every
// other VCS host) behind one HTTPS protocol, so the device never needs git.
const DefaultProxyBase = "https://proxy.golang.org"

// maxModuleZipBytes caps a single download so a hostile or runaway module
// cannot exhaust device storage. 256 MiB is far above any real dependency.
const maxModuleZipBytes = 256 << 20

// ModuleCache downloads and stores module sources under Root, laid out like the
// Go module cache: extracted sources live at Root/<module>@<version>/.
type ModuleCache struct {
	Root      string       // on-device directory holding extracted module sources
	ProxyBase string       // module proxy base URL; defaults to DefaultProxyBase
	Client    *http.Client // HTTP client; defaults to http.DefaultClient
}

// NewModuleCache returns a cache rooted at dir using the default public proxy.
func NewModuleCache(dir string) *ModuleCache {
	return &ModuleCache{Root: dir, ProxyBase: DefaultProxyBase, Client: http.DefaultClient}
}

func (c *ModuleCache) proxyBase() string {
	if c.ProxyBase == "" {
		return DefaultProxyBase
	}
	return strings.TrimRight(c.ProxyBase, "/")
}

func (c *ModuleCache) client() *http.Client {
	if c.Client == nil {
		return http.DefaultClient
	}
	return c.Client
}

var (
	ErrEmptyModule  = errors.New("empty module path")
	ErrEmptyVersion = errors.New("empty version")
	ErrZipTooLarge  = errors.New("module zip exceeds size limit")
	ErrBadZipEntry  = errors.New("module zip entry escapes cache root")
)

// dirFor is the extracted-source directory for module@version under Root.
func (c *ModuleCache) dirFor(module, version string) string {
	// The on-disk dir keeps the literal module@version (proxy-escaped so it is
	// filesystem-safe on case-insensitive devices), matching the zip's prefix.
	return filepath.Join(c.Root, escapeModulePath(module)+"@"+version)
}

// Download fetches module@version from the proxy and extracts it under Root.
// It is idempotent: if the extracted directory already exists it returns
// immediately. On success it returns the absolute path to the module's source.
func (c *ModuleCache) Download(ctx context.Context, module, version string) (string, error) {
	if strings.TrimSpace(module) == "" {
		return "", ErrEmptyModule
	}
	if strings.TrimSpace(version) == "" {
		return "", ErrEmptyVersion
	}

	dest := c.dirFor(module, version)
	if fi, err := os.Stat(dest); err == nil && fi.IsDir() {
		return dest, nil // already cached
	}

	zipBytes, err := c.fetchZip(ctx, module, version)
	if err != nil {
		return "", err
	}
	// Module-proxy zips prefix every entry with the UNescaped `module@version/`;
	// we strip it and re-root the contents under the ESCAPED cache dir so the
	// on-disk layout is safe on case-insensitive filesystems (iOS/macOS).
	zipPrefix := module + "@" + version + "/"
	if err := extractModuleZip(zipBytes, zipPrefix, dest); err != nil {
		return "", err
	}
	if fi, err := os.Stat(dest); err != nil || !fi.IsDir() {
		return "", fmt.Errorf("module %s@%s: expected %q after extract: %w", module, version, dest, err)
	}
	return dest, nil
}

// fetchZip GETs <proxy>/<esc-module>/@v/<esc-version>.zip and returns the body,
// bounded by maxModuleZipBytes.
func (c *ModuleCache) fetchZip(ctx context.Context, module, version string) ([]byte, error) {
	url := fmt.Sprintf("%s/%s/@v/%s.zip", c.proxyBase(), escapeModulePath(module), escapeVersion(version))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	resp, err := c.client().Do(req)
	if err != nil {
		return nil, fmt.Errorf("fetch %s@%s: %w", module, version, err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("fetch %s@%s: proxy returned %s", module, version, resp.Status)
	}
	// LimitReader to max+1 so we can detect an over-large payload.
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxModuleZipBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read %s@%s: %w", module, version, err)
	}
	if len(data) > maxModuleZipBytes {
		return nil, ErrZipTooLarge
	}
	return data, nil
}

// extractModuleZip writes a module zip's contents under destDir, stripping the
// `module@version/` prefix (zipPrefix) that the proxy puts on every entry so
// that destDir becomes the module's source root. It guards against zip-slip
// (entries whose path would escape destDir via `..`) and against a
// decompression bomb via the same total-size cap used for the download.
func extractModuleZip(zipBytes []byte, zipPrefix, destDir string) error {
	zr, err := zip.NewReader(bytes.NewReader(zipBytes), int64(len(zipBytes)))
	if err != nil {
		return fmt.Errorf("open module zip: %w", err)
	}
	destAbs, err := filepath.Abs(destDir)
	if err != nil {
		return err
	}

	var written int64
	for _, f := range zr.File {
		if f.FileInfo().IsDir() {
			continue
		}
		// Only files under the module's prefix belong to the module; ignore
		// anything else the archive might carry.
		if !strings.HasPrefix(f.Name, zipPrefix) {
			continue
		}
		rel := f.Name[len(zipPrefix):]
		if rel == "" {
			continue
		}
		// Clean and confine the path: it must stay within destAbs.
		target := filepath.Join(destAbs, filepath.FromSlash(rel))
		if target != destAbs && !strings.HasPrefix(target, destAbs+string(os.PathSeparator)) {
			return fmt.Errorf("%w: %q", ErrBadZipEntry, f.Name)
		}
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return err
		}
		if err := writeZipFile(f, target, &written); err != nil {
			return err
		}
	}
	return nil
}

// writeZipFile copies one zip entry to target, enforcing the running size cap.
func writeZipFile(f *zip.File, target string, written *int64) error {
	rc, err := f.Open()
	if err != nil {
		return err
	}
	defer func() { _ = rc.Close() }()

	out, err := os.OpenFile(target, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	defer func() { _ = out.Close() }()

	remaining := maxModuleZipBytes - *written
	n, err := io.Copy(out, io.LimitReader(rc, remaining+1))
	if err != nil {
		return err
	}
	*written += n
	if *written > maxModuleZipBytes {
		return ErrZipTooLarge
	}
	return nil
}

// escapeModulePath applies the module-proxy escaping for a module path: every
// uppercase letter becomes "!" followed by its lowercase form (so paths are
// safe on case-insensitive filesystems and match the proxy's URL scheme).
// E.g. github.com/Masterminds/semver -> github.com/!masterminds/semver.
func escapeModulePath(s string) string {
	if !hasUpper(s) {
		return s
	}
	var b strings.Builder
	for _, r := range s {
		if r >= 'A' && r <= 'Z' {
			b.WriteByte('!')
			b.WriteRune(r + ('a' - 'A'))
		} else {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// escapeVersion applies the same escaping to a version string (versions may
// carry uppercase in +incompatible build tags or pre-release identifiers).
func escapeVersion(s string) string { return escapeModulePath(s) }

func hasUpper(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] >= 'A' && s[i] <= 'Z' {
			return true
		}
	}
	return false
}
