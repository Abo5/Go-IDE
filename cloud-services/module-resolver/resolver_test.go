package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/codex/cloud/shared"
)

func fixedTime() time.Time {
	return time.Date(2026, 5, 9, 12, 0, 0, 0, time.UTC)
}

func TestStubResolver_Resolve_HappyPath(t *testing.T) {
	r := &StubResolver{Now: fixedTime}
	resp, err := r.Resolve(context.Background(), shared.ResolveRequest{
		WorkspaceID: "ws-1",
		Module:      "github.com/foo/bar",
		Version:     "v1.2.3",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if resp.Module != "github.com/foo/bar" {
		t.Errorf("module mismatch: %q", resp.Module)
	}
	if resp.Version != "v1.2.3" {
		t.Errorf("version mismatch: %q", resp.Version)
	}
	if resp.ResolvedAt != fixedTime().UnixMilli() {
		t.Errorf("resolvedAt mismatch: %d", resp.ResolvedAt)
	}
}

func TestStubResolver_Resolve_RejectsBadModule(t *testing.T) {
	r := &StubResolver{}
	_, err := r.Resolve(context.Background(), shared.ResolveRequest{
		WorkspaceID: "ws-1",
		Module:      "not_a_module",
		Version:     "v1.0.0",
	})
	if !errors.Is(err, ErrInvalidModule) {
		t.Fatalf("expected ErrInvalidModule, got %v", err)
	}
}

func TestStubResolver_Resolve_RejectsBadVersion(t *testing.T) {
	r := &StubResolver{}
	_, err := r.Resolve(context.Background(), shared.ResolveRequest{
		WorkspaceID: "ws-1",
		Module:      "github.com/foo/bar",
		Version:     "1.0",
	})
	if !errors.Is(err, ErrInvalidVersion) {
		t.Fatalf("expected ErrInvalidVersion, got %v", err)
	}
}

func TestServer_HandleResolve_HappyPath(t *testing.T) {
	srv := NewServer(&StubResolver{Now: fixedTime})
	body := `{"workspaceId":"ws-1","module":"github.com/foo/bar","version":"v1.2.3"}`
	req := httptest.NewRequest(http.MethodPost, "/v1/modules/resolve", strings.NewReader(body))
	w := httptest.NewRecorder()

	srv.Routes().ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}
	var resp shared.ResolveResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode failed: %v", err)
	}
	if resp.Module != "github.com/foo/bar" {
		t.Errorf("module mismatch: %q", resp.Module)
	}
}

func TestServer_HandleResolve_RejectsMissingWorkspace(t *testing.T) {
	srv := NewServer(&StubResolver{})
	body := `{"module":"github.com/foo/bar","version":"v1.0.0"}`
	req := httptest.NewRequest(http.MethodPost, "/v1/modules/resolve", strings.NewReader(body))
	w := httptest.NewRecorder()

	srv.Routes().ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestServer_Health(t *testing.T) {
	srv := NewServer(&StubResolver{})
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	w := httptest.NewRecorder()

	srv.Routes().ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("health expected 200, got %d", w.Code)
	}
}
