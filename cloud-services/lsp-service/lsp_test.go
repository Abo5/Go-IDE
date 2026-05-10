package main

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
)

func num(n int) *json.Number {
	v := json.Number("0")
	if n > 0 {
		v = json.Number(jitoa(n))
	}
	return &v
}

func jitoa(n int) string {
	// Tiny helper to avoid importing strconv just for tests.
	if n == 0 {
		return "0"
	}
	digits := []byte{}
	for n > 0 {
		digits = append([]byte{byte('0' + n%10)}, digits...)
		n /= 10
	}
	return string(digits)
}

func TestDispatch_Initialize(t *testing.T) {
	s := newSession()
	id := num(1)
	resp, _, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", ID: id, Method: "initialize",
		Params: json.RawMessage(`{}`),
	})
	if err != nil {
		t.Fatalf("dispatch failed: %v", err)
	}
	if !strings.Contains(string(resp), "capabilities") {
		t.Fatalf("expected capabilities in response, got %s", resp)
	}
}

func TestDispatch_DidOpenPushesDiagnosticsForTODO(t *testing.T) {
	s := newSession()
	params, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{
			"uri":        "codex://workspace/ws-1/main.go",
			"languageId": "go",
			"version":    1,
			"text":       "package main\n// TODO: write\nfunc main() {}",
		},
	})
	_, pushes, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", Method: "textDocument/didOpen",
		Params: params,
	})
	if err != nil {
		t.Fatalf("dispatch failed: %v", err)
	}
	if len(pushes) != 1 {
		t.Fatalf("expected 1 push, got %d", len(pushes))
	}
	if !strings.Contains(string(pushes[0]), "TODO marker present") {
		t.Errorf("missing TODO diagnostic, got %s", pushes[0])
	}
}

func TestDispatch_DidOpenWithoutTODOEmitsEmptyDiagnostics(t *testing.T) {
	s := newSession()
	params, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{
			"uri":        "codex://workspace/ws-1/clean.go",
			"languageId": "go",
			"version":    1,
			"text":       "package main\nfunc main() {}",
		},
	})
	_, pushes, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", Method: "textDocument/didOpen",
		Params: params,
	})
	if err != nil {
		t.Fatalf("dispatch failed: %v", err)
	}
	if len(pushes) != 1 {
		t.Fatalf("expected 1 push, got %d", len(pushes))
	}
	// Empty diagnostics array still pushed — clients use it to clear stale state.
	if !strings.Contains(string(pushes[0]), `"diagnostics":[]`) {
		t.Errorf("expected empty diagnostics, got %s", pushes[0])
	}
}

func TestDispatch_Completion(t *testing.T) {
	s := newSession()
	id := num(2)
	params, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{"uri": "x"},
		"position":     map[string]any{"line": 0, "character": 0},
	})
	resp, _, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", ID: id, Method: "textDocument/completion",
		Params: params,
	})
	if err != nil {
		t.Fatalf("dispatch failed: %v", err)
	}
	if !strings.Contains(string(resp), "fmt.Println") {
		t.Errorf("expected canned completions, got %s", resp)
	}
}

func TestDispatch_UnknownMethod(t *testing.T) {
	s := newSession()
	id := num(3)
	resp, _, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", ID: id, Method: "textDocument/whatever",
	})
	if err != nil {
		t.Fatalf("dispatch failed: %v", err)
	}
	if !strings.Contains(string(resp), "method not found") {
		t.Errorf("expected method-not-found error, got %s", resp)
	}
}

func TestSessionState_TracksDocumentLifecycle(t *testing.T) {
	s := newSession()
	openParams, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{
			"uri": "u", "languageId": "go", "version": 1, "text": "foo",
		},
	})
	_, _, _ = s.dispatch(context.Background(), rpcMessage{
		Method: "textDocument/didOpen", Params: openParams,
	})
	if _, ok := s.docFor("u"); !ok {
		t.Fatalf("expected document tracked after didOpen")
	}

	changeParams, _ := json.Marshal(map[string]any{
		"textDocument":   map[string]any{"uri": "u", "version": 2},
		"contentChanges": []map[string]any{{"text": "bar"}},
	})
	_, _, _ = s.dispatch(context.Background(), rpcMessage{
		Method: "textDocument/didChange", Params: changeParams,
	})
	if d, _ := s.docFor("u"); d.text != "bar" {
		t.Errorf("expected text=bar, got %q", d.text)
	}

	closeParams, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{"uri": "u"},
	})
	_, _, _ = s.dispatch(context.Background(), rpcMessage{
		Method: "textDocument/didClose", Params: closeParams,
	})
	if _, ok := s.docFor("u"); ok {
		t.Errorf("expected document removed after didClose")
	}
}
