package main

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
)

// posOf returns the 0-based (line, character) of the first occurrence of
// substr in text. The engine package has its own copy; the server-side
// dispatch tests need one too.
func posOf(t *testing.T, text, substr string) (int, int) {
	t.Helper()
	idx := strings.Index(text, substr)
	if idx < 0 {
		t.Fatalf("substr %q not found in text", substr)
	}
	line := strings.Count(text[:idx], "\n")
	col := idx - (strings.LastIndex(text[:idx], "\n") + 1)
	return line, col
}

// openOnSession opens a document on a fresh session and returns the session.
func openOnSession(t *testing.T, uri, src string) *SessionState {
	t.Helper()
	s := newSession()
	openParams, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{
			"uri": uri, "languageId": "go", "version": 1, "text": src,
		},
	})
	if _, _, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", Method: "textDocument/didOpen", Params: openParams,
	}); err != nil {
		t.Fatalf("didOpen failed: %v", err)
	}
	return s
}

// These exercise the full server wiring: handler → engine → JSON response.
// The pure engine logic is unit-tested in the engine package; here we assert
// the dispatch layer forwards the right params and shapes the LSP reply.

func TestDispatch_HoverReturnsRealType(t *testing.T) {
	src := "package main\nfunc main() {\n\ttotal := 7\n\t_ = total\n}\n"
	s := openOnSession(t, "codex://ws/main.go", src)
	line, col := posOf(t, src, "total :=")
	hoverParams, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{"uri": "codex://ws/main.go"},
		"position":     map[string]any{"line": line, "character": col},
	})
	resp, _, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", ID: num(7), Method: "textDocument/hover", Params: hoverParams,
	})
	if err != nil {
		t.Fatalf("dispatch hover failed: %v", err)
	}
	if !strings.Contains(string(resp), "var total int") {
		t.Errorf("expected real 'var total int' hover end-to-end, got %s", resp)
	}
}

func TestDispatch_CompletionReturnsRealItems(t *testing.T) {
	src := "package main\nimport \"strings\"\nfunc main() {\n\tstrings.To\n}\n"
	s := openOnSession(t, "codex://ws/main.go", src)
	line, col := posOf(t, src, "strings.To")
	col += len("strings.To")
	complParams, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{"uri": "codex://ws/main.go"},
		"position":     map[string]any{"line": line, "character": col},
	})
	resp, _, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", ID: num(9), Method: "textDocument/completion", Params: complParams,
	})
	if err != nil {
		t.Fatalf("dispatch completion failed: %v", err)
	}
	var parsed struct {
		Result struct {
			IsIncomplete bool             `json:"isIncomplete"`
			Items        []map[string]any `json:"items"`
		} `json:"result"`
	}
	if err := json.Unmarshal(resp, &parsed); err != nil {
		t.Fatalf("bad completion response: %v\n%s", err, resp)
	}
	if !parsed.Result.IsIncomplete {
		t.Errorf("expected isIncomplete=true for real position-aware completion")
	}
	found := false
	for _, it := range parsed.Result.Items {
		if it["label"] == "ToUpper" {
			found = true
		}
	}
	if !found {
		t.Errorf("expected strings.ToUpper end-to-end, got %v", parsed.Result.Items)
	}
}

func TestDispatch_DefinitionReturnsLocation(t *testing.T) {
	src := "package main\nfunc main() {\n\tname := \"x\"\n\t_ = name\n}\n"
	s := openOnSession(t, "codex://ws/main.go", src)
	useLine, useCol := posOf(t, src, "name\n")
	defParams, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{"uri": "codex://ws/main.go"},
		"position":     map[string]any{"line": useLine, "character": useCol},
	})
	resp, _, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", ID: num(11), Method: "textDocument/definition", Params: defParams,
	})
	if err != nil {
		t.Fatalf("dispatch definition failed: %v", err)
	}
	var parsed struct {
		Result struct {
			URI   string `json:"uri"`
			Range struct {
				Start struct{ Line, Character int } `json:"start"`
			} `json:"range"`
		} `json:"result"`
	}
	if err := json.Unmarshal(resp, &parsed); err != nil {
		t.Fatalf("bad definition response: %v\n%s", err, resp)
	}
	if parsed.Result.URI != "codex://ws/main.go" {
		t.Errorf("expected same-document uri end-to-end, got %q", parsed.Result.URI)
	}
	declLine, declCol := posOf(t, src, "name :=")
	if parsed.Result.Range.Start.Line != declLine || parsed.Result.Range.Start.Character != declCol {
		t.Errorf("definition at (%d,%d), want decl (%d,%d)",
			parsed.Result.Range.Start.Line, parsed.Result.Range.Start.Character, declLine, declCol)
	}
}

func TestDispatch_InitializeAdvertisesDefinition(t *testing.T) {
	s := newSession()
	resp, _, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", ID: num(1), Method: "initialize", Params: json.RawMessage(`{}`),
	})
	if err != nil {
		t.Fatalf("initialize failed: %v", err)
	}
	var parsed struct {
		Result struct {
			Capabilities struct {
				DefinitionProvider         bool `json:"definitionProvider"`
				DocumentFormattingProvider bool `json:"documentFormattingProvider"`
			} `json:"capabilities"`
		} `json:"result"`
	}
	if err := json.Unmarshal(resp, &parsed); err != nil {
		t.Fatalf("bad initialize response: %v", err)
	}
	if !parsed.Result.Capabilities.DefinitionProvider {
		t.Errorf("expected definitionProvider=true in capabilities")
	}
	if !parsed.Result.Capabilities.DocumentFormattingProvider {
		t.Errorf("expected documentFormattingProvider=true in capabilities")
	}
}

func TestDispatch_FormattingReturnsEdit(t *testing.T) {
	src := "package main\nfunc main(){\nx:=1\n_ = x}\n"
	s := openOnSession(t, "codex://ws/main.go", src)
	fmtParams, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{"uri": "codex://ws/main.go"},
		"options":      map[string]any{"tabSize": 4, "insertSpaces": false},
	})
	resp, _, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", ID: num(13), Method: "textDocument/formatting", Params: fmtParams,
	})
	if err != nil {
		t.Fatalf("dispatch formatting failed: %v", err)
	}
	var parsed struct {
		Result []struct {
			NewText string `json:"newText"`
		} `json:"result"`
	}
	if err := json.Unmarshal(resp, &parsed); err != nil {
		t.Fatalf("bad formatting response: %v\n%s", err, resp)
	}
	if len(parsed.Result) != 1 {
		t.Fatalf("expected one edit end-to-end, got %d", len(parsed.Result))
	}
	if !strings.Contains(parsed.Result[0].NewText, "\tx := 1") {
		t.Errorf("expected canonical `x := 1` end-to-end, got:\n%s", parsed.Result[0].NewText)
	}
}

func TestDispatch_FormattingUnknownDocReturnsEmpty(t *testing.T) {
	s := newSession()
	fmtParams, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{"uri": "codex://ws/missing.go"},
	})
	resp, _, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", ID: num(14), Method: "textDocument/formatting", Params: fmtParams,
	})
	if err != nil {
		t.Fatalf("dispatch formatting failed: %v", err)
	}
	var parsed struct {
		Result []json.RawMessage `json:"result"`
	}
	if err := json.Unmarshal(resp, &parsed); err != nil {
		t.Fatalf("bad response: %v\n%s", err, resp)
	}
	if len(parsed.Result) != 0 {
		t.Errorf("expected empty edit list for unknown doc, got %d", len(parsed.Result))
	}
}

func TestDispatch_DidOpenReportsSyntaxErrorEndToEnd(t *testing.T) {
	s := newSession()
	params, _ := json.Marshal(map[string]any{
		"textDocument": map[string]any{
			"uri": "codex://workspace/ws-1/broken.go", "languageId": "go", "version": 1,
			"text": "package main\nfunc main( {\n}\n",
		},
	})
	_, pushes, err := s.dispatch(context.Background(), rpcMessage{
		JSONRPC: "2.0", Method: "textDocument/didOpen", Params: params,
	})
	if err != nil {
		t.Fatalf("dispatch failed: %v", err)
	}
	if len(pushes) != 1 {
		t.Fatalf("expected 1 diagnostics push, got %d", len(pushes))
	}
	// The end-to-end path round-trips through JSON, so a Go syntax Error
	// diagnostic (source codex-go, severity 1) must be present.
	if !strings.Contains(string(pushes[0]), `"source":"codex-go"`) ||
		!strings.Contains(string(pushes[0]), `"severity":1`) {
		t.Fatalf("expected a Go syntax error diagnostic end-to-end, got %s", pushes[0])
	}
}
