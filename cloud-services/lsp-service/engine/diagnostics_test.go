package engine

import (
	"strings"
	"testing"
)

func TestComputeDiagnostics_CleanGoFileIsEmpty(t *testing.T) {
	diags := ComputeDiagnostics("codex://ws/main.go", "package main\n\nfunc main() {}\n")
	if len(diags) != 0 {
		t.Fatalf("expected no diagnostics for clean file, got %v", diags)
	}
}

func findDiag(diags []map[string]any, source string) (map[string]any, bool) {
	for _, d := range diags {
		if d["source"] == source {
			return d, true
		}
	}
	return nil, false
}

func TestComputeDiagnostics_UndefinedNameIsTypeError(t *testing.T) {
	// Parses fine, but `bogus` is undefined → a hard type error.
	diags := ComputeDiagnostics("codex://ws/main.go", "package main\nfunc main() { _ = bogus }\n")
	d, ok := findDiag(diags, sourceGoTypes)
	if !ok {
		t.Fatalf("expected a codex-go-types diagnostic, got %v", diags)
	}
	if d["severity"] != severityError {
		t.Errorf("expected Error severity, got %v", d["severity"])
	}
	if msg, _ := d["message"].(string); !strings.Contains(msg, "undefined") {
		t.Errorf("expected an 'undefined' message, got %q", msg)
	}
}

func TestComputeDiagnostics_TypeMismatchIsError(t *testing.T) {
	diags := ComputeDiagnostics("codex://ws/main.go", "package main\nfunc main() { var x int = \"hi\"; _ = x }\n")
	d, ok := findDiag(diags, sourceGoTypes)
	if !ok {
		t.Fatalf("expected a type-mismatch diagnostic, got %v", diags)
	}
	if d["severity"] != severityError {
		t.Errorf("expected Error severity, got %v", d["severity"])
	}
}

func TestComputeDiagnostics_UnusedImportIsSoftWarning(t *testing.T) {
	// Importing fmt without using it is a "soft" error → Warning severity.
	// (This test warms the shared source importer, hence the std-lib parse.)
	diags := ComputeDiagnostics("codex://ws/main.go", "package main\nimport \"fmt\"\nfunc main() {}\n")
	d, ok := findDiag(diags, sourceGoTypes)
	if !ok {
		t.Fatalf("expected an unused-import diagnostic, got %v", diags)
	}
	if d["severity"] != severityWarning {
		t.Errorf("expected Warning severity for soft error, got %v", d["severity"])
	}
	if msg, _ := d["message"].(string); !strings.Contains(msg, "not used") {
		t.Errorf("expected an 'imported and not used' message, got %q", msg)
	}
}

func TestComputeDiagnostics_ValidProgramWithStdlibIsClean(t *testing.T) {
	// Real use of fmt resolves through the source importer with no errors.
	diags := ComputeDiagnostics("codex://ws/main.go", "package main\nimport \"fmt\"\nfunc main() { fmt.Println(\"hi\") }\n")
	if len(diags) != 0 {
		t.Fatalf("expected a clean valid program, got %v", diags)
	}
}

func TestGoDiagnostics_SyntaxErrorSkipsTypeChecking(t *testing.T) {
	// A file that does not parse must yield ONLY syntax diagnostics — no
	// codex-go-types noise from checking a broken AST.
	diags := goDiagnostics("package main\nfunc main( {\n")
	if _, ok := findDiag(diags, sourceGoTypes); ok {
		t.Fatalf("type checking should be skipped on syntax error, got %v", diags)
	}
	if _, ok := findDiag(diags, sourceGo); !ok {
		t.Fatalf("expected syntax diagnostics, got %v", diags)
	}
}

func TestComputeDiagnostics_SyntaxErrorIsReported(t *testing.T) {
	// Missing closing brace — a genuine parse error.
	diags := ComputeDiagnostics("codex://ws/broken.go", "package main\n\nfunc main() {\n")
	if len(diags) == 0 {
		t.Fatalf("expected at least one syntax diagnostic, got none")
	}
	d := diags[0]
	if d["severity"] != severityError {
		t.Errorf("expected Error severity (%d), got %v", severityError, d["severity"])
	}
	if d["source"] != sourceGo {
		t.Errorf("expected source %q, got %v", sourceGo, d["source"])
	}
	if msg, _ := d["message"].(string); msg == "" {
		t.Errorf("expected a non-empty compiler message, got %v", d["message"])
	}
}

func TestComputeDiagnostics_SyntaxErrorPositionIsZeroBased(t *testing.T) {
	// `var := 1` is invalid (no name) — error sits on line index 1.
	diags := ComputeDiagnostics("codex://ws/bad.go", "package main\nvar := 1\n")
	if len(diags) == 0 {
		t.Fatalf("expected a diagnostic, got none")
	}
	rng, ok := diags[0]["range"].(map[string]any)
	if !ok {
		t.Fatalf("diagnostic has no range: %v", diags[0])
	}
	start := rng["start"].(map[string]any)
	if start["line"].(int) != 1 {
		t.Errorf("expected error on 0-based line 1, got %v", start["line"])
	}
}

func TestComputeDiagnostics_NonGoFileSkipsParser(t *testing.T) {
	// Same invalid-Go text, but a .txt URI: the parser must not run, so the
	// only diagnostics come from markers (none here).
	diags := ComputeDiagnostics("codex://ws/notes.txt", "this is not go code at all {{{")
	if len(diags) != 0 {
		t.Fatalf("expected parser skipped for non-go file, got %v", diags)
	}
}

func TestComputeDiagnostics_MarkersAlongsideSyntaxErrors(t *testing.T) {
	text := "package main\n// TODO: finish\n// FIXME later\nfunc main() {\n"
	diags := ComputeDiagnostics("codex://ws/main.go", text)

	var todo, fixme, syntax int
	for _, d := range diags {
		switch {
		case d["message"] == "TODO marker present":
			todo++
		case d["message"] == "FIXME marker present":
			fixme++
		case d["source"] == sourceGo:
			syntax++
		}
	}
	if todo != 1 {
		t.Errorf("expected 1 TODO marker, got %d", todo)
	}
	if fixme != 1 {
		t.Errorf("expected 1 FIXME marker, got %d", fixme)
	}
	if syntax == 0 {
		t.Errorf("expected the missing brace to still be reported, got 0 syntax diagnostics")
	}
}

func TestComputeDiagnostics_AllErrorsNotCappedAtTen(t *testing.T) {
	// Each `var = N` is a declaration missing its variable name → multiple
	// parse errors per line. Twelve of them produce well over the default
	// 10-error cap; goSyntaxDiagnostics passes parser.AllErrors, so they all
	// surface (this guards that we iterate the entire scanner.ErrorList rather
	// than reporting just the first).
	var b strings.Builder
	b.WriteString("package main\n")
	const n = 12
	for i := 0; i < n; i++ {
		b.WriteString("var = 1\n")
	}
	diags := goSyntaxDiagnostics(b.String())
	if len(diags) <= 10 {
		t.Fatalf("expected >10 diagnostics with AllErrors, got %d", len(diags))
	}
}

func TestLineColFromIndex(t *testing.T) {
	text := "abc\ndefg\nhij"
	cases := []struct {
		idx               int
		wantLine, wantCol int
	}{
		{0, 0, 0}, // 'a'
		{2, 0, 2}, // 'c'
		{4, 1, 0}, // 'd' (start of line 2)
		{7, 1, 3}, // 'g'
		{9, 2, 0}, // 'h'
	}
	for _, c := range cases {
		gotLine, gotCol := lineColFromIndex(text, c.idx)
		if gotLine != c.wantLine || gotCol != c.wantCol {
			t.Errorf("idx=%d: got (%d,%d), want (%d,%d)", c.idx, gotLine, gotCol, c.wantLine, c.wantCol)
		}
	}
}
