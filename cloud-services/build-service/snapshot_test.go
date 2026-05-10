package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/codex/cloud/shared"
)

func TestSnapshotIndex_RegisterReturnsKey(t *testing.T) {
	idx := NewInMemorySnapshotIndex()
	resp, err := idx.Register(context.Background(), shared.SnapshotManifestRequest{
		WorkspaceID: "ws-1",
		Files: []shared.SnapshotFile{
			{Path: "main.go", SizeBytes: 12, Hash: "h1"},
			{Path: "go.mod", SizeBytes: 8, Hash: "h2"},
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if resp.SnapshotKey == "" {
		t.Fatalf("expected non-empty snapshot key")
	}
	if len(resp.MissingFiles) != 2 {
		t.Errorf("expected both files missing, got %v", resp.MissingFiles)
	}
}

func TestSnapshotIndex_DeterministicKey(t *testing.T) {
	idx := NewInMemorySnapshotIndex()
	req := shared.SnapshotManifestRequest{
		WorkspaceID: "ws-1",
		Files: []shared.SnapshotFile{
			{Path: "b.go", Hash: "h2"},
			{Path: "a.go", Hash: "h1"},
		},
	}
	a, _ := idx.Register(context.Background(), req)
	b, _ := idx.Register(context.Background(), req)
	if a.SnapshotKey != b.SnapshotKey {
		t.Errorf("keys differ between identical manifests: %s vs %s", a.SnapshotKey, b.SnapshotKey)
	}
}

func TestSnapshotIndex_OrderIndependent(t *testing.T) {
	idx := NewInMemorySnapshotIndex()
	a, _ := idx.Register(context.Background(), shared.SnapshotManifestRequest{
		WorkspaceID: "ws", Files: []shared.SnapshotFile{
			{Path: "a.go", Hash: "h1"}, {Path: "b.go", Hash: "h2"},
		},
	})
	b, _ := idx.Register(context.Background(), shared.SnapshotManifestRequest{
		WorkspaceID: "ws", Files: []shared.SnapshotFile{
			{Path: "b.go", Hash: "h2"}, {Path: "a.go", Hash: "h1"},
		},
	})
	if a.SnapshotKey != b.SnapshotKey {
		t.Errorf("file order should not affect key")
	}
}

func TestSnapshotIndex_UploadContentReducesMissing(t *testing.T) {
	idx := NewInMemorySnapshotIndex()
	if err := idx.UploadContent(context.Background(), "h1", []byte("hello")); err != nil {
		t.Fatalf("upload failed: %v", err)
	}
	resp, _ := idx.Register(context.Background(), shared.SnapshotManifestRequest{
		WorkspaceID: "ws",
		Files: []shared.SnapshotFile{
			{Path: "a.go", Hash: "h1"},
			{Path: "b.go", Hash: "h2"},
		},
	})
	if len(resp.MissingFiles) != 1 || resp.MissingFiles[0] != "h2" {
		t.Errorf("expected only h2 missing, got %v", resp.MissingFiles)
	}
}

func TestSnapshotIndex_GetContentRoundTrips(t *testing.T) {
	idx := NewInMemorySnapshotIndex()
	want := []byte("package main\nfunc main() {}")
	if err := idx.UploadContent(context.Background(), "h1", want); err != nil {
		t.Fatalf("upload failed: %v", err)
	}
	got, ok := idx.GetContent(context.Background(), "h1")
	if !ok {
		t.Fatalf("expected content for h1")
	}
	if !bytes.Equal(want, got) {
		t.Errorf("round-trip mismatch")
	}
}

func TestSnapshotIndex_RejectsEmptyManifest(t *testing.T) {
	idx := NewInMemorySnapshotIndex()
	_, err := idx.Register(context.Background(), shared.SnapshotManifestRequest{
		WorkspaceID: "ws", Files: []shared.SnapshotFile{},
	})
	if !errors.Is(err, ErrEmptyManifest) {
		t.Fatalf("expected ErrEmptyManifest, got %v", err)
	}
}

func TestSnapshotIndex_RejectsEmptyContent(t *testing.T) {
	idx := NewInMemorySnapshotIndex()
	if err := idx.UploadContent(context.Background(), "h", []byte{}); !errors.Is(err, ErrEmptyContent) {
		t.Fatalf("expected ErrEmptyContent, got %v", err)
	}
	if err := idx.UploadContent(context.Background(), "", []byte("x")); !errors.Is(err, ErrEmptyHash) {
		t.Fatalf("expected ErrEmptyHash, got %v", err)
	}
}

func TestSnapshotIndex_RejectsOversize(t *testing.T) {
	idx := NewInMemorySnapshotIndex()
	big := make([]byte, MaxFileBytes+1)
	if err := idx.UploadContent(context.Background(), "h", big); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("expected ErrTooLarge, got %v", err)
	}
}

func TestServer_Snapshot_HappyPath(t *testing.T) {
	srv := NewServer(&StubBuilder{})
	body := `{"workspaceId":"ws-1","files":[{"path":"main.go","sizeBytes":12,"hash":"abc"}]}`
	req := httptest.NewRequest(http.MethodPost, "/v1/snapshots", strings.NewReader(body))
	w := httptest.NewRecorder()

	srv.Routes().ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}
	var resp shared.SnapshotManifestResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode failed: %v", err)
	}
	if resp.SnapshotKey == "" {
		t.Errorf("expected non-empty key")
	}
}

func TestServer_Snapshot_RejectsEmpty(t *testing.T) {
	srv := NewServer(&StubBuilder{})
	body := `{"workspaceId":"ws-1","files":[]}`
	req := httptest.NewRequest(http.MethodPost, "/v1/snapshots", strings.NewReader(body))
	w := httptest.NewRecorder()

	srv.Routes().ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestServer_UploadContent_HappyPath(t *testing.T) {
	srv := NewServer(&StubBuilder{})
	req := httptest.NewRequest(
		http.MethodPut,
		"/v1/snapshots/content/h1",
		strings.NewReader("package main"),
	)
	w := httptest.NewRecorder()

	srv.Routes().ServeHTTP(w, req)
	if w.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d (body=%s)", w.Code, w.Body.String())
	}
	if !srv.Snapshots.HasContent(context.Background(), "h1") {
		t.Errorf("expected content stored after upload")
	}
}

func TestServer_UploadContent_RejectsOversize(t *testing.T) {
	srv := NewServer(&StubBuilder{})
	big := strings.Repeat("a", MaxFileBytes+1)
	req := httptest.NewRequest(http.MethodPut, "/v1/snapshots/content/h", strings.NewReader(big))
	w := httptest.NewRecorder()

	srv.Routes().ServeHTTP(w, req)
	if w.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("expected 413, got %d", w.Code)
	}
}
