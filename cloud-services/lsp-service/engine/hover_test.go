package engine

import (
	"strings"
	"testing"
)

// posOf returns the 0-based (line, character) of the first occurrence of
// substr in text, pointing at its first byte. Handy for aiming hover at a
// specific identifier without hand-counting columns.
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

func TestRealHover_LocalVariableShowsType(t *testing.T) {
	src := "package main\nfunc main() {\n\tcount := 41\n\tcount++\n\t_ = count\n}\n"
	// Hover the use on the `count++` line (a Use, not the Def).
	line, col := posOf(t, src, "count++")
	contents, rng, ok := RealHover(src, line, col)
	if !ok {
		t.Fatalf("expected a hover hit on a local variable")
	}
	if !strings.Contains(contents, "var count int") {
		t.Errorf("expected 'var count int' in hover, got:\n%s", contents)
	}
	if rng == nil {
		t.Errorf("expected a hover range")
	}
}

func TestRealHover_StdlibFuncShowsSignature(t *testing.T) {
	src := "package main\nimport \"fmt\"\nfunc main() { fmt.Println(\"hi\") }\n"
	line, col := posOf(t, src, "Println")
	contents, _, ok := RealHover(src, line, col)
	if !ok {
		t.Fatalf("expected a hover hit on fmt.Println")
	}
	if !strings.Contains(contents, "func fmt.Println") {
		t.Errorf("expected fmt.Println signature, got:\n%s", contents)
	}
}

func TestRealHover_DocCommentIncluded(t *testing.T) {
	src := "package main\n\n// Greet says hello to name.\nfunc Greet(name string) string { return \"hi \" + name }\n\nfunc main() { _ = Greet(\"x\") }\n"
	// Hover the call site.
	line, col := posOf(t, src, "Greet(\"x\")")
	contents, _, ok := RealHover(src, line, col)
	if !ok {
		t.Fatalf("expected a hover hit on Greet call")
	}
	if !strings.Contains(contents, "Greet(name string) string") {
		t.Errorf("expected Greet signature, got:\n%s", contents)
	}
	if !strings.Contains(contents, "Greet says hello to name.") {
		t.Errorf("expected doc comment in hover, got:\n%s", contents)
	}
}

func TestRealHover_OnWhitespaceMisses(t *testing.T) {
	src := "package main\n\nfunc main() {}\n"
	// Column 0 of the blank line 1 — no identifier there.
	if _, _, ok := RealHover(src, 1, 0); ok {
		t.Errorf("expected no hover on a blank line")
	}
}

func TestRealHover_OnKeywordMissesSoCannedCanHandle(t *testing.T) {
	src := "package main\nfunc main() {}\n"
	// `func` is a keyword, not an identifier → RealHover must miss so the
	// canned fallback in handleHover can serve it.
	line, col := posOf(t, src, "func")
	if _, _, ok := RealHover(src, line, col); ok {
		t.Errorf("expected RealHover to miss on the `func` keyword")
	}
}

func TestRealHover_SyntaxErrorFileMisses(t *testing.T) {
	src := "package main\nfunc main( {\n"
	if _, _, ok := RealHover(src, 1, 5); ok {
		t.Errorf("expected RealHover to skip a file that does not parse")
	}
}

func TestIndexFromLineCol(t *testing.T) {
	text := "ab\ncde\nf"
	cases := []struct {
		line, col, want int
	}{
		{0, 0, 0},
		{0, 2, 2},  // end of line 0 (the '\n' position is allowed as col==len)
		{1, 0, 3},  // 'c'
		{1, 2, 5},  // 'e'
		{2, 0, 7},  // 'f'
		{1, 9, -1}, // col past line length
		{5, 0, -1}, // line past end
	}
	for _, c := range cases {
		if got := indexFromLineCol(text, c.line, c.col); got != c.want {
			t.Errorf("indexFromLineCol(line=%d,col=%d)=%d, want %d", c.line, c.col, got, c.want)
		}
	}
}
