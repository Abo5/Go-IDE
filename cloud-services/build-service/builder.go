// Package main implements the build-service skeleton.
//
// In production this accepts a workspace snapshot, mounts it into a
// sandboxed container with a pinned Go toolchain, runs `go build` / `go test`
// / `go vet`, and streams logs back. The skeleton validates input and returns
// a deterministic stub so the iOS client can be wired end-to-end.
package main

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/codex/cloud/shared"
)

// Builder builds or tests a workspace snapshot.
type Builder interface {
	Run(ctx context.Context, req shared.BuildRequest) (shared.BuildResponse, error)
}

var (
	ErrUnknownCommand = errors.New("unknown command")
	ErrEmptySnapshot  = errors.New("snapshot key is required")
)

// AllowedCommands restricts what can be invoked. Anything outside this set is
// rejected with ErrUnknownCommand. This is a key App Store guardrail: the
// service does not accept arbitrary shell commands from the client.
var AllowedCommands = map[string]struct{}{
	"build": {},
	"test":  {},
	"vet":   {},
}

// StubBuilder returns a deterministic response. Replace with SandboxedBuilder
// once the container runner is wired.
type StubBuilder struct {
	Now func() time.Time
}

func (s *StubBuilder) Run(_ context.Context, req shared.BuildRequest) (shared.BuildResponse, error) {
	if req.SnapshotKey == "" {
		return shared.BuildResponse{}, ErrEmptySnapshot
	}
	if _, ok := AllowedCommands[req.Command]; !ok {
		return shared.BuildResponse{}, fmt.Errorf("%w: %q", ErrUnknownCommand, req.Command)
	}
	now := time.Now
	if s.Now != nil {
		now = s.Now
	}
	start := now()
	return shared.BuildResponse{
		ExitCode:   0,
		Stdout:     fmt.Sprintf("[stub] would run: go %s\n", req.Command),
		Stderr:     "",
		DurationMs: now().Sub(start).Milliseconds(),
	}, nil
}
