import Foundation

/// Reference to a staged file. Bytes live in App Group container; handlers
/// receive pointers, never raw bytes.
public struct FilePointer: Codable, Hashable, Sendable {
    public let id: String
    public let path: String
    public let mime: String
    public let sizeBytes: Int64
    public let displayName: String
    public let stagedAt: Date

    public init(id: String,
                path: String,
                mime: String,
                sizeBytes: Int64,
                displayName: String,
                stagedAt: Date) {
        self.id = id
        self.path = path
        self.mime = mime
        self.sizeBytes = sizeBytes
        self.displayName = displayName
        self.stagedAt = stagedAt
    }
}

/// Logical file types as referenced by manifests. Keep in sync with
/// `src/core/types/files.ts`.
public enum FileType: String, Codable, Sendable {
    case image       = "image"
    case imagePNG    = "image/png"
    case imageJPEG   = "image/jpeg"
    case imageHEIC   = "image/heic"
    case pdf         = "pdf"
    case filePDF     = "file/pdf"
    case docx        = "docx"
    case fileDOCX    = "file/docx"
    case xlsx        = "xlsx"
    case fileXLSX    = "file/xlsx"
    case text        = "text"
    case textPlain   = "text/plain"
    case url         = "url"
    case fileAny     = "file/any"

    public func accepts(mime: String) -> Bool {
        let lower = mime.lowercased()
        switch self {
        case .image:
            return ["image/png", "image/jpeg", "image/heic",
                    "image/heif", "image/webp"].contains(lower)
        case .imagePNG:    return lower == "image/png"
        case .imageJPEG:   return lower == "image/jpeg"
        case .imageHEIC:   return ["image/heic", "image/heif"].contains(lower)
        case .pdf, .filePDF: return lower == "application/pdf"
        case .docx, .fileDOCX:
            return lower == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        case .xlsx, .fileXLSX:
            return lower == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        case .text, .textPlain:
            return ["text/plain", "text/markdown"].contains(lower)
        case .url:
            return lower == "text/uri-list"
        case .fileAny:
            return true
        }
    }
}
