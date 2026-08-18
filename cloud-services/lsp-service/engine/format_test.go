package engine

import (
	"strings"
	"testing"
)

func TestFormatDocument_ReindentsAndReturnsEdit(t *testing.T) {
	// Badly-spaced but syntactically valid Go.
	src := "package main\nfunc main(){\nx:=1\n_ = x}\n"
	edits, ok := FormatDocument(src)
	if !ok {
		t.Fatalf("expected formatting to succeed on valid source")
	}
	if len(edits) != 1 {
		t.Fatalf("expected a single whole-document edit, got %d", len(edits))
	}
	newText, _ := edits[0]["newText"].(string)
	if !strings.Contains(newText, "\tx := 1") {
		t.Errorf("expected gofmt to indent and space `x := 1`, got:\n%s", newText)
	}
	// The edit must span from the document start.
	rng := edits[0]["range"].(map[string]any)
	start := rng["start"].(map[string]any)
	if start["line"] != 0 || start["character"] != 0 {
		t.Errorf("expected edit to start at (0,0), got %v", start)
	}
}

func TestFormatDocument_AlreadyCanonicalNoEdit(t *testing.T) {
	// Output of gofmt — formatting it again must be a no-op.
	src := "package main\n\nfunc main() {\n\tx := 1\n\t_ = x\n}\n"
	edits, ok := FormatDocument(src)
	if !ok {
		t.Fatalf("expected formatting to succeed on canonical source")
	}
	if len(edits) != 0 {
		t.Errorf("expected no edits for already-canonical source, got %d", len(edits))
	}
}

func TestFormatDocument_SyntaxErrorMisses(t *testing.T) {
	src := "package main\nfunc main( {\n"
	if _, ok := FormatDocument(src); ok {
		t.Errorf("expected formatting to fail (ok=false) on a file that does not parse")
	}
}

func TestWholeDocumentRange_EndPosition(t *testing.T) {
	// Three lines; last line "f" has length 1. End should be (2,1).
	rng := wholeDocumentRange("ab\ncde\nf")
	end := rng["end"].(map[string]any)
	if end["line"] != 2 || end["character"] != 1 {
		t.Errorf("expected end (2,1), got %v", end)
	}
}
