// Document formatting — runs the canonical Go formatter (gofmt) over the open
// document and returns the change as a single whole-document LSP TextEdit.
//
// This is the `go/format.Source` front-end the `gofmt` tool itself uses: it
// parses the file and re-prints it in canonical form (tabs, aligned struct
// fields, sorted nothing — just layout). It needs no type information, no
// importer, and no workspace, so it is the most robust LSP feature here and
// never depends on the file type-checking — only on it parsing.
//
// A file with syntax errors cannot be formatted (gofmt refuses), so we return
// ok=false and the handler replies with an empty edit list, leaving the
// buffer untouched — exactly what other LSP servers do.
package engine

import (
	"go/format"
	"strings"
)

// FormatDocument runs gofmt over text. When the result differs from the input
// it returns a single TextEdit replacing the whole document; when the file is
// already canonical it returns no edits (ok=true, nil edits) so the client
// does a no-op. ok=false means the source did not parse and cannot be
// formatted.
func FormatDocument(text string) (edits []map[string]any, ok bool) {
	out, err := format.Source([]byte(text))
	if err != nil {
		return nil, false
	}
	formatted := string(out)
	if formatted == text {
		// Already canonical — no edit needed.
		return nil, true
	}
	return []map[string]any{{
		"range":   wholeDocumentRange(text),
		"newText": formatted,
	}}, true
}

// wholeDocumentRange returns an LSP range covering the entire document, from
// (0,0) to the position just past the final character. The end is expressed in
// UTF-16-ish column terms as the byte length of the last line, which is
// adequate for the ASCII-dominant Go source the formatter emits and matches
// what the client expects for a full-buffer replace.
func wholeDocumentRange(text string) map[string]any {
	lastLine := strings.Count(text, "\n")
	lastNL := strings.LastIndexByte(text, '\n')
	lastCol := len(text) - (lastNL + 1)
	return lspRange(0, 0, lastLine, lastCol)
}
