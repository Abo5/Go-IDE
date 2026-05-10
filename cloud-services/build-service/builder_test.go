package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/codex/cloud/shared"
)

func TestStubBuilder_RejectsUnknownCommand(t *testing.T) {
	b := &StubBuilder{}
	_, err := b.Run(context.Background(), shared.BuildRequest{
		WorkspaceID: "ws-1",
		SnapshotKey: "snap-1",
		Command:     "rm",
	})
	if !errors.Is(err, ErrUnknownCommand) {
		t.Fatalf("expected ErrUnknownCommand, got %v", err)
	}
}

func TestStubBuilder_RejectsEmptySnapshot(t *testing.T) {
	b := &StubBuilder{}
	_, err := b.Run(context.Background(), shared.BuildRequest{
		WorkspaceID: "ws-1",
		Command:     "build",
	})
	if !errors.Is(err, ErrEmptySnapshot) {
		t.Fatalf("expected ErrEmptySnapshot, got %v", err)
	}
}

func TestStubBuilder_AcceptsAllowedCommands(t *testing.T) {
	b := &StubBuilder{}
	for _, cmd := range []string{"build", "test", "vet"} {
		_, err := b.Run(context.Background(), shared.BuildRequest{
			WorkspaceID: "ws-1",
			SnapshotKey: "snap-1",
			Command:     cmd,
		})
		if err != nil {
			t.Errorf("command %q rejected: %v", cmd, err)
		}
	}
}

func TestServer_Build_HappyPath(t *testing.T) {
	srv := NewServer(&StubBuilder{})
	body := `{"workspaceId":"ws-1","snapshotKey":"snap-1","command":"build"}`
	req := httptest.NewRequest(http.MethodPost, "/v1/build", strings.NewReader(body))
	w := httptest.NewRecorder()

	srv.Routes().ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}
	var resp shared.BuildResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode failed: %v", err)
	}
	if resp.ExitCode != 0 {
		t.Errorf("expected exit 0, got %d", resp.ExitCode)
	}
}

func TestServer_Build_BadJSON(t *testing.T) {
	srv := NewServer(&StubBuilder{})
	req := httptest.NewRequest(http.MethodPost, "/v1/build", strings.NewReader("not json"))
	w := httptest.NewRecorder()

	srv.Routes().ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}
