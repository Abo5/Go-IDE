// Package main implements the module resolver service.
//
// In production this runs `go mod download` inside a sandboxed container
// against an allow-listed proxy (default: proxy.golang.org). The HTTP layer
// stays the same; only the Resolver implementation changes.
//
// The skeleton ships a StubResolver that validates inputs and returns
// well-formed metadata so the iOS client can integrate end-to-end before the
// sandboxed runner exists.
package main

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"time"

	"github.com/codex/cloud/shared"
)

// Resolver resolves a module reference to metadata.
type Resolver interface {
	Resolve(ctx context.Context, req shared.ResolveRequest) (shared.ResolveResponse, error)
}

// AllowedProxies controls which Go proxies the resolver may consult. Wired
// from config in main.go; tests override for determinism.
type AllowedProxies struct {
	Proxies []string
}

func (a AllowedProxies) Default() string {
	if len(a.Proxies) == 0 {
		return "https://proxy.golang.org"
	}
	return a.Proxies[0]
}

// StubResolver is a deterministic resolver used in tests and during
// integration. Replace with SandboxedResolver in production.
type StubResolver struct {
	Now func() time.Time
}

// modulePattern matches typical module paths: host.tld/path[/...].
var modulePattern = regexp.MustCompile(`^[A-Za-z0-9.-]+(?:\.[A-Za-z]{2,})(/[A-Za-z0-9._~-]+)+$`)

// versionPattern matches a Go pseudo or semver version. Permissive enough for
// tests; production should re-check via the proxy.
var versionPattern = regexp.MustCompile(`^v\d+\.\d+\.\d+(-[A-Za-z0-9.+-]+)?$`)

var (
	ErrInvalidModule  = errors.New("invalid module path")
	ErrInvalidVersion = errors.New("invalid version")
)

func (s *StubResolver) Resolve(_ context.Context, req shared.ResolveRequest) (shared.ResolveResponse, error) {
	if !modulePattern.MatchString(req.Module) {
		return shared.ResolveResponse{}, fmt.Errorf("%w: %q", ErrInvalidModule, req.Module)
	}
	if !versionPattern.MatchString(req.Version) {
		return shared.ResolveResponse{}, fmt.Errorf("%w: %q", ErrInvalidVersion, req.Version)
	}

	now := time.Now
	if s.Now != nil {
		now = s.Now
	}

	return shared.ResolveResponse{
		Module:    req.Module,
		Version:   req.Version,
		GoMod:     "module " + req.Module + "\n\ngo 1.22\n",
		GoSum:     "",
		SizeBytes: 0,
		Dependencies: []shared.ModuleRef{},
		Advisories:   []shared.Advisory{},
		ResolvedAt:   now().UnixMilli(),
	}, nil
}
