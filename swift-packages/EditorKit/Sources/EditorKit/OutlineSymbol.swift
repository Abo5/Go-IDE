import Foundation

public enum OutlineSymbolKind: String, Sendable {
    case package
    case function
    case method
    case typeStruct       // `type Foo struct`
    case typeInterface    // `type Foo interface`
    case typeAlias        // `type Foo = Bar`
    case constant         // top-level const
    case variable         // top-level var
}

public struct OutlineSymbol: Hashable, Sendable {
    public let name: String
    public let kind: OutlineSymbolKind
    public let range: OffsetRange
    /// Range of just the identifier (used for "select symbol name" UX).
    public let nameRange: OffsetRange
    public let receiver: String?

    public init(
        name: String,
        kind: OutlineSymbolKind,
        range: OffsetRange,
        nameRange: OffsetRange,
        receiver: String? = nil
    ) {
        self.name = name
        self.kind = kind
        self.range = range
        self.nameRange = nameRange
        self.receiver = receiver
    }
}
