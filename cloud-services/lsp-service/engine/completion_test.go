package engine

import (
	"testing"
)

// labels pulls the "label" field out of a completion item slice for easy
// assertions, and reports whether a given label is present.
func labels(items []map[string]any) map[string]bool {
	set := map[string]bool{}
	for _, it := range items {
		if l, ok := it["label"].(string); ok {
			set[l] = true
		}
	}
	return set
}

// itemNamed returns the first item with the given label, or nil.
func itemNamed(items []map[string]any, label string) map[string]any {
	for _, it := range items {
		if it["label"] == label {
			return it
		}
	}
	return nil
}

func TestRealCompletion_SelectorOnImportedPackage(t *testing.T) {
	// `fmt.Pr` — completion just after the partial `Pr`.
	src := "package main\nimport \"fmt\"\nfunc main() { fmt.Pr }\n"
	line, col := posOf(t, src, "Pr }")
	col += len("Pr") // cursor sits right after the partial
	items, ok := RealCompletion(src, line, col)
	if !ok {
		t.Fatalf("expected selector completion on fmt.Pr")
	}
	got := labels(items)
	for _, want := range []string{"Println", "Printf", "Print"} {
		if !got[want] {
			t.Errorf("expected fmt.%s in completion, got labels %v", want, keysOf(got))
		}
	}
	// Prefix is honoured: a non-Pr export must not appear.
	if got["Sprintf"] {
		t.Errorf("Sprintf does not match prefix 'Pr' but was offered")
	}
	// Detail carries the real signature.
	if it := itemNamed(items, "Println"); it == nil || it["detail"] == nil {
		t.Errorf("expected a detail/signature on Println, got %v", it)
	}
}

func TestRealCompletion_IncompletePackageSelectorParsesViaDummy(t *testing.T) {
	// `fmt.` alone does NOT parse — the dummy-ident splice must rescue it.
	src := "package main\nimport \"fmt\"\nfunc main() {\n\tfmt.\n}\n"
	line, col := posOf(t, src, "fmt.")
	col += len("fmt.") // cursor right after the dot
	items, ok := RealCompletion(src, line, col)
	if !ok {
		t.Fatalf("expected completion on incomplete `fmt.`")
	}
	if !labels(items)["Println"] {
		t.Errorf("expected Println among members of bare `fmt.`, got %v", keysOf(labels(items)))
	}
	// The dummy identifier must never leak into results.
	if labels(items)[dummyIdent] {
		t.Errorf("dummy identifier %q leaked into completion items", dummyIdent)
	}
}

func TestRealCompletion_SelectorOnStructValueListsFieldsAndMethods(t *testing.T) {
	src := "package main\n" +
		"type Point struct{ X, Y int }\n" +
		"func (p Point) Dist() int { return p.X + p.Y }\n" +
		"func main() {\n\tp := Point{}\n\tp.\n}\n"
	line, col := posOf(t, src, "p.\n")
	col += len("p.")
	items, ok := RealCompletion(src, line, col)
	if !ok {
		t.Fatalf("expected member completion on a struct value")
	}
	got := labels(items)
	for _, want := range []string{"X", "Y", "Dist"} {
		if !got[want] {
			t.Errorf("expected member %s on Point, got %v", want, keysOf(got))
		}
	}
	// Field vs method kinds are distinguished.
	if it := itemNamed(items, "X"); it == nil || it["kind"] != kindField {
		t.Errorf("expected X to be a field, got %v", it)
	}
	if it := itemNamed(items, "Dist"); it == nil || it["kind"] != kindMethod {
		t.Errorf("expected Dist to be a method, got %v", it)
	}
}

func TestRealCompletion_ScopeOffersLocalsAndKeywords(t *testing.T) {
	// Bare partial `re` at statement position: should see the local `result`
	// and the `return` keyword.
	src := "package main\nfunc main() {\n\tresult := 1\n\tre\n\t_ = result\n}\n"
	line, col := posOf(t, src, "re\n")
	col += len("re")
	items, ok := RealCompletion(src, line, col)
	if !ok {
		t.Fatalf("expected scope completion for partial `re`")
	}
	got := labels(items)
	if !got["result"] {
		t.Errorf("expected local `result` in scope completion, got %v", keysOf(got))
	}
	if !got["return"] {
		t.Errorf("expected keyword `return` in scope completion, got %v", keysOf(got))
	}
	// Prefix filtering: `func` does not start with `re`.
	if got["func"] {
		t.Errorf("keyword `func` does not match prefix `re` but was offered")
	}
}

func TestRealCompletion_DotAfterNonIdentMisses(t *testing.T) {
	// A dot not preceded by a plain identifier is out of scope → miss so the
	// canned fallback can answer.
	src := "package main\nfunc main() { _ = (1).\n}\n"
	line, col := posOf(t, src, ").")
	col += len(").")
	if _, ok := RealCompletion(src, line, col); ok {
		t.Errorf("expected a miss for a dot after `)`")
	}
}

func keysOf(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}
