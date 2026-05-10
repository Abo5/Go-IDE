package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"nhooyr.io/websocket"
)

type Server struct {
	// AcceptOptions can be customized in tests (e.g., relax origin checks).
	AcceptOptions *websocket.AcceptOptions
}

func NewServer() *Server {
	return &Server{
		AcceptOptions: &websocket.AcceptOptions{
			InsecureSkipVerify: true, // dev-only; production uses proper origin allow-list
			Subprotocols:       []string{"codex-lsp.v1"},
		},
	}
}

func (s *Server) Routes() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.handleHealth)
	mux.HandleFunc("/v1/lsp", s.handleLSP)
	return mux
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("content-type", "application/json")
	_, _ = w.Write([]byte(`{"status":"ok"}`))
}

func (s *Server) handleLSP(w http.ResponseWriter, r *http.Request) {
	c, err := websocket.Accept(w, r, s.AcceptOptions)
	if err != nil {
		http.Error(w, "websocket accept failed: "+err.Error(), http.StatusBadRequest)
		return
	}
	// Detach from request lifetime so an idle client doesn't block the server.
	defer c.CloseNow()

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Minute)
	defer cancel()

	session := newSession()
	if err := s.serve(ctx, c, session); err != nil {
		// Graceful close with reason.
		_ = c.Close(websocket.StatusInternalError, "internal error")
		return
	}
	_ = c.Close(websocket.StatusNormalClosure, "goodbye")
}

func (s *Server) serve(ctx context.Context, c *websocket.Conn, session *SessionState) error {
	for {
		_, raw, err := c.Read(ctx)
		if err != nil {
			if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
				return nil
			}
			// Client closing is normal — return without error.
			closeStatus := websocket.CloseStatus(err)
			if closeStatus == websocket.StatusNormalClosure ||
				closeStatus == websocket.StatusGoingAway {
				return nil
			}
			return err
		}

		var msg rpcMessage
		if err := json.Unmarshal(raw, &msg); err != nil {
			// Bad JSON — log and continue; LSP servers are tolerant.
			continue
		}

		response, pushes, err := session.dispatch(ctx, msg)
		if err != nil {
			if msg.ID != nil {
				if errMsg, mErr := newErrorResponse(msg.ID, -32603, err.Error()); mErr == nil {
					_ = c.Write(ctx, websocket.MessageText, errMsg)
				}
			}
			continue
		}
		if response != nil {
			if wErr := c.Write(ctx, websocket.MessageText, response); wErr != nil {
				return wErr
			}
		}
		for _, push := range pushes {
			if wErr := c.Write(ctx, websocket.MessageText, push); wErr != nil {
				return wErr
			}
		}
	}
}
