package engine

import (
	"testing"
)

// rangeStart pulls the 0-based (line, character) of a Location's range start.
func rangeStart(t *testing.T, loc map[string]any) (int, int) {
	t.Helper()
	rng, ok := loc["range"].(map[string]any)
	if !ok {
		t.Fatalf("location has no range: %v", loc)
	}
	start, ok := rng["start"].(map[string]any)
	if !ok {
		t.Fatalf("range has no start: %v", rng)
	}
	return start["line"].(int), start["character"].(int)
}

func TestRealDefinition_LocalVariable(t *testing.T) {
	src := "package main\nfunc main() {\n\tcount := 41\n\t_ = count\n}\n"
	// Jump from the use on line 3 to the declaration on line 2.
	useLine, useCol := posOf(t, src, "count\n")
	loc, ok := RealDefinition("codex://ws/main.go", src, useLine, useCol)
	if !ok {
		t.Fatalf("expected a definition for the local `count`")
	}
	if loc["uri"] != "codex://ws/main.go" {
		t.Errorf("expected same-document uri, got %v", loc["uri"])
	}
	declLine, declCol := posOf(t, src, "count :=")
	gotLine, gotChar := rangeStart(t, loc)
	if gotLine != declLine || gotChar != declCol {
		t.Errorf("definition at (%d,%d), want decl (%d,%d)", gotLine, gotChar, declLine, declCol)
	}
}

func TestRealDefinition_PackageLevelFunc(t *testing.T) {
	src := "package main\n\nfunc greet() string { return \"hi\" }\n\nfunc main() { _ = greet() }\n"
	useLine, useCol := posOf(t, src, "greet()")
	loc, ok := RealDefinition("codex://ws/main.go", src, useLine, useCol)
	if !ok {
		t.Fatalf("expected a definition for package-level func greet")
	}
	declLine, declCol := posOf(t, src, "greet() string")
	gotLine, gotChar := rangeStart(t, loc)
	if gotLine != declLine || gotChar != declCol {
		t.Errorf("definition at (%d,%d), want decl (%d,%d)", gotLine, gotChar, declLine, declCol)
	}
}

func TestRealDefinition_OnDeclarationItself(t *testing.T) {
	// Cursor already on the declaring ident → definition is itself.
	src := "package main\nfunc main() {\n\ttotal := 7\n\t_ = total\n}\n"
	declLine, declCol := posOf(t, src, "total :=")
	loc, ok := RealDefinition("codex://ws/main.go", src, declLine, declCol)
	if !ok {
		t.Fatalf("expected a definition when cursor is on the declaration")
	}
	gotLine, gotChar := rangeStart(t, loc)
	if gotLine != declLine || gotChar != declCol {
		t.Errorf("definition at (%d,%d), want self (%d,%d)", gotLine, gotChar, declLine, declCol)
	}
}

func TestRealDefinition_StdlibSymbolMisses(t *testing.T) {
	// fmt.Println resolves to a real object, but its source is in another file
	// the service never read → no in-document jump target.
	src := "package main\nimport \"fmt\"\nfunc main() { fmt.Println(\"hi\") }\n"
	line, col := posOf(t, src, "Println")
	if _, ok := RealDefinition("codex://ws/main.go", src, line, col); ok {
		t.Errorf("expected a miss for an stdlib symbol")
	}
}

func TestRealDefinition_OnWhitespaceMisses(t *testing.T) {
	src := "package main\n\nfunc main() {}\n"
	if _, ok := RealDefinition("codex://ws/main.go", src, 1, 0); ok {
		t.Errorf("expected no definition on a blank line")
	}
}

func TestRealDefinition_SyntaxErrorFileMisses(t *testing.T) {
	src := "package main\nfunc main( {\n"
	if _, ok := RealDefinition("codex://ws/main.go", src, 1, 5); ok {
		t.Errorf("expected RealDefinition to skip a file that does not parse")
	}
}
