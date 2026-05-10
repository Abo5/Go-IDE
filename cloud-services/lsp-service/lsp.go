// LSP server — minimal Go skeleton.
//
// IMPORTANT: this is a *stub*. It speaks LSP correctly enough that the
// Codex client (src/cloud/lspClient.ts) can integrate end-to-end and we
// can run integration tests, but it does NOT host gopls. Replacing this
// with real gopls hosting is the next major Phase 3 task.
//
// What it does:
//   - Acks `initialize` with empty server capabilities.
//   - Records `textDocument/didOpen` / `didChange` / `didClose` per session.
//   - Replies to `textDocument/completion` with canned Go keywords.
//   - Pushes a synthetic `publishDiagnostics` for documents containing the
//     literal token "TODO" (so integration tests have something to assert).
package main

import (
	"context"
	"encoding/json"
	"strings"
	"sync"
)

// SessionState tracks open documents within a single WebSocket connection.
type SessionState struct {
	mu        sync.Mutex
	open      map[string]openDoc
}

type openDoc struct {
	uri        string
	languageID string
	version    int
	text       string
}

func newSession() *SessionState {
	return &SessionState{open: map[string]openDoc{}}
}

func (s *SessionState) didOpen(d openDoc) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.open[d.uri] = d
}

func (s *SessionState) didChange(uri string, version int, text string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if existing, ok := s.open[uri]; ok {
		existing.version = version
		existing.text = text
		s.open[uri] = existing
	}
}

func (s *SessionState) didClose(uri string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.open, uri)
}

func (s *SessionState) docFor(uri string) (openDoc, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	d, ok := s.open[uri]
	return d, ok
}

// goCompletions is a deterministic canned list. Real gopls obviously
// produces context-aware results.
var goCompletions = []map[string]any{
	{"label": "package", "kind": 14},
	{"label": "import", "kind": 14},
	{"label": "func", "kind": 14},
	{"label": "fmt.Println", "kind": 3, "detail": "func(a ...any) (n int, err error)"},
	{"label": "fmt.Sprintf", "kind": 3, "detail": "func(format string, a ...any) string"},
	{"label": "make", "kind": 3},
	{"label": "len", "kind": 3},
	{"label": "append", "kind": 3},
}

// dispatch handles one request/notification. Returns the bytes to send back
// (empty for notifications), and an optional follow-up notification (e.g.,
// publishDiagnostics) the server pushes proactively.
func (s *SessionState) dispatch(
	_ context.Context,
	msg rpcMessage,
) (response []byte, pushes [][]byte, err error) {
	switch msg.Method {
	case "initialize":
		response, err = newResponse(msg.ID, map[string]any{
			"capabilities": map[string]any{
				"textDocumentSync":   1, // full sync
				"completionProvider": map[string]any{"resolveProvider": false},
				"hoverProvider":      true,
			},
			"serverInfo": map[string]any{
				"name":    "codex-lsp-stub",
				"version": "0.1.0",
			},
		})
		return
	case "initialized", "shutdown":
		// Acks; nothing to do.
		return nil, nil, nil
	case "textDocument/didOpen":
		var p struct {
			TextDocument struct {
				URI        string `json:"uri"`
				LanguageID string `json:"languageId"`
				Version    int    `json:"version"`
				Text       string `json:"text"`
			} `json:"textDocument"`
		}
		if err := json.Unmarshal(msg.Params, &p); err != nil {
			return nil, nil, err
		}
		s.didOpen(openDoc{
			uri:        p.TextDocument.URI,
			languageID: p.TextDocument.LanguageID,
			version:    p.TextDocument.Version,
			text:       p.TextDocument.Text,
		})
		if push := makeDiagnosticsPush(p.TextDocument.URI, p.TextDocument.Text); push != nil {
			pushes = append(pushes, push)
		}
		return nil, pushes, nil
	case "textDocument/didChange":
		var p struct {
			TextDocument struct {
				URI     string `json:"uri"`
				Version int    `json:"version"`
			} `json:"textDocument"`
			ContentChanges []struct {
				Text string `json:"text"`
			} `json:"contentChanges"`
		}
		if err := json.Unmarshal(msg.Params, &p); err != nil {
			return nil, nil, err
		}
		text := ""
		if len(p.ContentChanges) > 0 {
			text = p.ContentChanges[len(p.ContentChanges)-1].Text
		}
		s.didChange(p.TextDocument.URI, p.TextDocument.Version, text)
		if push := makeDiagnosticsPush(p.TextDocument.URI, text); push != nil {
			pushes = append(pushes, push)
		}
		return nil, pushes, nil
	case "textDocument/didClose":
		var p struct {
			TextDocument struct {
				URI string `json:"uri"`
			} `json:"textDocument"`
		}
		if err := json.Unmarshal(msg.Params, &p); err != nil {
			return nil, nil, err
		}
		s.didClose(p.TextDocument.URI)
		return nil, nil, nil
	case "textDocument/completion":
		response, err = newResponse(msg.ID, map[string]any{
			"isIncomplete": false,
			"items":        goCompletions,
		})
		return
	case "textDocument/hover":
		response, err = handleHover(msg.ID, msg.Params, s)
		return
	default:
		// Unknown method.
		if msg.ID != nil {
			response, err = newErrorResponse(msg.ID, -32601, "method not found: "+msg.Method)
			return
		}
		return nil, nil, nil
	}
}

// hoverDocs are canned descriptions for common Go identifiers. Real
// gopls fetches real godoc; this stub serves the common case so the
// integration test has something to assert on.
var hoverDocs = map[string]string{
	"package":     "Declares the package this file belongs to. Every Go file starts with a `package` clause.",
	"import":      "Imports another package. Use `import \"path/to/pkg\"` for a single import or a parenthesised group for multiple.",
	"func":        "Declares a function. Syntax: `func name(args) returns { ... }`.",
	"fmt.Println": "func Println(a ...any) (n int, err error) — formats using default formats and writes to standard output.",
	"fmt.Sprintf": "func Sprintf(format string, a ...any) string — formats according to a format specifier and returns the resulting string.",
	"make":        "make is a built-in for slices, maps, and channels: `make([]T, len)`, `make(map[K]V)`, `make(chan T)`.",
	"len":         "len returns the length of a string, array, slice, map, or channel.",
	"append":      "append appends elements to the end of a slice and returns the result.",
}

// wordAt returns the identifier-like token at (line, character) within
// text, or "" if the position is on whitespace / outside.
func wordAt(text string, line, character int) string {
	lines := strings.Split(text, "\n")
	if line < 0 || line >= len(lines) {
		return ""
	}
	row := lines[line]
	if character < 0 || character > len(row) {
		return ""
	}
	isIdent := func(b byte) bool {
		return (b >= 'a' && b <= 'z') ||
			(b >= 'A' && b <= 'Z') ||
			(b >= '0' && b <= '9') ||
			b == '_' || b == '.'
	}
	start := character
	for start > 0 && isIdent(row[start-1]) {
		start--
	}
	end := character
	for end < len(row) && isIdent(row[end]) {
		end++
	}
	if start == end {
		return ""
	}
	return row[start:end]
}

func handleHover(
	id *json.Number,
	rawParams json.RawMessage,
	s *SessionState,
) ([]byte, error) {
	var p struct {
		TextDocument struct {
			URI string `json:"uri"`
		} `json:"textDocument"`
		Position struct {
			Line      int `json:"line"`
			Character int `json:"character"`
		} `json:"position"`
	}
	if err := json.Unmarshal(rawParams, &p); err != nil {
		return newErrorResponse(id, -32602, "invalid params: "+err.Error())
	}
	doc, ok := s.docFor(p.TextDocument.URI)
	if !ok {
		return newResponse(id, nil)
	}
	word := wordAt(doc.text, p.Position.Line, p.Position.Character)
	if word == "" {
		return newResponse(id, nil)
	}
	doc_, ok := hoverDocs[word]
	if !ok {
		return newResponse(id, nil)
	}
	return newResponse(id, map[string]any{
		"contents": map[string]any{
			"kind":  "markdown",
			"value": "**" + word + "**\n\n" + doc_,
		},
	})
}

func makeDiagnosticsPush(uri, text string) []byte {
	idx := strings.Index(text, "TODO")
	diags := []map[string]any{}
	if idx >= 0 {
		// Compute line/character from idx.
		line := strings.Count(text[:idx], "\n")
		lineStart := strings.LastIndex(text[:idx], "\n") + 1
		col := idx - lineStart
		diags = append(diags, map[string]any{
			"range": map[string]any{
				"start": map[string]any{"line": line, "character": col},
				"end":   map[string]any{"line": line, "character": col + 4},
			},
			"severity": 3, // information
			"source":   "codex-stub",
			"message":  "TODO marker present",
		})
	}
	push, err := newNotification("textDocument/publishDiagnostics", map[string]any{
		"uri":         uri,
		"diagnostics": diags,
	})
	if err != nil {
		return nil
	}
	return push
}
