package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/codex/cloud/shared"
)

// Server wires the resolver to HTTP.
type Server struct {
	Resolver Resolver
	Timeout  time.Duration
}

func NewServer(r Resolver) *Server {
	return &Server{Resolver: r, Timeout: 15 * time.Second}
}

// Routes returns the HTTP mux for this service.
func (s *Server) Routes() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/modules/resolve", s.handleResolve)
	mux.HandleFunc("GET /healthz", s.handleHealth)
	return mux
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("content-type", "application/json")
	_, _ = w.Write([]byte(`{"status":"ok"}`))
}

func (s *Server) handleResolve(w http.ResponseWriter, r *http.Request) {
	var req shared.ResolveRequest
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

	resp, err := s.Resolver.Resolve(ctx, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrInvalidModule):
			writeError(w, http.StatusBadRequest, "invalid_module", err.Error())
		case errors.Is(err, ErrInvalidVersion):
			writeError(w, http.StatusBadRequest, "invalid_version", err.Error())
		default:
			writeError(w, http.StatusInternalServerError, "resolve_failed", err.Error())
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
