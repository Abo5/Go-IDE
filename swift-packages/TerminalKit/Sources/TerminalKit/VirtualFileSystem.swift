import Foundation

public struct VFSEntry: Equatable, Sendable {
    public let name: String
    public let isDirectory: Bool
    public let sizeBytes: Int64

    public init(name: String, isDirectory: Bool, sizeBytes: Int64) {
        self.name = name
        self.isDirectory = isDirectory
        self.sizeBytes = sizeBytes
    }
}

public enum VFSError: Error, Equatable, Sendable, LocalizedError {
    case notFound(String)
    case notADirectory(String)
    case isADirectory(String)
    case alreadyExists(String)
    case escapesRoot(String)

    public var errorDescription: String? {
        switch self {
        case .notFound(let p):       return "Not found: \(p)"
        case .notADirectory(let p):  return "Not a directory: \(p)"
        case .isADirectory(let p):   return "Is a directory: \(p)"
        case .alreadyExists(let p):  return "Already exists: \(p)"
        case .escapesRoot(let p):    return "Path escapes the workspace root: \(p)"
        }
    }
}

/// Filesystem abstraction for the terminal. Production wiring uses a
/// `WorkspaceVFS` backed by `FileManager` against a workspace root. Tests
/// use `InMemoryVFS`.
///
/// All paths are *virtual* — relative to the workspace root, slash-separated,
/// with no `..` allowed. The implementation must reject any escape attempts.
public protocol VirtualFileSystem: Sendable {
    func list(at path: String) async throws -> [VFSEntry]
    func read(at path: String) async throws -> Data
    func write(_ data: Data, to path: String, append: Bool) async throws
    func createDirectory(at path: String) async throws
    func remove(at path: String) async throws
    func exists(at path: String) async -> Bool
    func isDirectory(at path: String) async -> Bool
}

/// Normalizes a virtual path:
///   - splits on `/`
///   - drops empty segments and `.`
///   - rejects any `..` segment as an escape attempt
///   - returns canonical form, e.g. `"foo/bar.txt"` (no leading slash)
public func normalizeVirtualPath(_ raw: String) throws -> String {
    var parts: [String] = []
    for segment in raw.split(separator: "/", omittingEmptySubsequences: true) {
        if segment == "." { continue }
        if segment == ".." {
            throw VFSError.escapesRoot(raw)
        }
        parts.append(String(segment))
    }
    return parts.joined(separator: "/")
}

public actor InMemoryVFS: VirtualFileSystem {
    private enum Node: Sendable {
        case file(Data)
        case directory
    }

    private var nodes: [String: Node] = ["": .directory]

    public init() {}

    public init(seed: [String: Data]) {
        nodes = ["": .directory]
        for (path, data) in seed {
            let canon = (try? normalizeVirtualPath(path)) ?? path
            ensureParents(of: canon)
            nodes[canon] = .file(data)
        }
    }

    private func ensureParents(of path: String) {
        let parts = path.split(separator: "/", omittingEmptySubsequences: true).map(String.init)
        var prefix = ""
        for part in parts.dropLast() {
            prefix = prefix.isEmpty ? part : prefix + "/" + part
            if nodes[prefix] == nil {
                nodes[prefix] = .directory
            }
        }
    }

    public func list(at path: String) async throws -> [VFSEntry] {
        let canon = try normalizeVirtualPath(path)
        guard let node = nodes[canon] else {
            throw VFSError.notFound(path)
        }
        guard case .directory = node else {
            throw VFSError.notADirectory(path)
        }
        let prefix = canon.isEmpty ? "" : canon + "/"
        var entries: [VFSEntry] = []
        for (key, value) in nodes where key != canon && key.hasPrefix(prefix) {
            let relative = String(key.dropFirst(prefix.count))
            // Direct children only (no nested).
            if relative.contains("/") { continue }
            switch value {
            case .file(let d):
                entries.append(VFSEntry(name: relative, isDirectory: false, sizeBytes: Int64(d.count)))
            case .directory:
                entries.append(VFSEntry(name: relative, isDirectory: true, sizeBytes: 0))
            }
        }
        return entries.sorted { $0.name < $1.name }
    }

    public func read(at path: String) async throws -> Data {
        let canon = try normalizeVirtualPath(path)
        guard let node = nodes[canon] else { throw VFSError.notFound(path) }
        guard case .file(let data) = node else { throw VFSError.isADirectory(path) }
        return data
    }

    public func write(_ data: Data, to path: String, append: Bool) async throws {
        let canon = try normalizeVirtualPath(path)
        if canon.isEmpty {
            throw VFSError.isADirectory(path)
        }
        if case .directory = nodes[canon] {
            throw VFSError.isADirectory(path)
        }
        ensureParents(of: canon)
        if append, case .file(let existing) = nodes[canon] {
            nodes[canon] = .file(existing + data)
        } else {
            nodes[canon] = .file(data)
        }
    }

    public func createDirectory(at path: String) async throws {
        let canon = try normalizeVirtualPath(path)
        if canon.isEmpty { return }
        if let existing = nodes[canon] {
            switch existing {
            case .directory: return
            case .file: throw VFSError.alreadyExists(path)
            }
        }
        ensureParents(of: canon)
        nodes[canon] = .directory
    }

    public func remove(at path: String) async throws {
        let canon = try normalizeVirtualPath(path)
        guard nodes[canon] != nil else { throw VFSError.notFound(path) }
        let prefix = canon.isEmpty ? "" : canon + "/"
        for key in nodes.keys where key == canon || key.hasPrefix(prefix) {
            nodes.removeValue(forKey: key)
        }
    }

    public func exists(at path: String) async -> Bool {
        guard let canon = try? normalizeVirtualPath(path) else { return false }
        return nodes[canon] != nil
    }

    public func isDirectory(at path: String) async -> Bool {
        guard let canon = try? normalizeVirtualPath(path),
              let node = nodes[canon] else { return false }
        if case .directory = node { return true }
        return false
    }
}
