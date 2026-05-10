package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/codex/cloud/shared"
)

type Server struct {
	Builder   Builder
	Snapshots SnapshotIndex
	Timeout   time.Duration
}

func NewServer(b Builder) *Server {
	return &Server{
		Builder:   b,
		Snapshots: NewInMemorySnapshotIndex(),
		Timeout:   5 * time.Minute,
	}
}

func (s *Server) Routes() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/build", s.handleBuild)
	mux.HandleFunc("POST /v1/snapshots", s.handleSnapshot)
	mux.HandleFunc("PUT /v1/snapshots/content/{hash}", s.handleUploadContent)
	mux.HandleFunc("GET /healthz", s.handleHealth)
	return mux
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("content-type", "application/json")
	_, _ = w.Write([]byte(`{"status":"ok"}`))
}

func (s *Server) handleSnapshot(w http.ResponseWriter, r *http.Request) {
	var req shared.SnapshotManifestRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "bad_json", err.Error())
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	resp, err := s.Snapshots.Register(ctx, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrEmptyManifest):
			writeError(w, http.StatusBadRequest, "empty_manifest", err.Error())
		default:
			writeError(w, http.StatusInternalServerError, "snapshot_failed", err.Error())
		}
		return
	}
	w.Header().Set("content-type", "application/json")
	_ = json.NewEncoder(w).Encode(resp)
}

func (s *Server) handleUploadContent(w http.ResponseWriter, r *http.Request) {
	hash := r.PathValue("hash")
	if hash == "" {
		writeError(w, http.StatusBadRequest, "missing_hash", "hash path segment required")
		return
	}
	// Pre-cap to avoid pulling huge bodies into memory.
	r.Body = http.MaxBytesReader(w, r.Body, MaxFileBytes+1)
	body, err := io.ReadAll(r.Body)
	if err != nil {
		// MaxBytesReader uses errors that contain "request body too large".
		if strings.Contains(err.Error(), "too large") {
			writeError(w, http.StatusRequestEntityTooLarge, "too_large", err.Error())
		} else {
			writeError(w, http.StatusBadRequest, "read_failed", err.Error())
		}
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 60*time.Second)
	defer cancel()
	if err := s.Snapshots.UploadContent(ctx, hash, body); err != nil {
		switch {
		case errors.Is(err, ErrEmptyHash):
			writeError(w, http.StatusBadRequest, "missing_hash", err.Error())
		case errors.Is(err, ErrEmptyContent):
			writeError(w, http.StatusBadRequest, "empty_content", err.Error())
		case errors.Is(err, ErrTooLarge):
			writeError(w, http.StatusRequestEntityTooLarge, "too_large", err.Error())
		default:
			writeError(w, http.StatusInternalServerError, "upload_failed", err.Error())
		}
		return
	}
	w.Header().Set("content-type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"hash":      hash,
		"sizeBytes": len(body),
	})
}

func (s *Server) handleBuild(w http.ResponseWriter, r *http.Request) {
	var req shared.BuildRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "bad_json", err.Error())
		return
	}
	if req.WorkspaceID == "" {
		writeError(w, http.StatusBadRequest, "missing_workspace", "workspaceId is required")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), s.Timeout)
	defer cancel()

	resp, err := s.Builder.Run(ctx, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrUnknownCommand):
			writeError(w, http.StatusBadRequest, "unknown_command", err.Error())
		case errors.Is(err, ErrEmptySnapshot):
			writeError(w, http.StatusBadRequest, "missing_snapshot", err.Error())
		default:
			writeError(w, http.StatusInternalServerError, "build_failed", err.Error())
		}
		return
	}

	w.Header().Set("content-type", "application/json")
	_ = json.NewEncoder(w).Encode(resp)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("content-type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(shared.ErrorBody{Code: code, Message: message})
}
