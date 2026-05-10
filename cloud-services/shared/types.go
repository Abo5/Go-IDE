// Package shared holds request/response types used across cloud services and
// (eventually) shared with the iOS client via codegen. Keep these stable; the
// iOS app pins JSON shapes.
package shared

// ResolveRequest asks the resolver to fetch metadata for a module + version.
type ResolveRequest struct {
	WorkspaceID string `json:"workspaceId"`
	Module      string `json:"module"`
	Version     string `json:"version"`
}

// ResolveResponse describes a resolved module.
type ResolveResponse struct {
	Module       string         `json:"module"`
	Version      string         `json:"version"`
	GoMod        string         `json:"goMod"`
	GoSum        string         `json:"goSum"`
	SizeBytes    int64          `json:"sizeBytes"`
	Dependencies []ModuleRef    `json:"dependencies"`
	Advisories   []Advisory     `json:"advisories"`
	ResolvedAt   int64          `json:"resolvedAt"`
}

// ModuleRef is a (module, version) pair.
type ModuleRef struct {
	Module  string `json:"module"`
	Version string `json:"version"`
}

// Advisory is a vulnerability or deprecation notice for a module.
type Advisory struct {
	ID          string `json:"id"`
	Severity    string `json:"severity"`
	Summary     string `json:"summary"`
	URL         string `json:"url"`
	FixedIn     string `json:"fixedIn,omitempty"`
}

// BuildRequest asks the build-service to compile/test a workspace snapshot.
type BuildRequest struct {
	WorkspaceID string   `json:"workspaceId"`
	SnapshotKey string   `json:"snapshotKey"`
	Command     string   `json:"command"` // "build" | "test" | "vet"
	Args        []string `json:"args,omitempty"`
}

// BuildResponse holds the streamed result.
type BuildResponse struct {
	ExitCode  int    `json:"exitCode"`
	Stdout    string `json:"stdout"`
	Stderr    string `json:"stderr"`
	DurationMs int64 `json:"durationMs"`
}

// ErrorBody is the standard error envelope.
type ErrorBody struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// SnapshotFile is one file's metadata in a workspace snapshot manifest.
type SnapshotFile struct {
	Path      string `json:"path"`
	SizeBytes int64  `json:"sizeBytes"`
	// Hash is a content fingerprint (e.g. sha256-base64). Used so the
	// server can request only changed bytes in a follow-up upload.
	Hash string `json:"hash"`
}

// SnapshotManifestRequest registers a workspace snapshot. The actual
// file bytes are uploaded separately (or in the same call as multipart
// once we wire that up). For now this is a "manifest only" pre-step that
// the build service indexes and references by SnapshotKey.
type SnapshotManifestRequest struct {
	WorkspaceID string         `json:"workspaceId"`
	Files       []SnapshotFile `json:"files"`
}

// SnapshotManifestResponse is what the server returns after indexing.
type SnapshotManifestResponse struct {
	SnapshotKey string `json:"snapshotKey"`
	// MissingFiles are the files (by hash) the server doesn't already
	// have content for. The client uploads these in a follow-up step
	// before requesting a build.
	MissingFiles []string `json:"missingFiles"`
	CreatedAt    int64    `json:"createdAt"`
}
