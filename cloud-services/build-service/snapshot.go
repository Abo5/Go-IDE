package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"sort"
	"sync"
	"time"

	"github.com/codex/cloud/shared"
)

// SnapshotIndex stores manifests + tracks which content hashes the server
// has bytes for. The skeleton uses an in-memory map; production wires
// this to S3 / blob storage with content-addressed keys.
type SnapshotIndex interface {
	Register(ctx context.Context, req shared.SnapshotManifestRequest) (shared.SnapshotManifestResponse, error)
	Get(ctx context.Context, key string) (shared.SnapshotManifestRequest, bool)
	UploadContent(ctx context.Context, hash string, content []byte) error
	HasContent(ctx context.Context, hash string) bool
	GetContent(ctx context.Context, hash string) ([]byte, bool)
}

var (
	ErrEmptyManifest = errors.New("manifest must contain at least one file")
	ErrEmptyHash     = errors.New("hash is required")
	ErrEmptyContent  = errors.New("content is required")
	ErrTooLarge      = errors.New("content exceeds size limit")
)

// MaxFileBytes is a per-file ceiling for uploads. Production raises this
// once the storage backend has resumable upload; the skeleton holds
// everything in memory so we cap to keep the dev box happy.
const MaxFileBytes = 8 * 1024 * 1024 // 8 MiB

type InMemorySnapshotIndex struct {
	mu        sync.Mutex
	manifests map[string]shared.SnapshotManifestRequest
	content   map[string][]byte
	now       func() time.Time
}

func NewInMemorySnapshotIndex() *InMemorySnapshotIndex {
	return &InMemorySnapshotIndex{
		manifests: map[string]shared.SnapshotManifestRequest{},
		content:   map[string][]byte{},
		now:       time.Now,
	}
}

func (s *InMemorySnapshotIndex) Register(
	_ context.Context,
	req shared.SnapshotManifestRequest,
) (shared.SnapshotManifestResponse, error) {
	if req.WorkspaceID == "" {
		return shared.SnapshotManifestResponse{}, fmt.Errorf("%w: workspaceId required", ErrEmptyManifest)
	}
	if len(req.Files) == 0 {
		return shared.SnapshotManifestResponse{}, ErrEmptyManifest
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	key := computeSnapshotKey(req)
	s.manifests[key] = req

	missing := []string{}
	for _, f := range req.Files {
		if _, ok := s.content[f.Hash]; !ok {
			missing = append(missing, f.Hash)
		}
	}
	sort.Strings(missing)

	return shared.SnapshotManifestResponse{
		SnapshotKey:  key,
		MissingFiles: missing,
		CreatedAt:    s.now().UnixMilli(),
	}, nil
}

func (s *InMemorySnapshotIndex) Get(
	_ context.Context,
	key string,
) (shared.SnapshotManifestRequest, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	req, ok := s.manifests[key]
	return req, ok
}

// UploadContent stores bytes for a hash. Idempotent: re-uploading the
// same hash is a no-op.
func (s *InMemorySnapshotIndex) UploadContent(_ context.Context, hash string, content []byte) error {
	if hash == "" {
		return ErrEmptyHash
	}
	if len(content) == 0 {
		return ErrEmptyContent
	}
	if len(content) > MaxFileBytes {
		return fmt.Errorf("%w: got %d bytes, max %d", ErrTooLarge, len(content), MaxFileBytes)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.content[hash]; !ok {
		// Make a defensive copy so callers can reuse their buffer.
		s.content[hash] = append([]byte(nil), content...)
	}
	return nil
}

func (s *InMemorySnapshotIndex) HasContent(_ context.Context, hash string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, ok := s.content[hash]
	return ok
}

func (s *InMemorySnapshotIndex) GetContent(_ context.Context, hash string) ([]byte, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	c, ok := s.content[hash]
	if !ok {
		return nil, false
	}
	out := make([]byte, len(c))
	copy(out, c)
	return out, true
}

// MarkUploaded is a backwards-compatible alias used by tests that pre-
// dated UploadContent. Equivalent to UploadContent with a 1-byte payload.
func (s *InMemorySnapshotIndex) MarkUploaded(hash string) {
	if hash == "" {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.content[hash]; !ok {
		s.content[hash] = []byte{0}
	}
}

// computeSnapshotKey produces a deterministic key from the manifest. We
// sort by path so order in the request doesn't change the key.
func computeSnapshotKey(req shared.SnapshotManifestRequest) string {
	files := append([]shared.SnapshotFile(nil), req.Files...)
	sort.Slice(files, func(i, j int) bool { return files[i].Path < files[j].Path })

	h := sha256.New()
	h.Write([]byte(req.WorkspaceID))
	h.Write([]byte{'|'})
	for _, f := range files {
		h.Write([]byte(f.Path))
		h.Write([]byte{':'})
		h.Write([]byte(f.Hash))
		h.Write([]byte{'\n'})
	}
	return "snap-" + hex.EncodeToString(h.Sum(nil))[:16]
}
